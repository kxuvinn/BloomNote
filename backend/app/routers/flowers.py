from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..errors import not_found
from ..models import Flower
from ..schemas import FlowerOut, Page, flower_out, listing

router = APIRouter(prefix="/flowers", tags=["꽃 정보"])


@router.get("", response_model=Page[FlowerOut])
def list_flowers(q: str | None = None, db: Session = Depends(get_db)):
    query = select(Flower).order_by(Flower.flower_id)
    if q:
        query = query.where(or_(
            Flower.name.contains(q, autoescape=True),
            Flower.name_en.icontains(q, autoescape=True),
            Flower.meaning.contains(q, autoescape=True),
        ))
    return listing([flower_out(f) for f in db.scalars(query)])


@router.get("/{flower_id}", response_model=FlowerOut)
def get_flower(flower_id: str, db: Session = Depends(get_db)):
    flower = db.get(Flower, flower_id)
    if not flower:
        raise not_found("꽃 정보를 찾을 수 없습니다.")
    return flower_out(flower)
