"""수령자 개인 기록.

- POST /records: QR로 받은 꽃다발을 기록 (꽃집이 등록한 꽃다발에 연결)
- POST /records/direct: QR 없이 꽃 종류를 골라 기록 (받은 사람만 보는 개인 꽃다발을 만들어 연결)
"""
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, Response, UploadFile
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..errors import forbidden, not_found
from ..models import (PERSONAL_BOUQUET, Bouquet, CareSchedule, FlowerRecord, FlowerStatus,
                      RecordImage, User)
from ..schemas import (CareOut, DirectRecordIn, ErrorOut, Page, RecordImageOut, RecordIn, RecordOut,
                       RecordPatch, ScheduleOut, StatusIn, StatusOut, listing, record_out)
from ..services import ai
from ..services.storage import save_image
from .bouquets import card_bouquet, find_flowers

router = APIRouter(prefix="/records", tags=["개인 꽃다발 기록"])


def owned_record(db: Session, record_id: str, user: User) -> FlowerRecord:
    record = db.get(FlowerRecord, record_id)
    if not record:
        raise not_found("기록을 찾을 수 없습니다.")
    if record.user_id != user.user_id:
        raise forbidden()
    return record


def _default_schedule(start: date) -> list[CareSchedule]:
    plan = [(1, "물 갈아주기"), (2, "줄기 끝 자르기"), (3, "물 갈아주기"),
            (5, "시든 잎 정리"), (7, "상태 확인")]
    return [CareSchedule(care_date=start + timedelta(days=d), care_item=item) for d, item in plan]


@router.post("", status_code=201, response_model=RecordOut)
def create_record(body: RecordIn, user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    bouquet = card_bouquet(db, body.access_token)
    record = FlowerRecord(
        user_id=user.user_id,
        bouquet=bouquet,
        schedules=_default_schedule(body.received_date or date.today()),
        **body.model_dump(exclude={"access_token"}),
    )
    db.add(record)
    db.commit()
    return record_out(record)


@router.post("/direct", status_code=201, response_model=RecordOut)
def create_direct_record(body: DirectRecordIn, user: User = Depends(current_user),
                         db: Session = Depends(get_db)):
    # 꽃집 목록·QR과 섞이지 않는 개인 꽃다발. 사진은 POST /records/{id}/images로 따로 올린다
    bouquet = Bouquet(seller_id=user.user_id, status=PERSONAL_BOUQUET,
                      flowers=find_flowers(db, body.flower_ids))
    record = FlowerRecord(
        user_id=user.user_id,
        bouquet=bouquet,
        schedules=_default_schedule(body.received_date or date.today()),
        **body.model_dump(exclude={"flower_ids"}),
    )
    db.add(record)
    db.commit()
    return record_out(record)


@router.get("", response_model=Page[RecordOut])
def list_records(q: str | None = None, sort: Literal["latest", "oldest"] = "latest",
                 user: User = Depends(current_user), db: Session = Depends(get_db)):
    query = select(FlowerRecord).where(FlowerRecord.user_id == user.user_id)
    if q:
        query = query.where(or_(*(
            column.icontains(q, autoescape=True)  # PostgreSQL LIKE는 대소문자를 구분
            for column in (FlowerRecord.title, FlowerRecord.giver_name,
                           FlowerRecord.reason, FlowerRecord.memo)
        )))
    order = FlowerRecord.created_at
    query = query.order_by(order.desc() if sort == "latest" else order.asc())
    return listing([record_out(r) for r in db.scalars(query)])


@router.get("/{record_id}", response_model=RecordOut)
def get_record(record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return record_out(owned_record(db, record_id, user))


@router.patch("/{record_id}", response_model=RecordOut)
def update_record(record_id: str, body: RecordPatch, user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    record = owned_record(db, record_id, user)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(record, field, value)
    db.commit()
    return record_out(record)


@router.delete("/{record_id}", status_code=204)
def delete_record(record_id: str, user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    record = owned_record(db, record_id, user)
    bouquet = record.bouquet
    db.delete(record)
    if bouquet.status == PERSONAL_BOUQUET:
        db.delete(bouquet)  # 이 기록 전용이라 같이 지운다 (꽃집 꽃다발은 남긴다)
    db.commit()
    return Response(status_code=204)


@router.post("/{record_id}/images", status_code=201, response_model=RecordImageOut)
def add_image(record_id: str, image: UploadFile = File(...), user: User = Depends(current_user),
              db: Session = Depends(get_db)):
    record = owned_record(db, record_id, user)
    row = RecordImage(image_url=save_image(image))
    record.images.append(row)
    db.commit()
    return {"image_id": row.image_id, "image_url": row.image_url}


@router.get("/{record_id}/care", response_model=CareOut,
            responses={504: {"model": ErrorOut, "description": "AI_TIMEOUT: AI 응답 시간 초과"}})
def care(record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    record = owned_record(db, record_id, user)
    flowers = record.bouquet.flowers
    names = ", ".join(f.name for f in flowers)
    last = record.statuses[-1].condition if record.statuses else "good"
    state = {"good": "싱싱한", "wilting": "시들기 시작한", "withered": "많이 시든"}[last]
    result = ai.chat(f"{state} {names} 관리법을 알려줘", [f.flower_id for f in flowers],
                     received_date=record.received_date, bouquet_title=record.title)
    return {"care": result["answer"], "sources": result["sources"]}


@router.get("/{record_id}/schedule", response_model=Page[ScheduleOut])
def schedule(record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    record = owned_record(db, record_id, user)
    return listing([
        {"schedule_id": s.schedule_id, "care_date": s.care_date.isoformat(), "care_item": s.care_item}
        for s in record.schedules
    ])


@router.post("/{record_id}/status", status_code=201, response_model=StatusOut)
def add_status(record_id: str, body: StatusIn, user: User = Depends(current_user),
               db: Session = Depends(get_db)):
    record = owned_record(db, record_id, user)
    row = FlowerStatus(**body.model_dump())
    record.statuses.append(row)
    db.commit()
    return {"status_id": row.status_id, "condition": row.condition, "memo": row.memo,
            "recorded_at": row.recorded_at.isoformat() + "Z"}
