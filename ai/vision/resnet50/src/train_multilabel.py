"""
BloomNote 다중 라벨 학습: 꽃마다 "있다 / 없다"를 따로 판단한다 (sigmoid + BCEWithLogitsLoss).
꽃다발 한 장에서 들어 있는 꽃을 모두 고르기 위한 모델이다.

왜 합성 꽃다발(모자이크)을 쓰나
  학습 사진은 거의 다 꽃 한 종류만 나온 사진이라, 손실 함수만 바꾸면 "여러 꽃이 함께 있는 사진"을 본 적이 없다.
  그래서 학습 중에 사진 2~4장을 격자로 이어 붙여 합성 꽃다발을 만들고, 들어간 꽃을 모두 정답으로 준다.
  검증 · 테스트용 합성 꽃다발은 시드를 고정해 한 번만 만든다 (같은 분할의 val / test 사진만 사용).

꽃별 기준값
  검증 세트(한 송이 + 합성 꽃다발)에서 꽃마다 F1이 가장 높은 기준값을 골라 model.pt 에 함께 저장한다.

결과 (outputs/)
  model.pt                     state_dict + classes + mode="multilabel" + thresholds (predict.py가 읽음)
  test_metrics.json            한 송이 사진 · 합성 꽃다발 각각의 지표, 꽃별 정밀도 · 재현율 · F1, 기준값
  test_mosaic_examples.png     합성 꽃다발 예시와 예측
  field_*                      (--field-csv) 실제 꽃다발 사진 평가

    python src/train_multilabel.py --data data/flowers_split --out runs/ml-local
    python src/train_multilabel.py --data data/flowers_split --out runs/ml-quick --epochs-head 1 --epochs-ft 1 --limit 40
"""
from __future__ import annotations

import argparse
import csv
import json
import random
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image, ImageOps
from torch.utils.data import DataLoader, Dataset
from torchvision import datasets, transforms

from train import MEAN, STD, build_model, log_metric, set_trainable

def load_rgb(path) -> Image.Image:
    with Image.open(path) as im:
        return ImageOps.exif_transpose(im).convert("RGB")


def make_mosaic(paths: list, img: int, rng: random.Random, train: bool) -> Image.Image:
    """꽃 사진 2~4장을 격자(1x2, 2x1, 2x2)로 붙인 합성 꽃다발. 3장이면 한 장을 한 번 더 쓴다."""
    n = len(paths)
    rows, cols = ((1, 2) if rng.random() < 0.5 else (2, 1)) if n == 2 else (2, 2)
    canvas = Image.new("RGB", (img, img))
    cells = [(r, c) for r in range(rows) for c in range(cols)]
    tiles = list(paths) + [paths[rng.randrange(n)] for _ in range(len(cells) - n)]
    rng.shuffle(tiles)
    w, h = img // cols, img // rows
    for (r, c), p in zip(cells, tiles):
        im = load_rgb(p)
        if train:  # 학습: 무작위로 잘라 다양하게
            s = rng.uniform(0.5, 1.0) ** 0.5
            cw, ch = int(im.width * s), int(im.height * s)
            x0, y0 = rng.randint(0, im.width - cw), rng.randint(0, im.height - ch)
            im = im.crop((x0, y0, x0 + cw, y0 + ch))
        canvas.paste(ImageOps.fit(im, (w, h)), (c * w, r * h))  # 평가: 가운데를 고정해서 자름
    return canvas


