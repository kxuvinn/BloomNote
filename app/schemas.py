from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator

from .models import Bouquet, Flower, FlowerRecord, Shop


def _text(max_length: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)]


class ShopIn(BaseModel):
    name: _text(100)
    business_number: str
    address: _text(300)
    phone: _text(20)

    @field_validator("business_number")
    @classmethod
    def ten_digits(cls, v: str) -> str:
        digits = v.replace("-", "").strip()
        if not (digits.isdigit() and len(digits) == 10):
            raise ValueError("사업자등록번호는 숫자 10자리입니다.")
        return digits


class BouquetPatch(BaseModel):
    flower_ids: list[str] | None = Field(None, min_length=1)


class MessageIn(BaseModel):
    content: _text(200)


class RecordIn(BaseModel):
    access_token: str
    title: _text(100)
    giver_name: _text(50) | None = None
    received_date: date | None = None
    reason: _text(200) | None = None
    memo: str | None = None


class RecordPatch(BaseModel):
    title: _text(100) | None = None
    giver_name: _text(50) | None = None
    received_date: date | None = None
    reason: _text(200) | None = None
    memo: str | None = None

    @field_validator("title")
    @classmethod
    def title_not_null(cls, v):
        if v is None:
            raise ValueError("제목은 비울 수 없습니다.")
        return v


class StatusIn(BaseModel):
    condition: Literal["good", "wilting", "withered"]
    memo: str | None = None


class ChatIn(BaseModel):
    message: _text(1000)
    record_id: str | None = None
    flower_ids: list[str] = []


class PredictIn(BaseModel):
    image_url: _text(500)


class RecommendIn(BaseModel):
    # 선택지 목록은 프론트(피그마)와 확정 전이라 자유 문자열 (합의 #16)
    occasion: _text(50)
    relationship: _text(50) | None = None


def shop_out(s: Shop) -> dict:
    return {
        "shop_id": s.shop_id,
        "name": s.name,
        "business_number": s.business_number,
        "address": s.address,
        "phone": s.phone,
        "is_seller": True,
    }


def flower_out(f: Flower) -> dict:
    return {
        "flower_id": f.flower_id,
        "name": f.name,
        "name_en": f.name_en,
        "meaning": f.meaning,
        "meaning_by_color": f.meaning_by_color,
        "features": f.features,
        "care_info": f.care_info,
        "source": f.source,
    }


def bouquet_out(b: Bouquet) -> dict:
    return {
        "bouquet_id": b.bouquet_id,
        "photo_url": b.photo_url,
        "status": b.status,
        "created_at": b.created_at.isoformat() + "Z",
        "flowers": [flower_out(f) for f in b.flowers],
        "message": b.gift_message.content if b.gift_message else None,
        "care_guide": b.care_guide,
        "access_token": b.qr.access_token if b.qr else None,
    }


def card_out(b: Bouquet) -> dict:
    """수령자에게 공개하는 정보만 담는다 (판매자 ID 제외)."""
    data = bouquet_out(b)
    del data["status"]
    return data


def record_out(r: FlowerRecord) -> dict:
    return {
        "record_id": r.record_id,
        "bouquet_id": r.bouquet_id,
        "title": r.title,
        "giver_name": r.giver_name,
        "received_date": r.received_date.isoformat() if r.received_date else None,
        "reason": r.reason,
        "memo": r.memo,
        "created_at": r.created_at.isoformat() + "Z",
        "flowers": [flower_out(f) for f in r.bouquet.flowers],
        "images": [{"image_id": i.image_id, "image_url": i.image_url} for i in r.images],
        "statuses": [
            {"status_id": s.status_id, "condition": s.condition, "memo": s.memo,
             "recorded_at": s.recorded_at.isoformat() + "Z"}
            for s in r.statuses
        ],
    }


def listing(items: list) -> dict:
    return {"items": items, "total": len(items)}
