"""테이블 생성 + 초기 데이터. 여러 번 실행해도 안전하다.  python -m app.init_db"""
from . import models  # noqa: F401  테이블 등록
from .db import Base, SessionLocal, engine
from .seed import seed_flowers


def init() -> None:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_flowers(db)


if __name__ == "__main__":
    init()
    print("DB 준비 완료:", engine.url.render_as_string(hide_password=True))
