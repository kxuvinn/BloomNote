from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..db import get_db
from ..deps import current_user
from ..errors import ApiError, bad_request
from ..models import ChatHistory, Flower, User
from ..schemas import (ChatIn, ChatOut, ErrorOut, Page, PredictIn, PredictOut, RecommendationOut,
                       RecommendIn, flower_out, listing)
from ..services import ai
from .records import owned_record

router = APIRouter(tags=["AI 연동"])


@router.post("/chat", response_model=ChatOut,
             responses={504: {"model": ErrorOut, "description": "AI_TIMEOUT: AI 응답 시간 초과"}})
def chat(body: ChatIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    flower_ids = body.flower_ids
    received_date = bouquet_title = None
    if body.record_id:
        record = owned_record(db, body.record_id, user)
        flower_ids = flower_ids or [f.flower_id for f in record.bouquet.flowers]
        received_date, bouquet_title = record.received_date, record.title
    result = ai.chat(body.message, flower_ids, received_date=received_date, bouquet_title=bouquet_title)
    db.add(ChatHistory(user_id=user.user_id, record_id=body.record_id, question=body.message,
                       answer=result["answer"], sources=result["sources"]))
    db.commit()
    return result


@router.post("/vision/predict", response_model=PredictOut)
def predict(body: PredictIn, user: User = Depends(current_user)):
    return ai.predict(body.image_url)


@router.post("/vision/predict/upload", response_model=PredictOut)
def predict_upload(image: UploadFile = File(...), user: User = Depends(current_user),
                   db: Session = Depends(get_db)):
    # 휴대폰 안의 파일 경로는 서버가 열 수 없어서 사진 파일을 직접 받는다. 사진은 저장하지 않는다.
    data = image.file.read(config.MAX_IMAGE_BYTES + 1)
    if len(data) > config.MAX_IMAGE_BYTES:
        raise ApiError(413, "FILE_TOO_LARGE", "사진은 10MB 이하만 업로드할 수 있습니다.")
    if not data:
        raise bad_request("빈 파일입니다.")
    return ai.predict_upload(data, set(db.scalars(select(Flower.flower_id))))


# 상황 키워드 → 꽃말에 맞는 꽃. LLM을 쓰지 않아 비용이 없다.
_RECOMMEND = {
    "생일": ["rose", "sunflower"],
    "졸업": ["sunflower", "tulip"],
    "기념일": ["rose", "tulip"],
    "위로": ["daisy", "tulip"],
    "감사": ["dandelion", "rose"],
}


@router.post("/recommendations", response_model=Page[RecommendationOut])
def recommend(body: RecommendIn, db: Session = Depends(get_db)):
    wanted = _RECOMMEND.get(body.occasion, ["rose", "daisy"])
    found = {f.flower_id: f for f in db.scalars(select(Flower).where(Flower.flower_id.in_(wanted)))}
    return listing([
        {**flower_out(found[i]), "reason": f"{found[i].meaning}의 의미를 담은 꽃이에요."}
        for i in wanted if i in found
    ])
