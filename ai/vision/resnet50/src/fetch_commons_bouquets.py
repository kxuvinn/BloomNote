"""
실제 꽃다발 평가용 사진을 Wikimedia Commons에서 모은다 (자유 이용 라이선스만, 평가에만 사용).

    python src/fetch_commons_bouquets.py --out data/field_bouquets --per-query 25

결과
  data/field_bouquets/images/cm_<pageid>.jpg   (긴 변 1024px 썸네일)
  data/field_bouquets/sources.csv              파일 · 원본 주소 · 작성자 · 라이선스 · 제목 · 분류
  → 사람이 보고 labels.csv(file,labels)를 만든다. labels는 'rose;tulip' 처럼 ;로 구분
"""
from __future__ import annotations

import argparse
import csv
import html
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "flower-bouquet-eval/1.0 (educational image-classification evaluation script)"}
OK_LICENSE = re.compile(r"^(cc0|cc[- ]by(-sa)?[- ]?\d|public domain|pd)", re.I)
QUERIES = [
    "bouquet roses", "bouquet tulips", "bouquet sunflowers", "bouquet daisies", "bouquet gerbera",
    "bouquet carnations", "bouquet chrysanthemums", "bouquet lilies", "bouquet hydrangea", "bouquet freesia",
    "mixed flower bouquet", "wedding bouquet", "flower bouquet vase", "bouquet roses lilies", "bouquet gerberas roses",
]


def api(params: dict) -> dict:
    q = urllib.parse.urlencode({**params, "format": "json", "formatversion": 2})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(f"{API}?{q}", headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception as e:
            print(f"  [retry] {e}")
            time.sleep(3 * (attempt + 1))
    raise SystemExit("Commons API 실패")


def clean(s: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("data/field_bouquets"))
    ap.add_argument("--per-query", type=int, default=25)
    ap.add_argument("--min-side", type=int, default=600)
    ap.add_argument("--queries", nargs="*", help="검색어 (없으면 기본 목록)")
    ap.add_argument("--exclude", type=Path, nargs="*", default=[], help="이 sources.csv들의 pageid는 받지 않음 (평가 세트와 겹치지 않게)")
    ap.add_argument("--sleep", type=float, default=1.5)
    args = ap.parse_args()
    img_dir = args.out / "images"
    img_dir.mkdir(parents=True, exist_ok=True)
    src_path = args.out / "sources.csv"
    seen = set()
    if src_path.exists():
        seen = {r["pageid"] for r in csv.DictReader(open(src_path, encoding="utf-8"))}
    for ex in args.exclude:
        seen |= {r["pageid"] for r in csv.DictReader(open(ex, encoding="utf-8"))}
    new_file = not src_path.exists()
    fields = ["file", "pageid", "title", "query", "url", "author", "license", "categories"]
    with open(src_path, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        if new_file:
            w.writeheader()
        for query in (args.queries or QUERIES):
            res = api({"action": "query", "generator": "search", "gsrsearch": f"filetype:bitmap {query}",
                       "gsrnamespace": 6, "gsrlimit": 50, "prop": "imageinfo|categories", "cllimit": 20,
                       "iiprop": "url|size|mime|extmetadata", "iiurlwidth": 1024})
            pages = sorted(res.get("query", {}).get("pages", []), key=lambda p: p.get("index", 0))
            got = 0
            for p in pages:
                if got >= args.per_query:
                    break
                pid = str(p["pageid"])
                ii = (p.get("imageinfo") or [{}])[0]
                meta = ii.get("extmetadata", {})
                lic = clean(meta.get("LicenseShortName", {}).get("value", ""))
                if pid in seen or ii.get("mime") != "image/jpeg" or not OK_LICENSE.match(lic):
                    continue
                if min(ii.get("width", 0), ii.get("height", 0)) < args.min_side:
                    continue
                dst = img_dir / f"cm_{pid}.jpg"
                try:
                    with urllib.request.urlopen(urllib.request.Request(ii["thumburl"], headers=UA), timeout=60) as r:
                        dst.write_bytes(r.read())
                except Exception as e:
                    print(f"  [skip] {p['title']}: {e}")
                    continue
                w.writerow({"file": f"images/{dst.name}", "pageid": pid, "title": p["title"], "query": query,
                            "url": ii.get("descriptionurl", ""), "author": clean(meta.get("Artist", {}).get("value", ""))[:120],
                            "license": lic,
                            "categories": "; ".join(c["title"].replace("Category:", "") for c in p.get("categories", []))[:300]})
                seen.add(pid)
                got += 1
                time.sleep(args.sleep)  # Commons 요청 제한(429)을 피하려고 천천히
            f.flush()
            print(f"[{query}] {got}장", flush=True)
            time.sleep(1)
    print(f"[done] {len(seen)}장, 목록 {src_path}")


if __name__ == "__main__":
    main()
