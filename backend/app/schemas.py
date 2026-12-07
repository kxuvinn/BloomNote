from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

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


class DirectRecordIn(BaseModel):
    """QR 없이 기록: 꽃다발 대신 꽃 종류를 직접 고른다 (AI 인식 결과 또는 직접 선택)."""
    flower_ids: list[str] = Field(min_length=1, max_length=20)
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


# ---------------------------------------------------------------------------
# 응답 계약 (response_model)
# 프론트 타입(frontend/src/api/schema.d.ts)은 여기서 만들어진 OpenAPI로 자동 생성된다.
# 응답 필드를 바꾸면 반드시 `python -m scripts.export_openapi`를 다시 실행해 커밋한다.
# ---------------------------------------------------------------------------
from typing import Generic, TypeVar  # noqa: E402

from pydantic import ConfigDict  # noqa: E402

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    """모든 목록 응답: { items, total }"""
    items: list[T]
    total: int


class ErrorOut(BaseModel):
    """모든 에러 응답: { error_code, message }"""
    error_code: str
    message: str


class HealthOut(BaseModel):
    status: str
    use_mock: bool


class ShopOut(BaseModel):
    shop_id: str
    name: str
    business_number: str
    address: str
    phone: str
    is_seller: bool


class FlowerOut(BaseModel):
    flower_id: str
    name: str
    name_en: str
    meaning: str
    meaning_by_color: dict[str, str]
    features: str
    care_info: str
    source: str


class BouquetOut(BaseModel):
    bouquet_id: str
    photo_url: str | None
    status: Literal["draft", "approved"]
    created_at: str
    flowers: list[FlowerOut]
    message: str | None
    care_guide: str | None
    access_token: str | None


class CardOut(BaseModel):
    """QR로 누구나 열람하는 정보. 판매자 정보·승인 상태는 담지 않는다."""
    bouquet_id: str
    photo_url: str | None
    created_at: str
    flowers: list[FlowerOut]
    message: str | None
    care_guide: str | None
    access_token: str | None


class QrOut(BaseModel):
    access_token: str
    url: str
    image_url: str


class RecordImageOut(BaseModel):
    image_id: str
    image_url: str


class StatusOut(BaseModel):
    status_id: str
    condition: Literal["good", "wilting", "withered"]
    memo: str | None
    recorded_at: str


class RecordOut(BaseModel):
    record_id: str
    bouquet_id: str
    title: str
    giver_name: str | None
    received_date: str | None
    reason: str | None
    memo: str | None
    created_at: str
    flowers: list[FlowerOut]
    images: list[RecordImageOut]
    statuses: list[StatusOut]


class ScheduleOut(BaseModel):
    schedule_id: str
    care_date: str
    care_item: str


class ChatSourceOut(BaseModel):
    """새 RAG 출처. publisher가 없는 기존 객체는 빈 기관명으로 호환한다."""
    model_config = ConfigDict(strict=True)
    title: str = Field(min_length=1)
    publisher: str = ""
    url: str = Field(min_length=1)


class CareOut(BaseModel):
    care: str
    sources: list[str | ChatSourceOut]  # 기존 문자열·mock·저장 JSON 호환


class ChatOut(BaseModel):
    answer: str
    resolved_flower_ids: list[str]
    sources: list[str | ChatSourceOut]  # 기존 문자열 또는 {title, publisher, url}; 문장별 검증을 뜻하지 않음
    needs_clarification: bool


class CandidateOut(BaseModel):
    model_config = ConfigDict(extra="allow")
    flower_id: str
    confidence: float


class PredictOut(BaseModel):
    predicted_flower_id: str | None  # 가장 확실한 꽃 1송이 (기존 앱 호환)
    predicted_flower_ids: list[str]  # 사진에 있다고 판단한 꽃 전부 (확률 높은 순, 없으면 [])
    confidence: float
    candidates: list[CandidateOut]


class RecommendationOut(FlowerOut):
    reason: str