class MultiLabelSet(Dataset):
    """한 송이 사진 + (train이면 매번 새로, val/test면 고정된) 합성 꽃다발."""

    def __init__(self, folder: Path, classes: list[str], tf, img: int, mosaic_ratio: float, n_mosaic: int,
                 train: bool, seed: int, limit: int = 0, extra: list | None = None, extra_repeat: int = 1):
        base = datasets.ImageFolder(folder)
        assert base.classes == classes, "클래스 폴더가 다름"
        self.samples = base.samples
        if limit:
            rng = random.Random(seed)
            by = {}
            for p, y in self.samples:
                by.setdefault(y, []).append((p, y))
            self.samples = [s for v in by.values() for s in rng.sample(v, min(limit, len(v)))]
        self.by_class = {}
        for p, y in self.samples:
            self.by_class.setdefault(y, []).append(p)
        self.k, self.tf, self.img, self.train, self.ratio = len(classes), tf, img, train, mosaic_ratio
        self.rng = random.Random(seed)
        # val / test: 합성 꽃다발 목록을 미리 고정
        self.fixed = [] if train else [self._draw(random.Random(seed + i)) for i in range(n_mosaic)]
        # 학습 전용: 실제 꽃다발 사진 [(경로, [꽃 번호, ...])]. 장수가 적어 extra_repeat번 반복해서 섞는다
        self.extra = list(extra or []) if train else []
        self.n_extra = len(self.extra) * extra_repeat

    def _draw(self, rng: random.Random):
        n_flowers = rng.choice([2, 2, 3, 4])
        ys = rng.sample(sorted(self.by_class), n_flowers)
        paths = [rng.choice(self.by_class[y]) for y in ys]
        return paths, ys, rng.randrange(1 << 30)

    def __len__(self):
        if not self.train:
            return len(self.samples) + len(self.fixed)
        return int(len(self.samples) / (1 - self.ratio)) + self.n_extra

    def target(self, ys):
        t = torch.zeros(self.k)
        t[list(ys)] = 1.0
        return t

    def __getitem__(self, i):
        if self.train:
            if i < len(self.samples):  # 앞부분은 한 송이 사진, 나머지(mosaic_ratio 만큼)는 합성 꽃다발
                p, y = self.samples[i]
                return self.tf(load_rgb(p)), self.target([y])
            j = i - len(self.samples)
            if j < self.n_extra:  # 실제 꽃다발 사진
                p, ys = self.extra[j % len(self.extra)]
                return self.tf(load_rgb(p)), self.target(ys)
            rng = random.Random(int(torch.randint(1 << 30, (1,))))  # DataLoader 작업자마다 다른 난수
            paths, ys, s = self._draw(rng)
            return self.tf(make_mosaic(paths, self.img, random.Random(s), True)), self.target(ys)
        if i < len(self.samples):
            p, y = self.samples[i]
            return self.tf(load_rgb(p)), self.target([y])
        paths, ys, s = self.fixed[i - len(self.samples)]
        return self.tf(make_mosaic(paths, self.img, random.Random(s), False)), self.target(ys)


def load_extra(csv_path, classes) -> list:
    """학습용 실제 꽃다발 사진 목록 (file,labels).
    labels가 비어 있으면 '10종이 하나도 없는 사진'(스톡, 델피니움 등)으로 쓴다: 모든 꽃이 '없다'가 정답."""
    csv_path = Path(csv_path)
    if not csv_path.exists():
        return []
    out = []
    for r in csv.DictReader(open(csv_path, encoding="utf-8")):
        names = [x.strip() for x in r["labels"].split(";") if x.strip()]
        if any(x not in classes for x in names):
            continue  # 라벨 오타 등은 건너뜀
        out.append((csv_path.parent / r["file"], [classes.index(x) for x in names]))
    neg = sum(1 for _, ys in out if not ys)
    print(f"[extra] 실제 꽃다발 학습 사진 {len(out)}장 (10종 없음 {neg}장) ({csv_path})")
    return out


