"""
BloomNote ResNet50 전이학습 + 평가 (Azure ML 작업 / 로컬 공용)

2단계 학습
  1단계: 백본 동결, 분류 head만 학습 (lr 1e-3)
  2단계: layer4 + head만 풀어서 미세조정 (lr 1e-4), ReduceLROnPlateau
검증 macro F1 기준으로 최고 모델을 저장하고, EarlyStopping 으로 멈춘다.

결과 (outputs/ 에 저장, Azure ML이 자동으로 업로드)
  model.pt               state_dict + 클래스 목록 + 전처리 설정 (predict.py 가 읽음)
  model.onnx             (--export-onnx) 백엔드에서 onnxruntime 으로 쓸 때
  metrics.json           test 정확도, macro F1, 클래스별 지표
  confusion_matrix.png   혼동행렬
  threshold_table.csv    신뢰도 기준값별 '자동 승인 비율'과 그때의 정확도
  field_*                (--field-test) 직접 찍은 사진 평가 결과

로컬 빠른 점검
  python src/train.py --data data/flowers_split --epochs-head 1 --epochs-ft 1 --no-pretrained
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from torch.utils.data import DataLoader
from torchvision import datasets, models, transforms

try:
    import mlflow  # Azure ML 작업에서는 자동으로 워크스페이스에 기록됨
except ImportError:  # 로컬에 없으면 기록만 건너뜀
    mlflow = None

MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]


def log_metric(name, value, step=None):
    if mlflow is not None:
        try:
            mlflow.log_metric(name, float(value), step=step)
        except Exception:
            pass


def build_transforms(img: int):
    train_tf = transforms.Compose([
        transforms.RandomResizedCrop(img, scale=(0.7, 1.0)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(15),
        # 꽃 색이 라벨 정보라 색조(hue)·채도 왜곡은 넣지 않는다
        transforms.ColorJitter(brightness=0.2, contrast=0.2),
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


def build_model(n_classes: int, pretrained: bool, dropout: float):
    weights = models.ResNet50_Weights.IMAGENET1K_V2 if pretrained else None
    m = models.resnet50(weights=weights)
    m.fc = nn.Sequential(nn.Dropout(dropout), nn.Linear(m.fc.in_features, n_classes))
    return m


def set_trainable(model, stage: str):
    for p in model.parameters():
        p.requires_grad = False
    modules = [model.fc] if stage == "head" else [model.layer4, model.fc]
    for mod in modules:
        for p in mod.parameters():
            p.requires_grad = True


@torch.no_grad()
def predict_all(model, loader, device):
    model.eval()
    probs, ys = [], []
    for x, y in loader:
        out = torch.softmax(model(x.to(device)), dim=1)
        probs.append(out.cpu().numpy())
        ys.append(y.numpy())
    return np.concatenate(probs), np.concatenate(ys)


def run_stage(name, model, loaders, device, epochs, lr, patience, criterion, state, out_dir):
    params = [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.Adam(params, lr=lr)
    sched = torch.optim.lr_scheduler.ReduceLROnPlateau(opt, mode="max", factor=0.3, patience=2)
    bad = 0
    for ep in range(1, epochs + 1):
        model.train()
        t0, loss_sum, n = time.time(), 0.0, 0
        for x, y in loaders["train"]:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            opt.step()
            loss_sum += loss.item() * len(y)
            n += len(y)
        probs, ys = predict_all(model, loaders["val"], device)
        preds = probs.argmax(1)
        val_acc, val_f1 = accuracy_score(ys, preds), f1_score(ys, preds, average="macro")
        sched.step(val_f1)
        state["step"] += 1
        step = state["step"]
        log_metric("train_loss", loss_sum / n, step)
        log_metric("val_acc", val_acc, step)
        log_metric("val_macro_f1", val_f1, step)
        print(f"[{name} {ep}/{epochs}] loss {loss_sum / n:.4f} | val acc {val_acc:.4f} f1 {val_f1:.4f} | {time.time() - t0:.0f}s")

        if val_f1 > state["best_f1"]:
            state["best_f1"] = val_f1
            torch.save(model.state_dict(), out_dir / "best_weights.pt")
            bad = 0
        else:
            bad += 1
            if bad >= patience:
                print(f"[{name}] early stop")
                break


def evaluate(model, loader, classes, device, out_dir: Path, prefix: str):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    probs, ys = predict_all(model, loader, device)
    preds, conf = probs.argmax(1), probs.max(1)
    labels_idx = list(range(len(classes)))
    acc = accuracy_score(ys, preds)
    f1 = f1_score(ys, preds, average="macro", labels=labels_idx, zero_division=0)
    report = classification_report(ys, preds, labels=labels_idx, target_names=classes, output_dict=True, zero_division=0)
    cm = confusion_matrix(ys, preds, labels=labels_idx)

    fig, ax = plt.subplots(figsize=(1.2 * len(classes) + 2, 1.2 * len(classes) + 1))
    ax.imshow(cm, cmap="Blues")
    ax.set_xticks(labels_idx, classes, rotation=45, ha="right")
    ax.set_yticks(labels_idx, classes)
    ax.set_xlabel("predicted")
    ax.set_ylabel("true")
    for i in labels_idx:
        for j in labels_idx:
            ax.text(j, i, cm[i, j], ha="center", va="center", color="white" if cm[i, j] > cm.max() / 2 else "black")
    ax.set_title(f"{prefix} acc {acc:.3f} / macro F1 {f1:.3f}")
    fig.tight_layout()
    fig.savefig(out_dir / f"{prefix}_confusion_matrix.png", dpi=150)
    plt.close(fig)

    # 신뢰도 기준값: 이 값 이상이면 '자동 승인', 미만이면 '사장님 확인 필요'
    rows = ["threshold,auto_approve_ratio,accuracy_when_auto_approved"]
    for th in [0.5, 0.6, 0.7, 0.8, 0.9, 0.95]:
        mask = conf >= th
        cov = mask.mean()
        acc_th = (preds[mask] == ys[mask]).mean() if mask.any() else float("nan")
        rows.append(f"{th},{cov:.3f},{acc_th:.3f}")
    (out_dir / f"{prefix}_threshold_table.csv").write_text("\n".join(rows), encoding="utf-8")

    metrics = {"accuracy": acc, "macro_f1": f1, "n": int(len(ys)), "per_class": report}
    (out_dir / f"{prefix}_metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    log_metric(f"{prefix}_acc", acc)
    log_metric(f"{prefix}_macro_f1", f1)
    print(f"[{prefix}] acc {acc:.4f} | macro F1 {f1:.4f} | n={len(ys)}")
    return metrics


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True, help="train/ val/ test/ 가 있는 폴더")
    ap.add_argument("--field-test", help="직접 찍은 사진 폴더 (<label>/*.jpg), 클래스명은 학습과 같아야 함")
    ap.add_argument("--out", default="outputs")
    ap.add_argument("--img", type=int, default=224)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--epochs-head", type=int, default=8)
    ap.add_argument("--epochs-ft", type=int, default=12)
    ap.add_argument("--lr-head", type=float, default=1e-3)
    ap.add_argument("--lr-ft", type=float, default=1e-4)
    ap.add_argument("--dropout", type=float, default=0.3)
    ap.add_argument("--patience", type=int, default=5)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--no-pretrained", action="store_true", help="ImageNet 가중치 없이 (로컬 동작 점검용)")
    ap.add_argument("--export-onnx", action="store_true")
    args = ap.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    data = Path(args.data)
    print(f"device={device} data={data}")

    train_tf, eval_tf = build_transforms(args.img)
    ds = {
        "train": datasets.ImageFolder(data / "train", train_tf),
        "val": datasets.ImageFolder(data / "val", eval_tf),
        "test": datasets.ImageFolder(data / "test", eval_tf),
    }
    classes = ds["train"].classes
    assert ds["val"].classes == classes == ds["test"].classes, "train/val/test 클래스 폴더가 다름"
    loaders = {k: DataLoader(v, batch_size=args.batch, shuffle=(k == "train"), num_workers=args.workers,
                             pin_memory=device == "cuda") for k, v in ds.items()}
    print(f"classes={classes} | " + " ".join(f"{k}={len(v)}" for k, v in ds.items()))

    if mlflow is not None:
        try:
            mlflow.log_params({k: v for k, v in vars(args).items() if k not in ("data", "field_test", "out")})
            mlflow.log_param("classes", ",".join(classes))
        except Exception:
            pass

    model = build_model(len(classes), not args.no_pretrained, args.dropout).to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
    state = {"best_f1": -1.0, "step": 0}
    t0 = time.time()

    set_trainable(model, "head")
    run_stage("head", model, loaders, device, args.epochs_head, args.lr_head, args.patience, criterion, state, out_dir)
    if args.epochs_ft > 0:
        model.load_state_dict(torch.load(out_dir / "best_weights.pt", map_location=device))
        set_trainable(model, "finetune")
        run_stage("finetune", model, loaders, device, args.epochs_ft, args.lr_ft, args.patience, criterion, state, out_dir)

    train_minutes = (time.time() - t0) / 60
    log_metric("train_minutes", train_minutes)
    model.load_state_dict(torch.load(out_dir / "best_weights.pt", map_location=device))

    # predict.py 가 읽는 형식
    class_map_path = data / "class_map.json"
    class_ko = json.loads(class_map_path.read_text(encoding="utf-8")) if class_map_path.exists() else {}
    torch.save({
        "state_dict": model.state_dict(),
        "classes": classes,
        "classes_ko": [class_ko.get(c, c) for c in classes],
        "img": args.img, "mean": MEAN, "std": STD, "dropout": args.dropout,
    }, out_dir / "model.pt")

    metrics = evaluate(model, loaders["test"], classes, device, out_dir, "test")
    metrics["train_minutes"] = train_minutes
    metrics["best_val_macro_f1"] = state["best_f1"]
    (out_dir / "test_metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")

    if args.field_test:
        field = datasets.ImageFolder(args.field_test, eval_tf)
        # 학습 클래스 순서에 맞춰 라벨 번호를 다시 매긴다
        remap = {i: classes.index(c) for i, c in enumerate(field.classes)}
        field.samples = [(p, remap[y]) for p, y in field.samples]
        field.targets = [y for _, y in field.samples]
        evaluate(model, DataLoader(field, batch_size=args.batch, num_workers=args.workers), classes, device, out_dir, "field")

    if args.export_onnx:
        try:
            model.eval().cpu()
            torch.onnx.export(model, torch.randn(1, 3, args.img, args.img), out_dir / "model.onnx",
                              input_names=["image"], output_names=["logits"],
                              dynamic_axes={"image": {0: "batch"}}, opset_version=17)
            print("[onnx] saved")
        except Exception as e:  # ONNX는 선택 사항이라 실패해도 학습 결과는 그대로 둔다
            print(f"[onnx] 건너뜀: {e}")
    print(f"[done] {train_minutes:.1f} min, results in {out_dir}/")


if __name__ == "__main__":
    main()
