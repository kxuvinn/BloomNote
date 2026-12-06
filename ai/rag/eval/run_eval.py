"""평가 질문 20개를 돌려 채점표(CSV)와 상세 결과(JSON)를 만듭니다.

    python eval/run_eval.py                                   # .env의 기본 모델
    python eval/run_eval.py --deployments gpt-4.1-nano gpt-4.1-mini gpt-4.1   # 모델 비교

결과: eval/results/<모델>-<시각>.json, 채점표 eval/results/score_sheet-<시각>.csv
단독 평가는 score_A에 기록합니다 (1 / 0.5 / 0). score_B는 선택적인 추가 검토자용입니다.
"""
from __future__ import annotations

import argparse
import csv
import json
import hashlib
import subprocess
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bloomnote_rag.chat import CITATION, KST, answer  # noqa: E402
from bloomnote_rag.config import DOCUMENTS_DIR, ROOT, Settings, load_env_file  # noqa: E402

HERE = Path(__file__).resolve().parent


def display_flags(text: str | None, sources: list | None) -> dict:
    """표시 유무만 측정한다. 번호 유효성·주장 정확도 점수가 아니다.

    과거 CSV의 has_citation은 bool(sources)였으며, 새 결과는 두 항목을 분리한다.
    실패한 경우 text에는 보존한 실패 원문을 사용한다.
    """
    return {"has_inline_citation": bool(CITATION.search(text or "")),
            "has_reference_sources": bool(sources)}



def token_total(usage: dict) -> int | None:
    """사용량 미수신은 0으로 추정하지 않습니다. GPT 토큰만 집계합니다."""
    if usage.get("total_tokens") is not None:
        return usage["total_tokens"]
    if usage.get("prompt_tokens") is not None and usage.get("completion_tokens") is not None:
        return usage["prompt_tokens"] + usage["completion_tokens"]
    return None


def _fingerprint(paths: list[Path], base: Path) -> str:
    digest = hashlib.sha256()
    for path in sorted(paths):
        digest.update(path.relative_to(base).as_posix().encode("utf-8") + b"\0")
        digest.update(path.read_bytes() + b"\0")
    return digest.hexdigest()


