"""검색: 꽃다발 구성으로 범위를 좁히고(필터), 키워드+벡터 하이브리드로 순위를 매깁니다.

- 꽃다발/질문에 꽃이 있으면: 그 꽃 문서 + 공통 관리(care) + 상황 추천(occasion)
- 꽃이 하나도 없으면: 전체 문서
- 건조·압화 질문은 해당 목적이 제목·절에 명시된 청크만 사용하며 생화 관리로 보충하지 않음
- 꽃다발의 꽃이 검색 결과에 하나도 없으면 그 꽃의 가장 관련 있는 절을 하나 보충
  (세 꽃 꽃다발을 물었는데 장미 얘기만 나오는 일을 막기 위함)
"""
from __future__ import annotations

import json
import re
from collections import Counter

from . import azure
from .config import Settings
from .documents import Chunk, Source, all_chunks, flower_documents

ALWAYS_INCLUDED = ("care", "occasion")
MAX_CHUNKS = 8


def filter_expression(flower_ids: list[str]) -> str | None:
    if not flower_ids:
        return None
    values = ",".join([*flower_ids, *ALWAYS_INCLUDED])
    return f"search.in(flower_id, '{values}', ',')"


# 꽃 이름·평가 문항이 아닌 보존 작업 표현으로 목적을 판별한다.
# "말라요", "건조한 방" 같은 생화 상태·환경 표현만으로는 건조 작업으로 보지 않는다.
PRESERVATION_QUERY = re.compile(
    r"드라이\s*플라워|압화|말리|말려|말릴|말린|말렸|"
    r"건조\s*(?:하|해|시|법|방법|보존)|\b(?:dry|drying|dried)\b|\bpress(?:ed|ing)?\b", re.I)
PRESERVATION_SCOPE = re.compile(r"드라이\s*플라워|압화|말리|말린|건조|\b(?:dry|drying|dried)\b|\bpress(?:ed|ing)?\b", re.I)


def _matches_purpose(query: str, chunk: Chunk) -> bool:
    """건조 작업에는 목적이 명시된 절만 허용. 일반 방법의 꽃별 적합성을 뜻하지 않음.

    본문에 건조를 잠깐 언급한 생화 관리·선물 절을 보존 근거로 확대하지 않는다.
    새 문서는 관련 목적을 제목 또는 절에 명시해야 검색 대상에 포함된다.
    """
    return not PRESERVATION_QUERY.search(query) or bool(
        PRESERVATION_SCOPE.search(f"{chunk.doc_title} {chunk.section}"))


# ---------- 로컬(mock) 키워드 점수: 한국어 형태소 분석 없이 글자 2-gram 겹침 ----------

def _grams(text: str) -> Counter:
    text = re.sub(r"\s+", " ", text.lower())
    words = re.findall(r"[a-z]+|[가-힣]+|\d+", text)
    grams: Counter = Counter()
    for w in words:
        if len(w) == 1:
            grams[w] += 1
        grams.update(w[i:i + 2] for i in range(len(w) - 1))
    return grams


def _local_score(query: Counter, chunk: Chunk) -> float:
    doc = _grams(chunk.search_text)
    title = _grams(f"{chunk.doc_title} {chunk.section}")
    overlap = sum(min(c, doc[g]) for g, c in query.items())
    return overlap + 3 * sum(1 for g in query if g in title)


# 질문 주제 → 어울리는 절. 로컬 검색에서만 쓰는 보조 규칙 (Azure는 벡터 검색이 대신함)
TOPICS = {
    "care": (("보관", "오래", "물", "시들", "시든", "줄기", "화병", "꽃병", "관리", "싱싱", "말리", "드라이", "압화", "냉장"),
             ("관리", "보관", "처음", "매일", "둘 곳", "영양제", "시든", "말리", "시기")),
    "meaning": (("꽃말", "의미", "뜻", "상징"), ("꽃말",)),
    "gift": (("선물", "추천", "카드", "문구", "어울", "졸업", "생일", "기념일", "위로", "감사", "축하"),
             ("선물", "추천", "어울")),
    "feature": (("특징", "어떤 꽃", "종류", "차이", "구별"), ("특징",)),
}


def _topic_bonus(query: str, chunk: Chunk) -> int:
    bonus = 0
    for topic, (q_words, section_words) in TOPICS.items():
        if any(w in query for w in q_words):
            if any(w in chunk.section for w in section_words) or chunk.doc_type == {"care": "care", "gift": "occasion"}.get(topic):
                bonus += 12
    return bonus


def _strip_flower_names(query: str) -> str:
    """꽃 이름은 필터가 이미 처리하므로 점수에서는 빼서, 주제(관리·꽃말 등)로 순위를 정함."""
    for doc in flower_documents().values():
        for name in sorted({doc.name, *doc.aliases}, key=len, reverse=True):
            query = re.sub(re.escape(name), " ", query, flags=re.I)
    return query


def score(query: str, chunk: Chunk) -> float:
    stripped = _strip_flower_names(query)
    purpose_bonus = 12 if PRESERVATION_QUERY.search(query) and _matches_purpose(query, chunk) else 0
    return _local_score(_grams(stripped), chunk) + _topic_bonus(stripped, chunk) + purpose_bonus


def local_search(query: str, flower_ids: list[str], top: int) -> list[Chunk]:
    allowed = set(flower_ids) | set(ALWAYS_INCLUDED) if flower_ids else None
    scored = [(score(query, c), c) for c in all_chunks()
              if (allowed is None or c.flower_id in allowed) and _matches_purpose(query, c)]
    scored = [pair for pair in scored if pair[0] > 0]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [c for _, c in scored[:top]]


# ---------- Azure ----------

def _chunk_from_hit(hit: dict) -> Chunk:
    sources = tuple(Source(s["title"], s["url"], s.get("publisher", ""))
                    for s in json.loads(hit.get("sources_json") or "[]"))
    return Chunk(id=hit["id"], doc_id=hit["doc_id"], doc_type=hit["doc_type"],
                 flower_id=hit["flower_id"], doc_title=hit["doc_title"],
                 section=hit["section"], text=hit["content"], sources=sources, origin="azure")


def azure_search(query: str, flower_ids: list[str], top: int, settings: Settings) -> list[Chunk]:
    vector = azure.embed([query], settings)[0]
    hits = azure.search(settings, text=query, vector=vector,
                        filter_expr=filter_expression(flower_ids), top=top)
    return [_chunk_from_hit(h) for h in hits]


# ---------- 공통 진입점 ----------

def retrieve(query: str, flower_ids: list[str], settings: Settings) -> list[Chunk]:
    if settings.mode == "azure":
        chunks = azure_search(query, flower_ids, settings.top_k, settings)
    else:
        chunks = local_search(query, flower_ids, settings.top_k)

    # Azure 결과에도 목적 기준을 적용한다. 부적합한 결과로 빈칸을 채우지 않는다.
    chunks = [c for c in chunks if _matches_purpose(query, c)]
    known = flower_documents()
    present = {c.flower_id for c in chunks}
    extra = []
    for fid in flower_ids:
        if fid not in present and fid in known:
            candidates = [c for c in known[fid].chunks if _matches_purpose(query, c)]
            if candidates:
                extra.append(max(candidates, key=lambda c: score(query, c)))
    primary = chunks[:max(MAX_CHUNKS - len(extra), 3)]
    seen, unique = set(), []
    for c in [*primary, *extra]:
        if c.id not in seen:
            seen.add(c.id)
            unique.append(c)
    return unique
