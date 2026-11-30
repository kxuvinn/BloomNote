from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from . import config

_sqlite = config.DATABASE_URL.startswith("sqlite")

engine = create_engine(
    config.DATABASE_URL,
    connect_args={"check_same_thread": False} if _sqlite else {},
    # 서버 중지/재시작 뒤에 남은 끊긴 연결을 미리 걸러낸다
    pool_pre_ping=True,
)

if _sqlite:
    # PostgreSQL처럼 외래키를 검사해야 로컬 테스트에서 같은 오류를 잡을 수 있다
    @event.listens_for(engine, "connect")
    def _enable_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")


SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as session:
        yield session
