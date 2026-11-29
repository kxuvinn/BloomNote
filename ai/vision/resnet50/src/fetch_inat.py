"""
tf_flowers에 없는 꽃 6종을 iNaturalist에서 모은다 (자유 이용 라이선스 사진만).

대상: gerbera 거베라, carnation 카네이션, chrysanthemum 국화, lily 백합, hydrangea 수국, freesia 프리지아
결과:
  data/extra/<label>/inat_<photo_id>.jpg
  data/extra/ATTRIBUTION.csv   (사진별 원본 주소 · 촬영자 · 라이선스, CC-BY 표기에 필요)

규칙
  - 관찰 1건에서 사진 1장만 쓴다 (같은 꽃의 연속 사진이 학습·테스트에 나뉘어 들어가는 것을 막음)
  - 한 촬영자당 최대 --per-user 장 (특정 사람 사진에 치우치지 않게)
  - 라이선스: 기본 cc0, cc-by, cc-by-nc (수업 과제 = 비상업). --commercial 이면 cc0, cc-by만
  - 이미 받은 사진은 건너뛰므로 중간에 끊겨도 다시 실행하면 이어서 받는다

예시
  python src/fetch_inat.py                      # 6종, 종당 260장
  python src/fetch_inat.py --labels freesia --target 300
  python src/fetch_inat.py --dry-run            # 어떤 분류군으로 찾는지만 확인

받은 뒤에는 data/extra/<label>/ 폴더를 한 번 훑어서 꽃이 안 보이는 사진(잎만, 화분 전체, 글자)을 지운다.
"""
from __future__ import annotations

import argparse
import csv
import json
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

API = "https://api.inaturalist.org/v1"
UA = {"User-Agent": "bloomnote-vision (student project; contact via GitHub aneyna/flower)"}

# 라벨 -> 찾을 학명 후보 (앞에서부터 정확히 일치하는 분류군을 쓴다)
# 꽃집에서 파는 원예종에 가까운 이름을 먼저 둔다.
TAXA = {
    "gerbera": ["Gerbera jamesonii", "Gerbera"],
    "carnation": ["Dianthus caryophyllus"],
    "chrysanthemum": ["Chrysanthemum morifolium", "Chrysanthemum × morifolium", "Chrysanthemum"],
    "lily": ["Lilium"],
    "hydrangea": ["Hydrangea macrophylla"],
    "freesia": ["Freesia × hybrida", "Freesia hybrida", "Freesia"],
}

# 꽃집 꽃에 가까운 분류군만 '모두' 합쳐서 받는 라벨 (TAXA보다 우선).
# 속(genus) 전체로 받으면 야생종(야생 패랭이·나리, Freesia laxa 등)이 섞여서 따로 지정한다.
COMBINE = {
    "carnation": ["Dianthus caryophyllus"],  # complex가 아닌 종 단위
    "lily": ["Lilium longiflorum", "Lilium candidum", "Lilium formosanum"],  # 흰 나팔백합 계열
    "freesia": ["Freesia × kewensis", "Freesia leichtlinii"],  # 원예 프리지아와 그 부모종
}
RANK_ORDER = {"species": 0, "hybrid": 1, "subspecies": 2, "variety": 2, "complex": 3, "genus": 4}

LICENSES = ["cc0", "cc-by", "cc-by-nc"]
LICENSES_COMMERCIAL = ["cc0", "cc-by"]


def get_json(url: str, params: dict) -> dict:
    q = urllib.parse.urlencode(params, doseq=True)
    req = urllib.request.Request(f"{url}?{q}", headers=UA)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # 429 · 일시 오류는 잠깐 쉬고 다시
            wait = 5 * (attempt + 1)
            print(f"  [retry {attempt + 1}] {e} → {wait}s 대기")
            time.sleep(wait)
    raise SystemExit(f"API 요청 실패: {url}")


def norm(name: str) -> str:
    return name.replace("×", "").replace("  ", " ").strip().lower()


def resolve_taxon(names: list[str], min_obs: int) -> dict:
    """후보 학명 중 관찰 수가 min_obs 이상인 첫 분류군. 모두 적으면 관찰이 가장 많은 것."""
    found = []
    for name in names:
        res = get_json(f"{API}/taxa", {"q": name, "is_active": "true", "per_page": 30})["results"]
        for t in res:
            if norm(t["name"]) == norm(name):
                if (t.get("observations_count") or 0) >= min_obs:
                    return t
                found.append(t)
                break
        time.sleep(1)
    if not found:
        raise SystemExit(f"분류군을 찾지 못함: {names}")
    return max(found, key=lambda t: t.get("observations_count") or 0)


def resolve_exact(name: str) -> dict:
    """학명이 정확히 같은 분류군. 같은 이름이 여럿이면 species를 complex보다 먼저 고른다."""
    res = get_json(f"{API}/taxa", {"q": name, "is_active": "true", "per_page": 30})["results"]
    time.sleep(1)
    hits = [t for t in res if norm(t["name"]) == norm(name)]
    if not hits:
        raise SystemExit(f"분류군을 찾지 못함: {name}")
    return min(hits, key=lambda t: RANK_ORDER.get(t.get("rank"), 9))