def evaluation_manifest(settings: Settings, deployment: str | None, today: date) -> dict:
    """비교 가능한 실행 조건만 기록. 키·엔드포인트·.env를 읽거나 출력하지 않음."""
    paths = list((ROOT / "bloomnote_rag").glob("*.py")) + [Path(__file__), ROOT / "dev_server.py"]
    try:
        commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT,
                                         stderr=subprocess.DEVNULL, text=True).strip()
    except (OSError, subprocess.CalledProcessError):
        commit = None
    return {
        "citation_policy": "optional-inline-context-references-v1",
        "git_commit": commit, "code_sha256": _fingerprint(paths, ROOT),
        "documents_sha256": _fingerprint(list(DOCUMENTS_DIR.rglob("*.md")), DOCUMENTS_DIR),
        "questions_sha256": hashlib.sha256((HERE / "questions.json").read_bytes()).hexdigest(),
        "prompt_sha256": hashlib.sha256((ROOT / "bloomnote_rag" / "prompt.py").read_bytes()).hexdigest(),
        "mode": settings.mode, "chat_deployment": deployment or settings.chat_deployment or None,
        "embedding_deployment": settings.embedding_deployment,
        "embedding_dimensions": settings.embedding_dimensions, "search_index": settings.search_index,
        "top_k": settings.top_k, "max_answer_tokens": settings.max_answer_tokens,
        "timeout_seconds": settings.timeout_seconds, "today_kst": today.isoformat(),
        "executed_at_kst": datetime.now(KST).isoformat(), "entrypoint": "answer (in-process)",
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--env-file", help="명시한 환경설정 파일 로딩 (기존 환경변수 우선)")
    parser.add_argument("--deployments", nargs="*", default=[None], help="비교할 답변 모델 배포 이름들")
    parser.add_argument("--only", nargs="*", help="특정 질문 ID만 (예: M1 C2)")
    args = parser.parse_args()
    if args.env_file:
        load_env_file(args.env_file)

    questions = json.loads((HERE / "questions.json").read_text(encoding="utf-8"))["questions"]
    if args.only:
        questions = [q for q in questions if q["id"] in args.only]
    settings = Settings.from_env()
    stamp = datetime.now(KST).strftime("%Y%m%d-%H%M%S-%f")
    out_dir = HERE / "results"
    out_dir.mkdir(exist_ok=True)
    today = datetime.now(KST).date()
    sheet = []

    for deployment in args.deployments:
        label = deployment or settings.chat_deployment or settings.mode
        rows = []
        manifest = evaluation_manifest(settings, deployment, today)
        for q in questions:
            received = None
            if "received_date_offset" in q:
                received = (today - timedelta(days=q["received_date_offset"])).isoformat()
            started = time.perf_counter()
            raw_answer, error_code = None, None
            try:
                result = answer(q["message"], q["flower_ids"], received_date=received,
                                settings=settings, deployment=deployment, today=today, debug=True)
                error = None
            except Exception as exc:  # 평가 중에는 한 문항 실패로 전체를 멈추지 않음
                result = {"_debug": {"usage": getattr(exc, "usage", {}),
                                     "chunks": getattr(exc, "chunk_ids", []),
                                     "chat_attempted": getattr(exc, "chat_attempted", None),
                                     "retrieval": getattr(exc, "retrieval", {})}}
                error = f"{type(exc).__name__}: {exc}"
                error_code = getattr(exc, "code", None)
                raw_answer = getattr(exc, "raw_answer", None)
            seconds = round(time.perf_counter() - started, 2)
            usage = result.get("_debug", {}).get("usage", {})
            flags = display_flags(result.get("answer") or raw_answer, result.get("sources"))
            rows.append({**q, **flags, "model": label, "received_date": received, "seconds": seconds, "error": error,
                         "error_code": error_code, "raw_answer": raw_answer,
                         "answer": result.get("answer"), "sources": result.get("sources"),
                         "chunks": result.get("_debug", {}).get("chunks"),
                         "prompt_tokens": usage.get("prompt_tokens"), "completion_tokens": usage.get("completion_tokens"),
                         "total_tokens": token_total(usage), "run_info": manifest,
                         "chat_attempted": result.get("_debug", {}).get("chat_attempted"),
                         "retrieval": result.get("_debug", {}).get("retrieval", {})})
            mark = "✗" if error else ("·" if result.get("sources") else "∅")
            print(f"[{label}] {q['id']} {mark} {seconds}s", flush=True)
            sheet.append({"model": label, "id": q["id"], "category": q["category"], "question": q["message"],
                          "flower_ids": ",".join(q["flower_ids"]), "expected": " / ".join(q["expected"]),
                          "answer": result.get("answer") or error,
                          "sources": " | ".join(s["title"] for s in result.get("sources") or []),
                          **flags, "seconds": seconds,
                          "tokens": token_total(usage),
                          "score_A": "", "score_B": "", "memo": ""})
        (out_dir / f"{label}-{stamp}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        references = sum(r["has_reference_sources"] for r in rows)
        inline = sum(r["has_inline_citation"] for r in rows)
        tokens = [r["total_tokens"] for r in rows if r["total_tokens"] is not None]
        known_sum = str(sum(tokens)) if tokens else "미확인"
        known_mean = f"{sum(tokens) / len(tokens):.0f}" if tokens else "미확인"
        print(f"== {label}: 참고 자료 있음 {references}/{len(rows)}, 본문 번호 있음 {inline}/{len(rows)} (실패 원문 포함), 오류 {sum(1 for r in rows if r['error'])}, "
              f"평균 {sum(r['seconds'] for r in rows) / len(rows):.1f}초, "
              f"GPT 사용량 기록 {len(tokens)}/{len(rows)}건, 합계 토큰 {known_sum}, "
              f"평균 토큰 {known_mean} (기록된 값만, 검증 실패 포함)")

    with (out_dir / f"score_sheet-{stamp}.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(sheet[0]))
        writer.writeheader()
        writer.writerows(sheet)
    print(f"채점표: eval/results/score_sheet-{stamp}.csv")


if __name__ == "__main__":
    main()