def build_tf(img: int):
    train_tf = transforms.Compose([
        transforms.RandomResizedCrop(img, scale=(0.7, 1.0)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(15),
        transforms.ColorJitter(brightness=0.2, contrast=0.2),  # 꽃 색이 라벨 정보라 색조는 건드리지 않음
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])
    eval_tf = transforms.Compose([
        transforms.Resize(int(img * 256 / 224)),
        transforms.CenterCrop(img),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])
    return train_tf, eval_tf


@torch.no_grad()
def predict_all(model, loader, device):
    model.eval()
    ps, ts = [], []
    for x, t in loader:
        ps.append(torch.sigmoid(model(x.to(device))).cpu().numpy())
        ts.append(t.numpy())
    return np.concatenate(ps), np.concatenate(ts)


def multilabel_metrics(probs, targets, th, classes):
    from sklearn.metrics import f1_score, precision_recall_fscore_support
    pred = (probs >= np.asarray(th)[None, :]).astype(int)
    tgt = targets.astype(int)
    p, r, f, s = precision_recall_fscore_support(tgt, pred, average=None, zero_division=0)
    per = {c: {"precision": float(p[i]), "recall": float(r[i]), "f1": float(f[i]), "support": int(s[i]),
               "threshold": float(th[i])} for i, c in enumerate(classes)}
    exact = float((pred == tgt).all(1).mean())
    empty = float((pred.sum(1) == 0).mean())
    return {"macro_f1": float(f1_score(tgt, pred, average="macro", zero_division=0)),
            "micro_f1": float(f1_score(tgt, pred, average="micro", zero_division=0)),
            "samples_f1": float(f1_score(tgt, pred, average="samples", zero_division=0)),
            "exact_match": exact, "no_flower_predicted": empty, "n": int(len(tgt)), "per_class": per}


def pick_thresholds(probs, targets, grid=np.arange(0.05, 0.96, 0.05)):
    """꽃마다 검증 F1이 가장 높은 기준값. 동점이면 0.5에 가까운 값."""
    th = []
    for j in range(probs.shape[1]):
        best = (-1, 0.5)
        for t in grid:
            pred = probs[:, j] >= t
            tp = (pred & (targets[:, j] == 1)).sum()
            fp = (pred & (targets[:, j] == 0)).sum()
            fn = (~pred & (targets[:, j] == 1)).sum()
            f1 = 2 * tp / max(2 * tp + fp + fn, 1)
            if f1 > best[0] + 1e-9 or (abs(f1 - best[0]) < 1e-9 and abs(t - 0.5) < abs(best[1] - 0.5)):
                best = (f1, float(round(t, 2)))
        th.append(best[1])
    return th


def run_stage(name, model, loaders, device, epochs, lr, patience, state, out_dir):
    crit = nn.BCEWithLogitsLoss()
    opt = torch.optim.Adam([p for p in model.parameters() if p.requires_grad], lr=lr)
    sched = torch.optim.lr_scheduler.ReduceLROnPlateau(opt, mode="max", factor=0.3, patience=2)
    bad = 0
    for ep in range(1, epochs + 1):
        model.train()
        t0, loss_sum, n = time.time(), 0.0, 0
        for x, t in loaders["train"]:
            x, t = x.to(device), t.to(device)
            opt.zero_grad()
            loss = crit(model(x), t)
            loss.backward()
            opt.step()
            loss_sum += loss.item() * len(t)
            n += len(t)
        probs, tgts = predict_all(model, loaders["val"], device)
        val_f1 = multilabel_metrics(probs, tgts, [0.5] * tgts.shape[1], state["classes"])["macro_f1"]
        sched.step(val_f1)
        state["step"] += 1
        log_metric("train_loss", loss_sum / n, state["step"])
        log_metric("val_macro_f1_at_0.5", val_f1, state["step"])
        print(f"[{name} {ep}/{epochs}] loss {loss_sum / n:.4f} | val macro F1@0.5 {val_f1:.4f} | {time.time() - t0:.0f}s",
              flush=True)
        if val_f1 > state["best"]:
            state["best"] = val_f1
            torch.save(model.state_dict(), out_dir / "best_weights.pt")
            bad = 0
        else:
            bad += 1
            if bad >= patience:
                print(f"[{name}] early stop")
                break


def save_examples(ds, probs, th, classes, out_path, n=8):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    start = len(ds.samples)
    fig, axes = plt.subplots(2, n // 2, figsize=(4 * n // 2, 9))
    for ax, k in zip(axes.flat, range(n)):
        paths, ys, s = ds.fixed[k]
        ax.imshow(make_mosaic(paths, 320, random.Random(s), False))
        pr = probs[start + k]
        got = [classes[j] for j in range(len(classes)) if pr[j] >= th[j]]
        ax.set_title("true: " + ", ".join(sorted(classes[y] for y in ys)) + "\npred: " + ", ".join(sorted(got)),
                     fontsize=9, color="green" if sorted(got) == sorted(classes[y] for y in ys) else "red")
        ax.axis("off")
    fig.tight_layout()
    fig.savefig(out_path, dpi=110)
    plt.close(fig)


def eval_field(model, csv_path: Path, classes, th, tf, device, out_dir):
    """실제 꽃다발 사진: CSV 열 file,labels  (labels는 'rose;tulip' 처럼 ;로 구분, 파일은 CSV 기준 상대경로)."""
    rows = list(csv.DictReader(open(csv_path, encoding="utf-8")))
    xs, ts = [], []
    for r in rows:
        xs.append(tf(load_rgb(csv_path.parent / r["file"])))
        t = np.zeros(len(classes))
        for lab in filter(None, r["labels"].split(";")):
            t[classes.index(lab.strip())] = 1
        ts.append(t)
    probs = []
    model.eval()
    with torch.no_grad():
        for i in range(0, len(xs), 32):
            probs.append(torch.sigmoid(model(torch.stack(xs[i:i + 32]).to(device))).cpu().numpy())
    probs, ts = np.concatenate(probs), np.array(ts)
    m = multilabel_metrics(probs, ts, th, classes)
    (out_dir / "field_metrics.json").write_text(json.dumps(m, ensure_ascii=False, indent=2), encoding="utf-8")
    with open(out_dir / "field_predictions.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["file", "true", "pred"] + classes)
        for r, pr in zip(rows, probs):
            got = ";".join(c for j, c in enumerate(classes) if pr[j] >= th[j])
            w.writerow([r["file"], r["labels"], got] + [f"{v:.3f}" for v in pr])
    print(f"[field] macro F1 {m['macro_f1']:.4f} | 사진별 F1 {m['samples_f1']:.4f} | 정확히 일치 {m['exact_match']:.3f} | n={m['n']}")
    return m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", default="outputs")
    ap.add_argument("--img", type=int, default=224)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--epochs-head", type=int, default=8)
    ap.add_argument("--epochs-ft", type=int, default=15)
    ap.add_argument("--lr-head", type=float, default=1e-3)
    ap.add_argument("--lr-ft", type=float, default=1e-4)
    ap.add_argument("--dropout", type=float, default=0.3)
    ap.add_argument("--patience", type=int, default=5)
    ap.add_argument("--mosaic-ratio", type=float, default=0.5, help="학습 배치 중 합성 꽃다발 비율")
    ap.add_argument("--n-mosaic", type=int, default=300, help="검증 · 테스트 합성 꽃다발 수 (각각)")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--limit", type=int, default=0, help="클래스당 최대 장수 (빠른 점검용)")
    ap.add_argument("--no-pretrained", action="store_true")
    ap.add_argument("--field-csv", help="실제 꽃다발 사진 목록 (file,labels)")
    ap.add_argument("--extra-csv", help="학습에 더할 실제 꽃다발 사진 (file,labels). 없으면 <data>/extra_bouquets/labels.csv")
    ap.add_argument("--unfreeze-layer3", action="store_true", help="미세조정 단계에서 layer3까지 풀기 (기본: layer4만)")
    ap.add_argument("--extra-repeat", type=int, default=4, help="한 에폭에 실제 꽃다발 사진을 몇 번 반복할지")
    args = ap.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    random.seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    data = Path(args.data)
    classes = datasets.ImageFolder(data / "train").classes
    train_tf, eval_tf = build_tf(args.img)
    n_val = max(20, args.n_mosaic * args.limit // 140) if args.limit else args.n_mosaic
    ds = {
        "train": MultiLabelSet(data / "train", classes, train_tf, args.img, args.mosaic_ratio, 0, True, args.seed, args.limit,
                               extra=load_extra(args.extra_csv or data / "extra_bouquets" / "labels.csv", classes),
                               extra_repeat=args.extra_repeat),
        "val": MultiLabelSet(data / "val", classes, eval_tf, args.img, 0, n_val, False, args.seed + 1000, args.limit),
        "test": MultiLabelSet(data / "test", classes, eval_tf, args.img, 0, n_val, False, args.seed + 2000, args.limit),
    }
    loaders = {k: DataLoader(v, batch_size=args.batch, shuffle=(k == "train"), num_workers=args.workers,
                             pin_memory=device == "cuda") for k, v in ds.items()}
    print(f"device={device} classes={classes}")
    print(" | ".join(f"{k}: 한 송이 {len(v.samples)} + 합성 {len(v.fixed) if not v.train else '매번 생성'}"
                     for k, v in ds.items()), flush=True)

    model = build_model(len(classes), not args.no_pretrained, args.dropout).to(device)
    state = {"best": -1.0, "step": 0, "classes": classes}
    t0 = time.time()
    set_trainable(model, "head")
    run_stage("head", model, loaders, device, args.epochs_head, args.lr_head, args.patience, state, out_dir)
    if args.epochs_ft > 0:
        model.load_state_dict(torch.load(out_dir / "best_weights.pt", map_location=device))
        set_trainable(model, "finetune")
        if args.unfreeze_layer3:
            for prm in model.layer3.parameters():
                prm.requires_grad = True
        run_stage("finetune", model, loaders, device, args.epochs_ft, args.lr_ft, args.patience, state, out_dir)
    train_minutes = (time.time() - t0) / 60
    model.load_state_dict(torch.load(out_dir / "best_weights.pt", map_location=device))

    # 꽃별 기준값: 검증 세트에서 고른다
    vp, vt = predict_all(model, loaders["val"], device)
    th = pick_thresholds(vp, vt)
    print("[threshold] " + ", ".join(f"{c} {t}" for c, t in zip(classes, th)))

    class_map = data / "class_map.json"
    ko = json.loads(class_map.read_text(encoding="utf-8")) if class_map.exists() else {}
    torch.save({
        "state_dict": model.state_dict(), "classes": classes, "classes_ko": [ko.get(c, c) for c in classes],
        "img": args.img, "mean": MEAN, "std": STD, "dropout": args.dropout,
        "mode": "multilabel", "thresholds": th,
    }, out_dir / "model.pt")

    tp, tt = predict_all(model, loaders["test"], device)
    n1 = len(ds["test"].samples)
    single, mosaic = multilabel_metrics(tp[:n1], tt[:n1], th, classes), multilabel_metrics(tp[n1:], tt[n1:], th, classes)
    top1 = float((tp[:n1].argmax(1) == tt[:n1].argmax(1)).mean())
    metrics = {"single_top1_accuracy": top1, "single": single, "mosaic": mosaic, "thresholds": dict(zip(classes, th)),
               "train_minutes": train_minutes, "best_val_macro_f1_at_0.5": state["best"]}
    (out_dir / "test_metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    np.save(out_dir / "test_probs.npy", tp)
    np.save(out_dir / "test_targets.npy", tt)
    save_examples(ds["test"], tp, th, classes, out_dir / "test_mosaic_examples.png")
    for k, v in [("single_top1_acc", top1), ("single_macro_f1", single["macro_f1"]),
                 ("mosaic_macro_f1", mosaic["macro_f1"]), ("mosaic_exact_match", mosaic["exact_match"])]:
        log_metric(k, v)
    print(f"[test 한 송이] 1등 정확도 {top1:.4f} | macro F1 {single['macro_f1']:.4f} | 정확히 한 꽃만 {single['exact_match']:.3f}")
    print(f"[test 합성 꽃다발] macro F1 {mosaic['macro_f1']:.4f} | 사진별 F1 {mosaic['samples_f1']:.4f} | "
          f"정확히 일치 {mosaic['exact_match']:.3f} | n={mosaic['n']}")
    if args.field_csv:
        eval_field(model, Path(args.field_csv), classes, th, eval_tf, device, out_dir)
    print(f"[done] {train_minutes:.1f} min, results in {out_dir}/")


if __name__ == "__main__":
    main()
