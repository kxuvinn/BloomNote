"""판매자: 등록 → 승인 → QR 발급. 수령자: 카드 조회."""
import io
import secrets

import qrcode
from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..deps import current_seller
from ..errors import ApiError, bad_request, forbidden, not_found
from ..models import PERSONAL_BOUQUET, Bouquet, Flower, GiftMessage, QRCode, User
from ..schemas import (BouquetOut, BouquetPatch, CardOut, MessageIn, Page, QrOut,
                       bouquet_out, card_out, listing)
from ..services.storage import save_image

router = APIRouter(tags=["꽃다발 · QR · 카드"])


def find_flowers(db: Session, flower_ids: list[str]) -> list[Flower]:
    # 프론트가 "rose,tulip" 한 덩어리로 보내도 받아준다
    ids = list(dict.fromkeys(p.strip() for v in flower_ids for p in v.split(",") if p.strip()))
    if not ids:
        raise bad_request("flower_ids가 필요합니다.")
    found = {f.flower_id: f for f in db.scalars(select(Flower).where(Flower.flower_id.in_(ids)))}
    missing = [i for i in ids if i not in found]
    if missing:
        raise bad_request(f"등록되지 않은 꽃입니다: {', '.join(missing)}")
    return [found[i] for i in ids]


def _care_guide(flowers: list[Flower]) -> str:
    # 승인 시점에 한 번만 만들어 저장한다 (합의 #8). 지금은 꽃 정보 DB 기반이라 토큰 비용 없음.
    return "\n".join(f"{f.name}: {f.care_info}" for f in flowers)


def _owned(db: Session, bouquet_id: str, seller: User) -> Bouquet:
    bouquet = db.get(Bouquet, bouquet_id)
    # 개인 기록용 꽃다발은 꽃집 기능(수정·승인·QR)의 대상이 아니다
    if not bouquet or bouquet.status == PERSONAL_BOUQUET:
        raise not_found("꽃다발을 찾을 수 없습니다.")
    if bouquet.seller_id != seller.user_id:
        raise forbidden()
    return bouquet


@router.post("/bouquets", status_code=201, response_model=BouquetOut)
def create_bouquet(
    photo: UploadFile = File(...),
    flower_ids: list[str] = Form(default=[]),
    seller: User = Depends(current_seller),
    db: Session = Depends(get_db),
):
    # 사진 인식 전에 등록할 수 있도록 flower_ids는 비워둘 수 있다 (승인 때 필수)
    flowers = find_flowers(db, flower_ids) if flower_ids else []
    bouquet = Bouquet(seller_id=seller.user_id, photo_url=save_image(photo), flowers=flowers)
    db.add(bouquet)
    db.commit()
    return bouquet_out(bouquet)


@router.get("/bouquets", response_model=Page[BouquetOut])
def my_bouquets(seller: User = Depends(current_seller), db: Session = Depends(get_db)):
    query = (select(Bouquet)
             .where(Bouquet.seller_id == seller.user_id, Bouquet.status != PERSONAL_BOUQUET)
             .order_by(Bouquet.created_at.desc()))
    return listing([bouquet_out(b) for b in db.scalars(query)])


@router.get("/bouquets/{bouquet_id}", response_model=BouquetOut)
def get_bouquet(bouquet_id: str, seller: User = Depends(current_seller),
                db: Session = Depends(get_db)):
    return bouquet_out(_owned(db, bouquet_id, seller))


@router.patch("/bouquets/{bouquet_id}", response_model=BouquetOut)
def update_bouquet(bouquet_id: str, body: BouquetPatch, seller: User = Depends(current_seller),
                   db: Session = Depends(get_db)):
    # 승인 후에도 수정 가능, QR은 유지 (합의 #5)
    bouquet = _owned(db, bouquet_id, seller)
    if body.flower_ids is not None:
        bouquet.flowers = find_flowers(db, body.flower_ids)
        if bouquet.status == "approved":
            bouquet.care_guide = _care_guide(bouquet.flowers)
    db.commit()
    return bouquet_out(bouquet)


@router.post("/bouquets/{bouquet_id}/approve", response_model=BouquetOut)
def approve(bouquet_id: str, seller: User = Depends(current_seller),
            db: Session = Depends(get_db)):
    bouquet = _owned(db, bouquet_id, seller)
    if not bouquet.flowers:
        raise ApiError(409, "NO_FLOWERS", "꽃을 한 종류 이상 선택한 뒤 승인해주세요.")
    if bouquet.status != "approved":
        bouquet.status = "approved"
        bouquet.care_guide = _care_guide(bouquet.flowers)
        db.commit()
    return bouquet_out(bouquet)


@router.post("/bouquets/{bouquet_id}/message", response_model=BouquetOut)
def set_message(bouquet_id: str, body: MessageIn, seller: User = Depends(current_seller),
                db: Session = Depends(get_db)):
    bouquet = _owned(db, bouquet_id, seller)
    if bouquet.gift_message:
        bouquet.gift_message.content = body.content
    else:
        bouquet.gift_message = GiftMessage(content=body.content)
    db.commit()
    return bouquet_out(bouquet)


@router.post("/bouquets/{bouquet_id}/qr", response_model=QrOut)
def issue_qr(bouquet_id: str, seller: User = Depends(current_seller),
             db: Session = Depends(get_db)):
    bouquet = _owned(db, bouquet_id, seller)
    if bouquet.status != "approved":
        raise ApiError(409, "NOT_APPROVED", "승인한 꽃다발만 QR을 발급할 수 있습니다.")
    if not bouquet.qr:  # 이미 발급했으면 기존 QR 그대로
        bouquet.qr = QRCode(access_token=secrets.token_urlsafe(24))
        db.commit()
    token = bouquet.qr.access_token
    return {
        "access_token": token,
        "url": f"{config.QR_BASE_URL}/{token}",
        "image_url": f"/cards/{token}/qr.png",
    }


def card_bouquet(db: Session, access_token: str) -> Bouquet:
    qr = db.scalar(select(QRCode).where(QRCode.access_token == access_token))
    if not qr:
        raise not_found("카드를 찾을 수 없습니다.")
    return db.get(Bouquet, qr.bouquet_id)


@router.get("/cards/{access_token}", response_model=CardOut)
def get_card(access_token: str, db: Session = Depends(get_db)):
    return card_out(card_bouquet(db, access_token))


@router.get("/cards/{access_token}/qr.png", response_class=Response)
def qr_image(access_token: str, db: Session = Depends(get_db)):
    card_bouquet(db, access_token)
    buffer = io.BytesIO()
    qrcode.make(f"{config.QR_BASE_URL}/{access_token}").save(buffer, format="PNG")
    return Response(buffer.getvalue(), media_type="image/png")
