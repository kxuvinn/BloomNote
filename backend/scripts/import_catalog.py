"""2번 팀원의 flower_catalog.json을 Flowers 테이블에 반영한다.

JSON에는 꽃말·관리법 본문이 없어서 기본 설명(features)과 그 출처(source)만 바꾼다.

  python -m scripts.import_catalog <flower_catalog.json>           # 미리보기
  python -m scripts.import_catalog <flower_catalog.json> --apply   # 저장
"""
import json
import re
import sys
from pathlib import Path

from app.db import SessionLocal, engine
from app.models import Flower

SOURCE_LIMIT = Flower.source.type.length
# 본문 끝의 인용 표시: [R2][R2]
CITATION = re.compile(r"\[([A-Z]\d+)\]\[[A-Z]\d+\]")


def convert(entry: dict) -> tuple[str, str, list[str]]:
    """(특징, 출처, 길이 제한으로 빠진 출처 ID)"""
    scope = entry["scientific_scope"]
    cited = list(dict.fromkeys(CITATION.findall(scope)))
    features = CITATION.sub("", scope).replace("*", "")
    features = re.sub(r"(\s*,)+\s*$", "", features.rstrip()).strip()

    by_ref = {s["reference_id"]: s for s in entry["sources"]}
    source, dropped = "특징 출처:", []
    for ref in cited:
        s = by_ref[ref]
        item = f" {s['institution']} {s['url']}"
        if len(source) + len(item) <= SOURCE_LIMIT:
            source += item
        else:
            dropped.append(ref)
    return features, source if source != "특징 출처:" else "", dropped


def main(path: str, apply: bool) -> None:
    catalog = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    print("대상 DB:", engine.url.render_as_string(hide_password=True))
    with SessionLocal() as db:
        for entry in catalog["flowers"]:
            flower = db.get(Flower, entry["flower_id"])
            if not flower:
                print("DB에 없어 건너뜀:", entry["flower_id"])
                continue
            features, source, dropped = convert(entry)
            print(f"\n[{flower.flower_id}]\n  특징: {flower.features}\n    -> {features}"
                  f"\n  출처({len(source)}자): {source}"
                  + (f"\n  길이 제한으로 뺀 출처: {dropped}" if dropped else ""))
            if apply:
                flower.features, flower.source = features, source
        if apply:
            db.commit()
    print("\n저장했습니다." if apply else "\n미리보기입니다. 저장하려면 --apply")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(sys.argv[1], "--apply" in sys.argv[2:])