def resolve_combined(names: list[str]) -> dict:
    taxa = [resolve_exact(n) for n in names]
    return {"id": ",".join(str(t["id"]) for t in taxa),
            "name": " + ".join(f"{t['name']} ({t.get('rank')})" for t in taxa),
            "rank": "combined",
            "observations_count": sum(t.get("observations_count") or 0 for t in taxa)}


def fetch_label(label: str, taxon: dict, out: Path, target: int, per_user: int, licenses: list[str],
                writer, done_ids: set[str]) -> int:
    folder = out / label
    folder.mkdir(parents=True, exist_ok=True)
    have = len([p for p in folder.glob("inat_*.jpg")])
    users = Counter()
    page, saved = 1, have
    while saved < target:
        data = get_json(f"{API}/observations", {
            "taxon_id": taxon["id"], "photo_license": ",".join(licenses), "photos": "true",
            "quality_grade": "any", "order_by": "votes", "per_page": 200, "page": page,
        })
        results = data["results"]
        if not results:
            print(f"  [{label}] 더 이상 관찰이 없음")
            break
        for obs in results:
            if saved >= target:
                break
            user = (obs.get("user") or {}).get("login", "?")
            photos = [p for p in obs.get("photos", []) if p.get("license_code") in licenses]
            if not photos or users[user] >= per_user:
                continue
            p = photos[0]
            pid = str(p["id"])
            users[user] += 1
            if pid in done_ids:
                continue
            url = p["url"].replace("/square.", "/large.")
            dst = folder / f"inat_{pid}.jpg"
            try:
                req = urllib.request.Request(url, headers=UA)
                with urllib.request.urlopen(req, timeout=30) as r:
                    dst.write_bytes(r.read())
            except Exception as e:
                print(f"  [skip] {url}: {e}")
                continue
            writer.writerow({
                "file": f"{label}/{dst.name}", "label": label, "photo_id": pid,
                "observation_url": f"https://www.inaturalist.org/observations/{obs['id']}",
                "photographer": (p.get("attribution") or user), "license": p["license_code"],
                "taxon": (obs.get("taxon") or {}).get("name", ""),
            })
            done_ids.add(pid)
            saved += 1
            time.sleep(0.5)  # iNaturalist 권장: 초당 1회 안팎
        print(f"  [{label}] page {page}: {saved}/{target}장")
        page += 1
        time.sleep(1)
    return saved


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("data/extra"))
    ap.add_argument("--labels", nargs="*", default=list(TAXA), help=f"가능: {list(TAXA)}")
    ap.add_argument("--target", type=int, default=260, help="종당 목표 장수 (정리 후 200장이 남도록 여유)")
    ap.add_argument("--per-user", type=int, default=5)
    ap.add_argument("--commercial", action="store_true", help="NC(비상업) 라이선스 제외")
    ap.add_argument("--skip-csv", type=Path, default=Path("data/extra_removed/ATTRIBUTION_removed.csv"),
                    help="다시 받지 않을 사진 목록 (photo_id 열)")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    licenses = LICENSES_COMMERCIAL if args.commercial else LICENSES
    args.out.mkdir(parents=True, exist_ok=True)
    attr_path = args.out / "ATTRIBUTION.csv"
    done_ids = set()
    if attr_path.exists():
        with open(attr_path, encoding="utf-8") as f:
            done_ids = {row["photo_id"] for row in csv.DictReader(f)}
    # 검토에서 뺀 사진(--skip-csv)은 다시 받지 않는다
    if args.skip_csv and args.skip_csv.exists():
        with open(args.skip_csv, encoding="utf-8") as f:
            skipped = {row["photo_id"] for row in csv.DictReader(f)}
        print(f"[skip] 검토에서 뺀 사진 {len(skipped)}장은 다시 받지 않음 ({args.skip_csv})")
        done_ids |= skipped

    fields = ["file", "label", "photo_id", "observation_url", "photographer", "license", "taxon"]
    new_file = not attr_path.exists()
    with open(attr_path, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        if new_file:
            writer.writeheader()
        for label in args.labels:
            if label not in TAXA:
                raise SystemExit(f"알 수 없는 라벨: {label} (가능: {list(TAXA)})")
            if label in COMBINE:
                taxon = resolve_combined(COMBINE[label])
            else:
                taxon = resolve_taxon(TAXA[label], min_obs=args.target * 5)
            print(f"[{label}] taxon {taxon['id']} {taxon['name']} ({taxon.get('rank')}), 관찰 {taxon.get('observations_count')}건")
            if args.dry_run:
                continue
            n = fetch_label(label, taxon, args.out, args.target, args.per_user, licenses, writer, done_ids)
            f.flush()
            print(f"[{label}] 완료 {n}장")
    print(f"\n[done] {args.out}/  출처 목록: {attr_path}")


if __name__ == "__main__":
    main()
