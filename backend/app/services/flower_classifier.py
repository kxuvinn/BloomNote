"""1번(이미지 분류) 담당 김예나가 전달한 predict.py. 모델이 바뀌면 model/model.pt만 교체한다."""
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
        if isinstance(image, (bytes, bytearray)):
            image = Image.open(io.BytesIO(image))
        image = ImageOps.exif_transpose(image)  # 휴대폰 사진의 회전 정보(EXIF)를 반영
        x = self.tf(image.convert("RGB")).unsqueeze(0).to(self.device)
        probs = torch.softmax(self.model(x), dim=1)[0]
        p, idx = probs.topk(min(top_k, len(self.classes)))
        top = [{"label": self.classes[i], "name_ko": self.classes_ko[i], "prob": round(float(v), 4)}
               for v, i in zip(p.tolist(), idx.tolist())]
        return {"top": top, "needs_review": top[0]["prob"] < threshold}
