"""documents/ 아래 Markdown(YAML 머리말)을 읽어 검색 청크와 꽃 카드 데이터로 바꿉니다.

문서 형식
---------
---
id: rose                # 파일 이름과 같게
type: flower            # flower | care | occasion
name: 장미
aliases: [장미, rose]   # flower만. 질문에서 꽃 이름을 찾을 때 사용
card: {...}             # flower만. 플라워 카드·백엔드 /flowers 데이터
sources:
  R1: {title: ..., publisher: ..., url: ...}
---
# 장미

## 꽃말
본문 ...
출처: R1, R2           # 절 마지막 줄. 이 절의 근거
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import yaml

from .config import DOCUMENTS_DIR

DOC_TYPES = ("flower", "care", "occasion")
SOURCE_LINE = re.compile(r"^\s*출처\s*[:：]\s*(.+?)\s*$")
H2 = re.compile(r"^##\s+(.+?)\s*$", re.M)


class DocumentError(ValueError):
    """문서 작성 형식 오류 (색인·테스트 단계에서 잡기 위한 것)."""


@dataclass(frozen=True)
class Source:
    title: str
    url: str
    publisher: str = ""

    @property
    def label(self) -> str:
        return f"{self.publisher} · {self.title}" if self.publisher else self.title


@dataclass(frozen=True)
class Chunk:
    id: str             # rose-1
    doc_id: str         # rose
    doc_type: str       # flower | care | occasion
    flower_id: str      # flower면 꽃 ID, 아니면 doc_type 이름 (필터용)
    doc_title: str      # 장미
    section: str        # 꽃말
    text: str           # 본문 (출처 줄 제외)
    sources: tuple[Source, ...]
    origin: str = "local"  # 평가용 추적. 검색 텍스트·색인 필드에는 넣지 않음

    @property
    def search_text(self) -> str:
        """임베딩·키워드 검색에 넣는 글. 제목을 붙여 짧은 절도 맥락을 갖게 합니다."""
        return f"{self.doc_title} - {self.section}\n{self.text}"


@dataclass(frozen=True)
class Document:
    id: str
    type: str
    name: str
    aliases: tuple[str, ...]
    meta: dict
    chunks: tuple[Chunk, ...]


def _split_front_matter(raw: str, path: Path) -> tuple[dict, str]:
    raw = raw.replace("\r\n", "\n")
    if not raw.startswith("---\n"):
        raise DocumentError(f"{path.name}: 맨 앞에 --- 머리말이 필요합니다.")
    end = raw.find("\n---\n", 4)
    if end < 0:
        raise DocumentError(f"{path.name}: 머리말 끝 --- 가 없습니다.")
    meta = yaml.safe_load(raw[4:end]) or {}
    return meta, raw[end + 5:]


def parse_document(path: Path) -> Document:
    meta, body = _split_front_matter(path.read_text(encoding="utf-8"), path)
    doc_id, doc_type, name = meta.get("id"), meta.get("type"), meta.get("name")
    if doc_id != path.stem:
        raise DocumentError(f"{path.name}: id는 파일 이름({path.stem})과 같아야 합니다.")
    if doc_type not in DOC_TYPES or not name:
        raise DocumentError(f"{path.name}: type({DOC_TYPES})과 name이 필요합니다.")

    sources = {}
    for key, value in (meta.get("sources") or {}).items():
        if not isinstance(value, dict) or not value.get("title") or not str(value.get("url", "")).startswith("http"):
            raise DocumentError(f"{path.name}: 출처 {key}에 title과 http(s) url이 필요합니다.")
        sources[str(key)] = Source(value["title"], value["url"], value.get("publisher", ""))

    headings = list(H2.finditer(body))
    if not headings:
        raise DocumentError(f"{path.name}: ## 절이 하나 이상 필요합니다.")
    chunks = []
    for i, heading in enumerate(headings):
        end = headings[i + 1].start() if i + 1 < len(headings) else len(body)
        lines = body[heading.end():end].strip("\n").splitlines()
        refs: list[str] = []
        kept = []
        for line in lines:
            match = SOURCE_LINE.match(line)
            if match:
                refs += [r.strip() for r in re.split(r"[,\s]+", match[1]) if r.strip()]
            else:
                kept.append(line)
        text = "\n".join(kept).strip()
        if not text:
            raise DocumentError(f"{path.name}: '{heading[1]}' 절이 비어 있습니다.")
        unknown = [r for r in refs if r not in sources]
        if unknown:
            raise DocumentError(f"{path.name}: '{heading[1]}' 절의 출처 {unknown}가 머리말 sources에 없습니다.")
        chunks.append(Chunk(
            id=f"{doc_id}-{i + 1}", doc_id=doc_id, doc_type=doc_type,
            flower_id=doc_id if doc_type == "flower" else doc_type,
            doc_title=name, section=heading[1], text=text,
            sources=tuple(dict.fromkeys(sources[r] for r in refs)),
        ))
    aliases = tuple(str(a) for a in (meta.get("aliases") or [])) if doc_type == "flower" else ()
    return Document(doc_id, doc_type, name, aliases, meta, tuple(chunks))


@lru_cache(maxsize=4)
def load_documents(documents_dir: Path = DOCUMENTS_DIR) -> tuple[Document, ...]:
    paths = sorted(p for p in Path(documents_dir).rglob("*.md") if not p.name.startswith(("_", "README")))
    docs = tuple(parse_document(p) for p in paths)
    ids = [d.id for d in docs]
    duplicated = {i for i in ids if ids.count(i) > 1}
    if duplicated:
        raise DocumentError(f"문서 id 중복: {sorted(duplicated)}")
    return docs


def all_chunks(documents_dir: Path = DOCUMENTS_DIR) -> list[Chunk]:
    return [c for d in load_documents(documents_dir) for c in d.chunks]


def flower_documents(documents_dir: Path = DOCUMENTS_DIR) -> dict[str, Document]:
    return {d.id: d for d in load_documents(documents_dir) if d.type == "flower"}


def find_flowers_in_text(text: str, documents_dir: Path = DOCUMENTS_DIR) -> list[str]:
    """질문에 나온 꽃 ID를 등장 순서로 돌려줍니다 (긴 이름 우선: 샤스타데이지 ≠ 데이지)."""
    names = sorted(
        ((alias, fid) for fid, doc in flower_documents(documents_dir).items()
         for alias in {doc.name, *doc.aliases}),
        key=lambda pair: len(pair[0]), reverse=True,
    )
    found, taken = [], []
    lowered = text.lower()
    for alias, fid in names:
        a = alias.lower()
        pattern = rf"(?<![a-z]){re.escape(a)}(?![a-z])" if a.isascii() else re.escape(a)
        for m in re.finditer(pattern, lowered):
            if any(s <= m.start() < e for s, e in taken):
                continue
            taken.append((m.start(), m.end()))
            found.append((m.start(), fid))
    return list(dict.fromkeys(fid for _, fid in sorted(found)))
