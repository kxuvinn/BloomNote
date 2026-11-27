"""로그인이 없으므로 X-User-Id 헤더(앱이 최초 실행 때 만든 UUID)로 사용자를 구분한다."""
import uuid

from fastapi import Depends, Header
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import get_db
from .errors import bad_request, forbidden
from .models import User


def current_user(
    x_user_id: str | None = Header(None), db: Session = Depends(get_db)
) -> User:
    try:
        user_id = str(uuid.UUID(x_user_id or ""))
    except ValueError:
        raise bad_request("X-User-Id 헤더에 UUID가 필요합니다.")
    user = db.get(User, user_id)
    if user is None:
        user = User(user_id=user_id)
        db.add(user)
        try:
            db.commit()
        except IntegrityError:  # 앱 첫 화면의 동시 요청이 먼저 만든 경우
            db.rollback()
            user = db.get(User, user_id)
    return user


def current_seller(user: User = Depends(current_user)) -> User:
    if not user.is_seller:
        raise forbidden("사장님 등록이 필요합니다.")
    return user
