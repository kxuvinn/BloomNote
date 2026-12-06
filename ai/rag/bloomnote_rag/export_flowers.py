"""꽃 문서 머리말 → 백엔드 Flowers 시드 JSON (API 명세 1-2 Flower 객체 형식).

    python -m bloomnote_rag.export_flowers > flowers_seed.json
    python -m bloomnote_rag.export_flowers --backend  # 현재 Flower 모델 필드만 출력

카드의 꽃말·특징·관리 3항목과 챗봇 문서가 같은 파일에서 나오므로 서로 어긋나지 않습니다.
"""
from __future__ import annotations

import argparse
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


def backend_flower_records() -> list[dict]:
    """현재 backend.app.models.Flower와 FlowerOut의 필드만 출력. DB 반영 없음."""
    fields = ("flower_id", "name", "name_en", "meaning", "meaning_by_color",
              "features", "care_info", "source")
    return [{key: row[key] for key in fields} for row in flower_records()]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backend", action="store_true", help="현재 백엔드 Flower 필드만 출력 (DB 반영 없음)")
    args = parser.parse_args()
    rows = backend_flower_records() if args.backend else flower_records()
    json.dump(rows, sys.stdout, ensure_ascii=False, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
