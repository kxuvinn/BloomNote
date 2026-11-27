from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import ChatHistory, Flower, User
from ..schemas import (ChatIn, ChatOut, Page, PredictIn, PredictOut, RecommendationOut,
                       RecommendIn, flower_out, listing)
from ..services import ai
from .records import owned_record

router = APIRouter(tags=["AI 연동"])


@router.post("/chat", response_model=ChatOut)
def chat(body: ChatIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    flower_ids = body.flower_ids
    if body.record_id:
        record = owned_record(db, body.record_id, user)
        flower_ids = flower_ids or [f.flower_id for f in record.bouquet.flowers]
    result = ai.chat(body.message, flower_ids)
    db.add(ChatHistory(user_id=user.user_id, record_id=body.record_id, question=body.message,
                       answer=result["answer"], sources=result["sources"]))
    db.commit()
    return result


@router.post("/vision/predict", response_model=PredictOut)
def predict(body: PredictIn, user: User = Depends(current_user)):
    return ai.predict(body.image_url)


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
