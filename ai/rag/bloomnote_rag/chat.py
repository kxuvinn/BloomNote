"""챗봇 진입점: answer(). 백엔드 POST /chat이 이 함수를 그대로 부릅니다.

반환 형식은 API 명세 H1 /chat과 같습니다.
{
  "answer": "자연스러운 답변 (인용 번호는 선택)",
  "resolved_flower_ids": ["rose", "tulip"],
  "sources": [{"title": "...", "url": "..."}],   # 생성에 전달된 자료의 참고 목록; 문장별 검증을 뜻하지 않음
  "needs_clarification": false
}
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone

from . import azure
from .config import Settings
from .documents import Chunk, find_flowers_in_text, flower_documents
from .prompt import build_messages
from .retrieval import retrieve

KST = timezone(timedelta(hours=9))
NO_EVIDENCE = "확인된 자료가 없습니다. 지금은 장미·튤립 등 BloomNote에 등록된 꽃의 꽃말과 관리법을 안내할 수 있어요."
CITATION = re.compile(r"\[\s*(\d+(?:\s*[,，]\s*\d+)*)\s*\]")


def _unsupported_meaning_subject(message: str) -> str | None:
    """단일 이름의 꽃말 질문만 판별. 일반 꽃다발·복합 질문은 기존 검색으로 보냅니다."""
    match = re.fullmatch(
        r"([가-힣A-Za-z-]+?)(?:의)?\s+꽃말(?:이|은|을)?\s*"
        r"(?:알려\s*줘(?:요)?|알려주세요|뭐야|뭐예요|뭔가요)?[?.!\s]*", message)
    if not match:
        return None
    subject = match[1]
    if subject in {"꽃", "꽃들", "꽃다발", "꽃들의", "꽃다발의"}:
        return None
    return subject if not find_flowers_in_text(subject) else None


def _is_no_evidence_notice(text: str) -> bool:
    """사실 설명을 덧붙일 수 없는 안내 문장만 전체 일치로 허용합니다."""
    return text == NO_EVIDENCE or re.fullmatch(
        r"확인된 자료가 (?:없습니다|없어요)[.!]?", text) is not None


def _days_since(received_date: str | date | None, today: date | None) -> int | None:
    """받은 날 = 1일째."""
    if not received_date:
        return None
    if isinstance(received_date, str):
        try:
            received_date = date.fromisoformat(received_date[:10])
        except ValueError:
            return None
    today = today or datetime.now(KST).date()
    diff = (today - received_date).days
    return diff + 1 if diff >= 0 else None


def _number_sources(chunks: list[Chunk]) -> tuple[dict[str, int], list[dict]]:
    numbers: dict[str, int] = {}
    catalog: list[dict] = []
    for chunk in chunks:
        for source in chunk.sources:
            if source.url not in numbers:
                numbers[source.url] = len(catalog) + 1
                catalog.append({"title": source.label, "url": source.url})
    return numbers, catalog


def _context_block(chunks: list[Chunk], numbers: dict[str, int],
                   flower_names: list[str], day: int | None, bouquet_title: str | None) -> str:
    lines = []
    if flower_names:
        title = f"{bouquet_title} · " if bouquet_title else ""
        lines.append(f"<꽃다발>\n{title}구성: {', '.join(flower_names)}")
        if day:
            lines.append(f"받은 지 {day}일째")
        lines.append("</꽃다발>\n")
    lines.append("<자료>")
    for chunk in chunks:
        refs = "".join(f"[{numbers[s.url]}]" for s in chunk.sources) or "(번호 없음 - 인용 불가)"
        lines.append(f"## {chunk.doc_title} - {chunk.section} 근거번호: {refs}\n{chunk.text}\n")
    lines.append("</자료>")
    return "\n".join(lines)


def renumber_citations(text: str, catalog: list[dict]) -> tuple[str, list[dict]]:
    """답변에 실제로 쓴 번호만 1, 2, 3...으로 다시 매기고 그 출처만 돌려줍니다.
    자료에 없는 번호가 있으면 답변을 반환하지 않습니다.
    번호 유효성만 검사하며, 문장과 근거의 의미 일치는 별도 평가가 필요합니다."""
    mapping: dict[int, int] = {}
    used: list[dict] = []
    for candidate in re.findall(r"\[\s*\d[^\]\n]*\]", text):
        if not CITATION.fullmatch(candidate):
            raise azure.RagUnavailable("INVALID_CITATION", "답변의 출처 번호 형식을 검증하지 못했어요.")

    def replace(match: re.Match) -> str:
        out = []
        for raw in re.split(r"\s*[,，]\s*", match[1]):
            n = int(raw)
            if not 1 <= n <= len(catalog):
                raise azure.RagUnavailable("INVALID_CITATION", "답변의 출처 번호를 검증하지 못했어요.")
            if n not in mapping:
                mapping[n] = len(used) + 1
                used.append(catalog[n - 1])
            out.append(f"[{mapping[n]}]")
        return "".join(dict.fromkeys(out))

    cleaned = CITATION.sub(replace, text)
    cleaned = re.sub(r"(\[\d+\])(?:\s*\1)+", r"\1", cleaned)   # [1][1] → [1]
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    cleaned = re.sub(r"[ \t]+([.,!?])", r"\1", cleaned)
    return cleaned.strip(), used


def _retrieval_trace(chunks: list[Chunk], mode: str) -> dict:
    local = [c.id for c in chunks if c.origin == "local"]
    return {"azure": [c.id for c in chunks if c.origin == "azure"], "local": local,
            "local_supplement": local if mode == "azure" else []}


def _mock_answer(chunks: list[Chunk], numbers: dict[str, int]) -> str:
    lines = ["[테스트 응답 · AI 호출 없음] 관련 자료를 찾았어요."]
    for chunk in chunks[:3]:
        first = re.split(r"(?<=[.!?다요])\s", chunk.text.replace("\n", " "), maxsplit=1)[0]
        refs = "".join(f"[{numbers[s.url]}]" for s in chunk.sources)
        lines.append(f"- {chunk.doc_title} {chunk.section}: {first[:120]} {refs}".rstrip())
    return "\n".join(lines)


def answer(
    message: str,
    flower_ids: list[str] | None = None,
    *,
    received_date: str | date | None = None,
    bouquet_title: str | None = None,
    history: list[dict] | None = None,
    settings: Settings | None = None,
    deployment: str | None = None,
    today: date | None = None,
    debug: bool = False,
) -> dict:
    """
    message        사용자 질문
    flower_ids     꽃다발 구성 (아카이브 상세에서 들어오면 기록의 꽃, AI 관리 탭이면 빈 목록)
    received_date  기록의 받은 날짜 'YYYY-MM-DD' → 「받은 지 N일째」
    bouquet_title  기록 제목 (예: 졸업 축하 꽃다발)
    history        직전 대화 [{"role": "user"|"assistant", "content": "..."}] (최근 4개만 사용)
    deployment     모델 비교 평가용으로 답변 모델 배포 이름을 바꿀 때만
    """
    settings = settings or Settings.from_env()
    if settings.mode == "azure":
        settings.require_azure()
    message = (message or "").strip()
    if not message:
        raise ValueError("질문이 비어 있습니다.")

    known = flower_documents()
    bouquet = list(dict.fromkeys(flower_ids or []))
    mentioned = find_flowers_in_text(message)
    targets = list(dict.fromkeys([*bouquet, *mentioned]))
    day = _days_since(received_date, today) if bouquet else None

    unsupported = _unsupported_meaning_subject(message)
    if unsupported:
        result = {"answer": f"{unsupported} 꽃말에 대해 확인된 자료가 없습니다.",
                  "resolved_flower_ids": targets, "sources": [], "needs_clarification": False}
        if debug:
            result["_debug"] = {"usage": {}, "chunks": [], "context": "",
                                "chat_attempted": False, "retrieval": _retrieval_trace([], settings.mode)}
        return result

    names = [known[f].name if f in known else f for f in targets]
    query = message
    if names:
        query += f" ({', '.join(names)})"
    if day:
        query += f" 받은 지 {day}일째"

    chunks = retrieve(query, targets, settings)
    if not chunks:
        result = {"answer": NO_EVIDENCE, "resolved_flower_ids": targets,
                  "sources": [], "needs_clarification": False}
        if debug:
            result["_debug"] = {"usage": {}, "chunks": [], "context": "",
                                "chat_attempted": False, "retrieval": _retrieval_trace([], settings.mode)}
        return result

    numbers, catalog = _number_sources(chunks)
    bouquet_names = [known[f].name if f in known else f for f in bouquet]
    context = _context_block(chunks, numbers, bouquet_names, day, bouquet_title)

    if settings.mode == "azure":
        try:
            raw, usage = azure.chat(build_messages(message, context, history), settings, deployment=deployment)
        except azure.RagUnavailable as exc:
            exc.chat_attempted = True
            exc.retrieval = _retrieval_trace(chunks, settings.mode)
            exc.chunk_ids = [c.id for c in chunks]
            raise
    else:
        raw, usage = _mock_answer(chunks, numbers), {}

    try:
        if not raw.strip():
            raise azure.RagUnavailable("EMPTY", "모델이 빈 답변을 반환했어요.")
        text, cited = renumber_citations(raw, catalog)
        # 생성에 전달한 참고 자료이며, 번호 사용 시 기존 번호 대응을 먼저 보존한다.
        cited_urls = {source["url"] for source in cited}
        sources = [] if _is_no_evidence_notice(text) else [
            *cited, *(source for source in catalog if source["url"] not in cited_urls)]
    except azure.RagUnavailable as exc:
        # API에는 오류만 반환하지만 평가에서는 이미 사용한 토큰과 실패 원문을 보존합니다.
        exc.usage = usage
        exc.raw_answer = raw
        exc.chunk_ids = [c.id for c in chunks]
        exc.chat_attempted = settings.mode == "azure"
        exc.retrieval = _retrieval_trace(chunks, settings.mode)
        raise
    result = {"answer": text, "resolved_flower_ids": targets,
              "sources": sources, "needs_clarification": False}
    if debug:  # 평가 스크립트에서만 쓰는 부가 정보
        result["_debug"] = {"usage": usage, "chunks": [c.id for c in chunks], "context": context,
                            "chat_attempted": settings.mode == "azure",
                            "retrieval": _retrieval_trace(chunks, settings.mode)}
    return result
