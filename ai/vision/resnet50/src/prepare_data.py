"""
BloomNote 꽃 분류 데이터 준비 스크립트

하는 일
  1) tf_flowers(5종)를 내려받고, 원하면 Oxford 102 일부 클래스와 직접 모은 사진 폴더를 합친다.
  2) 깨진 사진, 너무 작은 사진, 중복 사진(같은 바이트)을 뺀다.
  3) 클래스마다 최대 N장을 고정 시드로 뽑아 train / val / test 로 나눈다.
  4) data/flowers_split/{train,val,test}/{label}/... 로 복사하고
     split.csv(파일별 출처·라벨·분할)와 class_map.json(영문↔한글)을 만든다.

예시
  # BloomNote 10종 (기능명세서 v2): tf_flowers 4종 + iNaturalist 6종(src/fetch_inat.py로 먼저 받기)
  # 클래스당 200장 = 학습 140 / 검증 30 / 테스트 30
  python src/prepare_data.py --extra-dir data/extra --labels BLOOMNOTE10

  # (이전) tf_flowers 5종
  python src/prepare_data.py --labels daisy dandelion rose sunflower tulip --ratios 0.75 0.125 0.125

  # Oxford 102의 카네이션·거베라를 추가 (적은 클래스는 있는 만큼만 사용)
  python src/prepare_data.py --per-class 200 --oxford carnation gerbera

  # 직접 모은 사진 폴더 추가 (폴더 구조: extra/<label>/*.jpg, label은 영문 소문자)
  python src/prepare_data.py --extra-dir data/extra

한 번 나눈 split.csv는 GitHub에 올려서 팀 전체(Custom Vision 포함)가 같은 분할을 쓴다.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import random
import shutil
import tarfile
import urllib.request
from collections import defaultdict
from pathlib import Path

from PIL import Image

TF_FLOWERS_URL = "https://storage.googleapis.com/download.tensorflow.org/example_images/flower_photos.tgz"

# tf_flowers 폴더명 -> 우리 라벨
TF_FOLDER_TO_LABEL = {
    "daisy": "daisy",
    "dandelion": "dandelion",
    "roses": "rose",
    "sunflowers": "sunflower",
    "tulips": "tulip",
}

# Oxford 102 라벨 번호(1부터 시작, imagelabels.mat 기준) -> (우리 라벨, 공식 장수)
# 공식 장수로 번호가 맞는지 자동 검증한다. 장수가 다르면 스크립트가 멈춘다.
OXFORD_CLASSES = {
    "carnation": (31, 52),        # carnation
    "gerbera": (41, 127),         # barbeton daisy (Gerbera jamesonii)
    "oxeye_daisy": (49, 49),      # oxeye daisy
    "rose": (74, 171),            # rose
    "sunflower": (54, 61),        # sunflower
}

# 한글 이름 (RAG 문서, 앱 화면에서 같은 표를 쓴다)
LABEL_KO = {
    "daisy": "데이지",
    "dandelion": "민들레",
    "rose": "장미",
    "sunflower": "해바라기",
    "tulip": "튤립",
    "carnation": "카네이션",
    "gerbera": "거베라",
    "oxeye_daisy": "옥스아이데이지(불란서국화)",
    "chrysanthemum": "국화",
    "lily": "백합",
    "hydrangea": "수국",
    "freesia": "프리지아",
}

# 기능명세서 v2의 인식 대상 10종 (flower_id = 백엔드 Flowers 테이블 키)
BLOOMNOTE10 = ["rose", "tulip", "sunflower", "daisy", "gerbera",
               "carnation", "chrysanthemum", "lily", "hydrangea", "freesia"]

IMG_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def download(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        print(f"[download] {url}")
        urllib.request.urlretrieve(url, dest)
    return dest


def collect_tf_flowers(raw: Path) -> list[dict]:
    tgz = download(TF_FLOWERS_URL, raw / "flower_photos.tgz")
    root = raw / "flower_photos"
    if not root.exists():
        with tarfile.open(tgz) as t:
            t.extractall(raw)
    items = []
    for folder, label in TF_FOLDER_TO_LABEL.items():
        for p in sorted((root / folder).glob("*")):
            if p.suffix.lower() in IMG_EXT:
                items.append({"path": p, "label": label, "source": "tf_flowers", "license": "CC-BY",
                              "source_url": ""})
    return items


def collect_oxford(raw: Path, wanted: list[str]) -> list[dict]:
    # torchvision이 공식 사이트에서 102flowers.tgz, imagelabels.mat 을 받아 온다.
    from scipy.io import loadmat
    from torchvision.datasets import Flowers102

    Flowers102(root=str(raw), split="train", download=True)
    base = raw / "flowers-102"
    labels = loadmat(base / "imagelabels.mat")["labels"][0]  # 1..102, 8189개
    by_id = defaultdict(list)
    for i, lab in enumerate(labels, start=1):
        by_id[int(lab)].append(base / "jpg" / f"image_{i:05d}.jpg")

    items = []
    for name in wanted:
        if name not in OXFORD_CLASSES:
            raise SystemExit(f"알 수 없는 Oxford 클래스: {name} (가능: {list(OXFORD_CLASSES)})")
        oid, expected = OXFORD_CLASSES[name]
        files = by_id[oid]
        if len(files) != expected:
            raise SystemExit(
                f"Oxford 라벨 번호 확인 필요: {name}(id {oid}) 장수 {len(files)} != 공식 {expected}"
            )
        items += [{"path": p, "label": name, "source": "oxford102", "license": "research",
                   "source_url": ""} for p in files]
    return items


def collect_extra(extra_dir: Path) -> list[dict]:
    # fetch_inat.py가 만든 ATTRIBUTION.csv가 있으면 사진별 라이선스·원본 주소를 붙인다
    attr = {}
    attr_path = extra_dir / "ATTRIBUTION.csv"
    if attr_path.exists():
        with open(attr_path, encoding="utf-8") as f:
            attr = {row["file"]: row for row in csv.DictReader(f)}
    items = []
    for d in sorted(p for p in extra_dir.iterdir() if p.is_dir()):
        for p in sorted(d.rglob("*")):
            if p.suffix.lower() in IMG_EXT:
                a = attr.get(p.relative_to(extra_dir).as_posix(), {})
                items.append({"path": p, "label": d.name.lower(),
                              "source": "inaturalist" if a else f"extra:{extra_dir.name}",
                              "license": a.get("license", "own"), "source_url": a.get("observation_url", "")})
    return items


def clean(items: list[dict], min_size: int) -> tuple[list[dict], dict]:
    seen, kept = set(), []
    dropped = defaultdict(int)
    for it in items:
        try:
            data = it["path"].read_bytes()
            with Image.open(it["path"]) as im:
                im.verify()
            with Image.open(it["path"]) as im:
                w, h = im.size
        except Exception:
            dropped["broken"] += 1
            continue
        if min(w, h) < min_size:
            dropped["too_small"] += 1
            continue
        digest = hashlib.md5(data).hexdigest()
        if digest in seen:
            dropped["duplicate"] += 1
            continue
        seen.add(digest)
        it.update(width=w, height=h, md5=digest)
        kept.append(it)
    return kept, dict(dropped)


def split(items: list[dict], per_class: int, ratios: tuple[float, float, float], seed: int) -> list[dict]:
    rng = random.Random(seed)
    by_label = defaultdict(list)
    for it in items:
        by_label[it["label"]].append(it)
    out = []
    for label in sorted(by_label):
        group = sorted(by_label[label], key=lambda x: x["md5"])  # 실행 환경과 무관하게 같은 순서
        rng.shuffle(group)
        group = group[:per_class]
        n = len(group)
        n_val = max(1, round(n * ratios[1]))
        n_test = max(1, round(n * ratios[2]))
        n_train = n - n_val - n_test
        for i, it in enumerate(group):
            it["split"] = "train" if i < n_train else ("val" if i < n_train + n_val else "test")
            out.append(it)
        if n < per_class:
            print(f"[warn] {label}: {n}장뿐이라 {per_class}장을 채우지 못함 (train {n_train} / val {n_val} / test {n_test})")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", default="data/raw", help="원본 다운로드 폴더")
    ap.add_argument("--out", default="data/flowers_split", help="분할 결과 폴더")
    ap.add_argument("--per-class", type=int, default=200, help="클래스당 최대 장수")
    ap.add_argument("--ratios", type=float, nargs=3, default=[0.7, 0.15, 0.15],
                    help="train val test 비율 (200장이면 140/30/30)")
    ap.add_argument("--min-size", type=int, default=256, help="짧은 변 최소 픽셀 (Custom Vision 최소 256)")
    ap.add_argument("--labels", nargs="*", help="이 라벨만 사용. BLOOMNOTE10 = 기능명세서 10종")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--no-tf-flowers", action="store_true")
    ap.add_argument("--oxford", nargs="*", default=[], help=f"추가할 Oxford 클래스: {list(OXFORD_CLASSES)}")
    ap.add_argument("--extra-dir", type=Path, help="직접 모은 사진 폴더 (extra/<label>/*.jpg)")
    args = ap.parse_args()

    raw, out = Path(args.raw), Path(args.out)
    items = []
    if not args.no_tf_flowers:
        items += collect_tf_flowers(raw)
    if args.oxford:
        items += collect_oxford(raw, args.oxford)
    if args.extra_dir:
        items += collect_extra(args.extra_dir)
    if args.labels:
        wanted = []
        for lab in args.labels:
            wanted += BLOOMNOTE10 if lab == "BLOOMNOTE10" else [lab]
        missing = sorted(set(wanted) - {it["label"] for it in items})
        if missing:
            raise SystemExit(f"사진이 없는 라벨: {missing} (fetch_inat.py로 받았는지, --extra-dir를 줬는지 확인)")
        items = [it for it in items if it["label"] in set(wanted)]
    print(f"[collect] {len(items)}장")

    items, dropped = clean(items, args.min_size)
    print(f"[clean] 남은 사진 {len(items)}장, 제외 {dropped}")

    items = split(items, args.per_class, tuple(args.ratios), args.seed)

    if out.exists():
        shutil.rmtree(out)
    for it in items:
        dst = out / it["split"] / it["label"] / f"{it['source'].replace(':', '_')}_{it['path'].name}"
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(it["path"], dst)
        it["file"] = dst.relative_to(out).as_posix()

    with open(out / "split.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["file", "label", "label_ko", "split", "source", "license", "source_url",
                                          "original", "width", "height", "md5"])
        w.writeheader()
        for it in items:
            w.writerow({
                "file": it["file"], "label": it["label"], "label_ko": LABEL_KO.get(it["label"], it["label"]),
                "split": it["split"], "source": it["source"], "license": it.get("license", ""),
                "source_url": it.get("source_url", ""), "original": it["path"].name,
                "width": it["width"], "height": it["height"], "md5": it["md5"],
            })

    labels = sorted({it["label"] for it in items})
    class_map = {lab: LABEL_KO.get(lab, lab) for lab in labels}
    (out / "class_map.json").write_text(json.dumps(class_map, ensure_ascii=False, indent=2), encoding="utf-8")

    # 요약표
    table = defaultdict(lambda: defaultdict(int))
    for it in items:
        table[it["label"]][it["split"]] += 1
    print(f"\n{'label':<14}{'train':>7}{'val':>6}{'test':>6}")
    for lab in labels:
        t = table[lab]
        print(f"{lab:<14}{t['train']:>7}{t['val']:>6}{t['test']:>6}")
    print(f"\n[done] {out}/ (split.csv, class_map.json 포함)")


if __name__ == "__main__":
    main()
