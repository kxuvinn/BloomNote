"""평가 질문 20개를 돌려 채점표(CSV)와 상세 결과(JSON)를 만듭니다.

    python eval/run_eval.py                                   # .env의 기본 모델
    python eval/run_eval.py --deployments gpt-4.1-nano gpt-4.1-mini gpt-4.1   # 모델 비교

결과: eval/results/<모델>-<시각>.json, 채점표 eval/results/score_sheet-<시각>.csv
채점표의 score_A / score_B 칸을 팀원 2명이 따로 채웁니다 (1 / 0.5 / 0).
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bloomnote_rag.chat import answer  # noqa: E402
from bloomnote_rag.config import Settings, load_env_file  # noqa: E402

HERE = Path(__file__).resolve().parent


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
    stamp = datetime.now().strftime("%m%d-%H%M")
    out_dir = HERE / "results"
    out_dir.mkdir(exist_ok=True)
    today = date.today()
    sheet = []

    for deployment in args.deployments:
        label = deployment or settings.chat_deployment or settings.mode
        rows = []
        for q in questions:
            received = None
            if "received_date_offset" in q:
                received = (today - timedelta(days=q["received_date_offset"])).isoformat()
            started = time.perf_counter()
            try:
                result = answer(q["message"], q["flower_ids"], received_date=received,
                                settings=settings, deployment=deployment, debug=True)
                error = None
            except Exception as exc:  # 평가 중에는 한 문항 실패로 전체를 멈추지 않음
                result, error = {}, f"{type(exc).__name__}: {exc}"
            seconds = round(time.perf_counter() - started, 2)
            usage = result.get("_debug", {}).get("usage", {})
            rows.append({**q, "model": label, "received_date": received, "seconds": seconds, "error": error,
                         "answer": result.get("answer"), "sources": result.get("sources"),
                         "chunks": result.get("_debug", {}).get("chunks"),
                         "prompt_tokens": usage.get("prompt_tokens"), "completion_tokens": usage.get("completion_tokens")})
            mark = "✗" if error else ("·" if result.get("sources") else "∅")
            print(f"[{label}] {q['id']} {mark} {seconds}s", flush=True)
            sheet.append({"model": label, "id": q["id"], "category": q["category"], "question": q["message"],
                          "flower_ids": ",".join(q["flower_ids"]), "expected": " / ".join(q["expected"]),
                          "answer": result.get("answer") or error,
                          "sources": " | ".join(s["title"] for s in result.get("sources") or []),
                          "has_citation": bool(result.get("sources")), "seconds": seconds,
                          "tokens": (usage.get("prompt_tokens") or 0) + (usage.get("completion_tokens") or 0),
                          "score_A": "", "score_B": "", "memo": ""})
        (out_dir / f"{label}-{stamp}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        cited = sum(1 for r in rows if r["sources"])
        tokens = [(r["prompt_tokens"] or 0) + (r["completion_tokens"] or 0) for r in rows if not r["error"]]
        print(f"== {label}: 출처 표시 {cited}/{len(rows)}, 오류 {sum(1 for r in rows if r['error'])}, "
              f"평균 {sum(r['seconds'] for r in rows) / len(rows):.1f}초, "
              f"평균 토큰 {sum(tokens) / max(len(tokens), 1):.0f}")

    with (out_dir / f"score_sheet-{stamp}.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(sheet[0]))
        writer.writeheader()
        writer.writerows(sheet)
    print(f"채점표: eval/results/score_sheet-{stamp}.csv")


if __name__ == "__main__":
    main()
