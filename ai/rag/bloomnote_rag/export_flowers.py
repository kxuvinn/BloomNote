"""꽃 문서 머리말 → 백엔드 Flowers 시드 JSON (API 명세 1-2 Flower 객체 형식).

    python -m bloomnote_rag.export_flowers > flowers_seed.json

카드의 꽃말·특징·관리 3항목과 챗봇 문서가 같은 파일에서 나오므로 서로 어긋나지 않습니다.
"""
from __future__ import annotations

import json
import sys

from .documents import flower_documents


def flower_records() -> list[dict]:
    records = []
    for fid, doc in flower_documents().items():
        card = doc.meta.get("card") or {}
        care = card.get("care") or {}
        sources = doc.meta.get("sources") or {}
        records.append({
            "flower_id": fid,
            "name": doc.name,
            "name_en": doc.meta.get("name_en", ""),
            "meaning": card.get("meaning", ""),
            "meaning_by_color": card.get("meaning_by_color") or {},
            "features": card.get("feature", ""),
            "care_info": ". ".join(v for v in (care.get("water"), care.get("stem"), care.get("environment")) if v),
            "care": {"water": care.get("water", ""), "stem": care.get("stem", ""),
                     "environment": care.get("environment", "")},
            "source": ", ".join(s.get("publisher") or s.get("title", "") for s in list(sources.values())[:3]),
            "recognizable": bool(doc.meta.get("recognizable", False)),
        })
    return records


def main() -> None:
    json.dump(flower_records(), sys.stdout, ensure_ascii=False, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
