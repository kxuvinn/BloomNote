"""1번(이미지 분류) 담당 김예나가 전달한 predict.py (다중 라벨 지원 버전). 모델이 바뀌면 model/model.pt만 교체한다.

단일 분류(softmax) model.pt와 다중 라벨(sigmoid + 꽃별 기준값) model.pt를 둘 다 읽는다.
predict()는 {"mode", "top", "flowers", "needs_review"}를 돌려준다. flowers = 사진에 있다고 판단한 꽃 전부.
"""
from __future__ import annotations

import io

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
