"""
백엔드(FastAPI)에서 쓰는 예측 모듈. GPU 없이 CPU로 동작한다.

    from predict import FlowerClassifier
    clf = FlowerClassifier("model.pt")
    clf.predict(image_bytes, top_k=3, threshold=0.7)
    # {"top": [{"label": "rose", "name_ko": "장미", "prob": 0.93}, ...],
    #  "needs_review": False}   <- 확률이 threshold 미만이면 True (승인/편집 화면으로)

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
        ckpt = torch.load(model_path, map_location=device)
        self.classes, self.classes_ko = ckpt["classes"], ckpt["classes_ko"]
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
    def predict(self, image: bytes | Image.Image, top_k: int = 3, threshold: float = 0.7) -> dict:
        if isinstance(image, (bytes, bytearray)):
            image = Image.open(io.BytesIO(image))
        image = ImageOps.exif_transpose(image)  # 휴대폰 사진의 회전 정보(EXIF)를 반영
        x = self.tf(image.convert("RGB")).unsqueeze(0).to(self.device)
        probs = torch.softmax(self.model(x), dim=1)[0]
        p, idx = probs.topk(min(top_k, len(self.classes)))
        top = [{"label": self.classes[i], "name_ko": self.classes_ko[i], "prob": round(float(v), 4)}
               for v, i in zip(p.tolist(), idx.tolist())]
        return {"top": top, "needs_review": top[0]["prob"] < threshold}


if __name__ == "__main__":
    clf = FlowerClassifier(sys.argv[1])
    with open(sys.argv[2], "rb") as f:
        print(clf.predict(f.read()))
