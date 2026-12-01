"""
백엔드(FastAPI)에서 쓰는 예측 모듈. GPU 없이 CPU로 동작한다.
단일 분류 model.pt(softmax)와 다중 라벨 model.pt(sigmoid + 꽃별 기준값)를 둘 다 읽는다.

    from predict import FlowerClassifier
    clf = FlowerClassifier("model.pt")
    clf.predict(image_bytes, top_k=3)
    # {"mode": "multilabel",
    #  "top": [{"label": "rose", "name_ko": "장미", "prob": 0.93, "threshold": 0.45}, ...],   <- 확률 높은 순
    #  "flowers": [{"label": "rose", ...}, {"label": "tulip", ...}],   <- 사진에 있다고 판단한 꽃 전부
    #  "needs_review": False}   <- 있다고 판단한 꽃이 없으면 True (직접 선택 화면으로)

- 다중 라벨: prob는 꽃마다 따로 계산한 "이 꽃이 있을 확률"이라 합이 1이 아니다. 꽃별 기준값은 model.pt 안에 있다.
- 단일 분류(예전 model.pt): prob는 합이 1인 확률이고, 1등이 threshold(기본 0.6) 이상일 때만 flowers에 넣는다.

명령줄 점검:  python src/predict.py outputs/model.pt some_photo.jpg
"""
from __future__ import annotations

import io
import sys

import torch
import torch.nn as nn
from PIL import Image, ImageOps
from torchvision import models, transforms


class FlowerClassifier:
    def __init__(self, model_path: str, device: str = "cpu"):
        ckpt = torch.load(model_path, map_location=device, weights_only=True)
        self.classes, self.classes_ko = ckpt["classes"], ckpt["classes_ko"]
        self.mode = ckpt.get("mode", "single")
        self.thresholds = ckpt.get("thresholds")  # 다중 라벨만: 꽃 순서대로
        m = models.resnet50(weights=None)
        m.fc = nn.Sequential(nn.Dropout(ckpt.get("dropout", 0.3)), nn.Linear(m.fc.in_features, len(self.classes)))
        m.load_state_dict(ckpt["state_dict"])
        self.model = m.eval().to(device)
        self.device = device
        img = ckpt["img"]
        self.tf = transforms.Compose([
            transforms.Resize(int(img * 256 / 224)),
            transforms.CenterCrop(img),
            transforms.ToTensor(),
            transforms.Normalize(ckpt["mean"], ckpt["std"]),
        ])

    @torch.no_grad()
    def predict(self, image: bytes | Image.Image, top_k: int = 3, threshold: float = 0.6) -> dict:
        """threshold는 단일 분류 model.pt에서만 쓴다. 다중 라벨은 model.pt 안의 꽃별 기준값을 쓴다."""
        if isinstance(image, (bytes, bytearray)):
            image = Image.open(io.BytesIO(image))
        image = ImageOps.exif_transpose(image)  # 휴대폰 사진의 회전 정보(EXIF)를 반영
        x = self.tf(image.convert("RGB")).unsqueeze(0).to(self.device)
        logits = self.model(x)[0]
        multilabel = self.mode == "multilabel"
        probs = torch.sigmoid(logits) if multilabel else torch.softmax(logits, dim=0)
        th = self.thresholds if multilabel else [threshold] * len(self.classes)

        def item(i: int) -> dict:
            d = {"label": self.classes[i], "name_ko": self.classes_ko[i], "prob": round(float(probs[i]), 4)}
            if multilabel:
                d["threshold"] = th[i]
            return d

        order = probs.argsort(descending=True).tolist()
        top = [item(i) for i in order[:min(top_k, len(self.classes))]]
        if multilabel:
            flowers = [item(i) for i in order if probs[i] >= th[i]]
        else:
            flowers = [item(order[0])] if probs[order[0]] >= threshold else []
        return {"mode": self.mode, "top": top, "flowers": flowers, "needs_review": not flowers}


if __name__ == "__main__":
    clf = FlowerClassifier(sys.argv[1])
    with open(sys.argv[2], "rb") as f:
        print(clf.predict(f.read()))
