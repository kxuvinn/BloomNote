"""
Flickr의 자유 이용 라이선스 꽃다발 사진을 Openverse API로 모은다 (학습 보강용).
Instagram · Pinterest 등은 라이선스가 없고 자동 수집이 약관 위반이라 쓰지 않는다.

    python src/fetch_openverse_bouquets.py --out data/extra_bouquets2 --per-query 40

- 라이선스: CC0 · PDM · CC BY · CC BY-SA · CC BY-NC · CC BY-NC-SA (변경 금지 ND는 제외)
- 결과: <out>/images/ov_<id>.jpg, <out>/sources.csv (원본 주소 · 작성자 · 라이선스)
- 평가 세트와 겹치는지는 받은 뒤 이미지 비교로 따로 거른다
"""
from __future__ import annotations

import argparse
import csv
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://api.openverse.org/v1/images/"
UA = {"User-Agent": "flower-bouquet-train/1.0 (educational image-classification script)"}
LICENSES = "cc0,pdm,by,by-sa,by-nc,by-nc-sa"
QUERIES = [
    "gerbera bouquet", "gerbera flowers vase", "gerbera arrangement", "gerbera roses bouquet",
    "carnation bouquet", "carnations roses bouquet", "pink carnations vase",
    "rose bouquet", "roses gerbera bouquet", "mixed flower bouquet roses",
    "daisy bouquet", "daisies vase", "chrysanthemum bouquet", "mums bouquet",
    "lily bouquet", "lilies roses bouquet", "hydrangea bouquet", "freesia bouquet", "freesias vase",
    "tulip bouquet", "sunflower bouquet", "florist bouquet", "birthday flowers bouquet", "wedding bouquet roses",
]


def get(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.read()
        except Exception as e:  # 로그인 없이 쓰면 요청 제한(429)이 있어 길게 쉬었다가 다시
            wait = 60 * (attempt + 1) if "429" in str(e) else 5 * (attempt + 1)
            print(f"  [retry] {e} → {wait}s 대기", flush=True)
            time.sleep(wait)
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("data/extra_bouquets2"))
    ap.add_argument("--per-query", type=int, default=40)
    ap.add_argument("--min-side", type=int, default=400)
    ap.add_argument("--sleep", type=float, default=2.0)
    ap.add_argument("--queries", nargs="*", help="검색어 (없으면 기본 목록)")
    args = ap.parse_args()
    (args.out / "images").mkdir(parents=True, exist_ok=True)
    src = args.out / "sources.csv"
    seen = {r["id"] for r in csv.DictReader(open(src, encoding="utf-8"))} if src.exists() else set()
    fields = ["file", "id", "title", "query", "url", "creator", "license", "source"]
    with open(src, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        if not seen:
            w.writeheader()
        for q in (args.queries or QUERIES):
            got, page = 0, 1
            while got < args.per_query and page <= 2:
                qs = urllib.parse.urlencode({"q": q, "license": LICENSES, "source": "flickr", "page_size": 20,
                                             "page": page, "mature": "false"})
                raw = get(f"{API}?{qs}")
                time.sleep(args.sleep * 3)
                if not raw:
                    break
                results = json.loads(raw).get("results", [])
                if not results:
                    break
                for r in results:
                    if got >= args.per_query:
                        break
                    if r["id"] in seen or min(r.get("width") or 0, r.get("height") or 0) < args.min_side:
                        continue
                    data = get(r["url"])
                    if not data or len(data) < 10_000:
                        continue
                    dst = args.out / "images" / f"ov_{r['id']}.jpg"
                    dst.write_bytes(data)
                    w.writerow({"file": f"images/{dst.name}", "id": r["id"], "title": (r.get("title") or "")[:120],
                                "query": q, "url": r.get("foreign_landing_url", ""), "creator": (r.get("creator") or "")[:80],
                                "license": f"cc-{r['license']} {r.get('license_version') or ''}".strip(), "source": r["source"]})
                    seen.add(r["id"])
                    got += 1
                    time.sleep(args.sleep)
                page += 1
            f.flush()
            print(f"[{q}] {got}장", flush=True)
    print(f"[done] {len(seen)}장, 목록 {src}")


if __name__ == "__main__":
    main()
