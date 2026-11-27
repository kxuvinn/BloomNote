from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..errors import ApiError, not_found
from ..models import Shop, User
from ..schemas import ShopIn, ShopOut, shop_out

router = APIRouter(prefix="/shops", tags=["사장님 등록"])


def _mine(db: Session, user: User) -> Shop | None:
    return db.scalar(select(Shop).where(Shop.user_id == user.user_id))


@router.post("", status_code=201, response_model=ShopOut)
def register_shop(body: ShopIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if _mine(db, user):
        raise ApiError(409, "ALREADY_REGISTERED", "이미 매장이 등록되어 있습니다.")
    shop = Shop(user_id=user.user_id, **body.model_dump())
    user.is_seller = True
    db.add(shop)
    db.commit()
    return shop_out(shop)


@router.get("/me", response_model=ShopOut)
def my_shop(user: User = Depends(current_user), db: Session = Depends(get_db)):
    shop = _mine(db, user)
    if not shop:
        raise not_found("등록된 매장이 없습니다.")
    return shop_out(shop)
