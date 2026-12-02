"""
Custom Vision으로 같은 분할(split.csv)을 학습하고, ResNet50과 같은 테스트 사진으로 평가한다.

    python src/customvision.py train      # 프로젝트 생성 → 학습 사진 업로드 → 학습 → 게시
    python src/customvision.py eval       # 테스트 사진 예측 → runs/customvision/ 에 지표 저장

- 키 · 주소는 .env 에서 읽는다 (azure/setup_customvision.py 가 만든다). 커밋 금지.
- 학습 사진(split=train)만 올린다. 테스트 사진은 절대 올리지 않는다.
- 결과 파일 형식은 train.py 와 같다 (test_metrics.json, test_confusion_matrix.png, test_threshold_table.csv).
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import time
from pathlib import Path

import numpy as np
from dotenv import load_dotenv
from msrest.authentication import ApiKeyCredentials

from azure.cognitiveservices.vision.customvision.prediction import CustomVisionPredictionClient
from azure.cognitiveservices.vision.customvision.training import CustomVisionTrainingClient
from azure.cognitiveservices.vision.customvision.training.models import ImageFileCreateBatch, ImageFileCreateEntry

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / "runs" / "customvision" / "state.json"


def clients():
    load_dotenv(ROOT / ".env")
    t = CustomVisionTrainingClient(os.environ["CV_TRAINING_ENDPOINT"],
                                   ApiKeyCredentials(in_headers={"Training-key": os.environ["CV_TRAINING_KEY"]}))
    p = CustomVisionPredictionClient(os.environ["CV_PREDICTION_ENDPOINT"],
                                     ApiKeyCredentials(in_headers={"Prediction-key": os.environ["CV_PREDICTION_KEY"]}))
    return t, p


def load_state() -> dict:
    return json.loads(STATE.read_text()) if STATE.exists() else {}


def save_state(s: dict):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(s, indent=2, ensure_ascii=False))


def rows(data: Path, split: str) -> list[dict]:
    return [r for r in csv.DictReader(open(data / "split.csv", encoding="utf-8")) if r["split"] == split]


def train(args):
    t, _ = clients()
    s = load_state()
    data = Path(args.data)

    if "project_id" not in s:
        domain = next(d for d in t.get_domains() if d.type == "Classification" and d.name == args.domain)
        proj = t.create_project(args.project, description="BloomNote 꽃 10종 (ResNet50과 같은 split.csv)",
                                domain_id=domain.id, classification_type="Multiclass")
        s.update(project_id=proj.id, domain=args.domain, uploaded=False)
        save_state(s)
        print(f"[project] {proj.name} ({args.domain}) {proj.id}")
    pid = s["project_id"]

    tags = {tg.name: tg.id for tg in t.get_tags(pid)}
    train_rows = rows(data, "train")
    for label in sorted({r["label"] for r in train_rows}):
        if label not in tags:
            tags[label] = t.create_tag(pid, label).id

    if not s.get("uploaded"):
        ok = 0
        for i in range(0, len(train_rows), 64):  # 한 번에 최대 64장
            batch = [ImageFileCreateEntry(name=r["file"], contents=(data / r["file"]).read_bytes(),
                                          tag_ids=[tags[r["label"]]]) for r in train_rows[i:i + 64]]
            res = t.create_images_from_files(pid, ImageFileCreateBatch(images=batch))
            bad = [im for im in res.images if im.status not in ("OK", "OKDuplicate")]
            ok += len(batch) - len(bad)
            for im in bad:
                print(f"  [fail] {im.source_url} {im.status}")
            print(f"  [upload] {min(i + 64, len(train_rows))}/{len(train_rows)}", flush=True)
        s["uploaded"] = True
        s["uploaded_count"] = ok
        save_state(s)
        print(f"[upload] {ok}장 완료")

    t0 = time.time()
    if args.budget > 0:
        it = t.train_project(pid, training_type="Advanced", reserved_budget_in_hours=args.budget)
    else:
        it = t.train_project(pid)
    print(f"[train] {it.name} ({'Advanced ' + str(args.budget) + 'h' if args.budget else 'Quick'})", flush=True)
    while it.status not in ("Completed", "Failed"):
        time.sleep(30)
        it = t.get_iteration(pid, it.id)
        print(f"  [{(time.time() - t0) / 60:5.1f}분] {it.status}", flush=True)
    if it.status != "Completed":
        raise SystemExit("학습 실패")
    minutes = (time.time() - t0) / 60

    publish_name = f"bloomnote-{it.name.replace(' ', '').lower()}"
    t.publish_iteration(pid, it.id, publish_name, os.environ["CV_PREDICTION_RESOURCE_ID"])
    perf = t.get_iteration_performance(pid, it.id)
    s.update(iteration_id=it.id, iteration=it.name, publish_name=publish_name, train_minutes=round(minutes, 1),
             cv_precision=perf.precision, cv_recall=perf.recall)
    save_state(s)
    print(f"[publish] {publish_name}  학습 {minutes:.1f}분  Custom Vision 자체 지표 P={perf.precision:.3f} R={perf.recall:.3f}")


def evaluate(args):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

    _, p = clients()
    s = load_state()
    data = Path(args.data)
    test = rows(data, "test")
    classes = sorted({r["label"] for r in test})
    out = STATE.parent
    probs = np.zeros((len(test), len(classes)))
    lat = []
    for i, r in enumerate(test):
        for attempt in range(5):
            try:
                t0 = time.time()
                res = p.classify_image(s["project_id"], s["publish_name"], (data / r["file"]).read_bytes())
                lat.append(time.time() - t0)
                break
            except Exception as e:  # S0 초당 10건 제한 · 일시 오류
                time.sleep(2 * (attempt + 1))
                if attempt == 4:
                    raise
        for pr in res.predictions:
            probs[i, classes.index(pr.tag_name)] = pr.probability
        if (i + 1) % 50 == 0:
            print(f"  [predict] {i + 1}/{len(test)}", flush=True)

    ys = np.array([classes.index(r["label"]) for r in test])
    preds, conf = probs.argmax(1), probs.max(1)
    idx = list(range(len(classes)))
    acc = accuracy_score(ys, preds)
    f1 = f1_score(ys, preds, average="macro", labels=idx, zero_division=0)
    report = classification_report(ys, preds, labels=idx, target_names=classes, output_dict=True, zero_division=0)
    cm = confusion_matrix(ys, preds, labels=idx)

    fig, ax = plt.subplots(figsize=(1.2 * len(classes) + 2, 1.2 * len(classes) + 1))
    ax.imshow(cm, cmap="Blues")
    ax.set_xticks(idx, classes, rotation=45, ha="right")
    ax.set_yticks(idx, classes)
    ax.set_xlabel("predicted")
    ax.set_ylabel("true")
    for i in idx:
        for j in idx:
            ax.text(j, i, cm[i, j], ha="center", va="center", color="white" if cm[i, j] > cm.max() / 2 else "black")
    ax.set_title(f"Custom Vision test acc {acc:.3f} / macro F1 {f1:.3f}")
    fig.tight_layout()
    fig.savefig(out / "test_confusion_matrix.png", dpi=150)
    plt.close(fig)

    lines = ["threshold,auto_approve_ratio,accuracy_when_auto_approved"]
    for th in [0.5, 0.6, 0.7, 0.8, 0.9, 0.95]:
        m = conf >= th
        lines.append(f"{th},{m.mean():.3f},{(preds[m] == ys[m]).mean() if m.any() else float('nan'):.3f}")
    (out / "test_threshold_table.csv").write_text("\n".join(lines), encoding="utf-8")

    metrics = {"accuracy": acc, "macro_f1": f1, "n": int(len(ys)), "per_class": report,
               "train_minutes": s.get("train_minutes"), "iteration": s.get("iteration"), "domain": s.get("domain"),
               "median_latency_ms": round(float(np.median(lat)) * 1000)}
    (out / "test_metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    np.save(out / "test_probs.npy", probs)
    print(f"[test] acc {acc:.4f} | macro F1 {f1:.4f} | n={len(ys)} | 응답 중앙값 {metrics['median_latency_ms']}ms")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["train", "eval"])
    ap.add_argument("--data", default=str(ROOT / "data" / "flowers_split"))
    ap.add_argument("--project", default="bloomnote-flowers-10")
    ap.add_argument("--domain", default="General [A2]")
    ap.add_argument("--budget", type=int, default=0, help="0이면 빠른 학습(Quick), 1 이상이면 Advanced 학습 시간(시간)")
    args = ap.parse_args()
    train(args) if args.cmd == "train" else evaluate(args)


if __name__ == "__main__":
    main()
