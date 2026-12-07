"""기능명세서 7번의 11개 테이블 + Shops.

테이블 이름에 대문자가 있어 psql에서 직접 조회할 때는 "Users"처럼 따옴표가 필요하다.
삭제 전파는 DB가 아니라 ORM에서 처리한다.
"""
import uuid
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Column, ForeignKey, String, Table, Unicode, UnicodeText
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def new_id() -> str:
    return str(uuid.uuid4())


def now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def pk():
    return mapped_column(String(36), primary_key=True, default=new_id)


def fk(target: str, **kw):
    return mapped_column(ForeignKey(target), **kw)


class User(Base):
    __tablename__ = "Users"
    user_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    nickname: Mapped[str | None] = mapped_column(Unicode(50))
    is_seller: Mapped[bool] = mapped_column(default=False)


class Shop(Base):
    __tablename__ = "Shops"
    shop_id: Mapped[str] = pk()
    user_id: Mapped[str] = fk("Users.user_id", unique=True)
    name: Mapped[str] = mapped_column(Unicode(100))
    business_number: Mapped[str] = mapped_column(String(10))
    address: Mapped[str] = mapped_column(Unicode(300))
    phone: Mapped[str] = mapped_column(String(20))


class Flower(Base):
    __tablename__ = "Flowers"
    # 2번 팀원의 flower_catalog.json 키와 동일하게 맞춘다
    flower_id: Mapped[str] = mapped_column(String(50), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(50))
    name_en: Mapped[str] = mapped_column(Unicode(50))
    meaning: Mapped[str] = mapped_column(Unicode(200))
    meaning_by_color: Mapped[dict] = mapped_column(JSON, default=dict)
    features: Mapped[str] = mapped_column(UnicodeText, default="")
    care_info: Mapped[str] = mapped_column(UnicodeText, default="")
    source: Mapped[str] = mapped_column(Unicode(300), default="")


bouquet_flowers = Table(
    "BouquetFlowers",
    Base.metadata,
    Column("bouquet_id", ForeignKey("Bouquets.bouquet_id"), primary_key=True),
    Column("flower_id", ForeignKey("Flowers.flower_id"), primary_key=True),
)


PERSONAL_BOUQUET = "personal"


class Bouquet(Base):
    __tablename__ = "Bouquets"
    bouquet_id: Mapped[str] = pk()
    seller_id: Mapped[str] = fk("Users.user_id", index=True)
    photo_url: Mapped[str | None] = mapped_column(Unicode(500))
    created_at: Mapped[datetime] = mapped_column(default=now)
    # draft | approved: 꽃집이 등록한 꽃다발 (승인하면 QR 발급)
    # personal: QR 없이 받은 사람이 직접 기록한 꽃다발 (seller_id = 기록한 사람, 꽃집 목록·QR과 무관)
    status: Mapped[str] = mapped_column(String(10), default="draft")
    care_guide: Mapped[str | None] = mapped_column(UnicodeText)

    flowers: Mapped[list[Flower]] = relationship(secondary=bouquet_flowers)
    gift_message: Mapped["GiftMessage | None"] = relationship(cascade="all, delete-orphan")
    qr: Mapped["QRCode | None"] = relationship(cascade="all, delete-orphan")


class GiftMessage(Base):
    __tablename__ = "GiftMessages"
    message_id: Mapped[str] = pk()
    bouquet_id: Mapped[str] = fk("Bouquets.bouquet_id", unique=True)
    content: Mapped[str] = mapped_column(Unicode(200))


class QRCode(Base):
    __tablename__ = "QRCodes"
    qr_id: Mapped[str] = pk()
    bouquet_id: Mapped[str] = fk("Bouquets.bouquet_id", unique=True)
    access_token: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(default=now)


class FlowerRecord(Base):
    __tablename__ = "FlowerRecords"
    record_id: Mapped[str] = pk()
    user_id: Mapped[str] = fk("Users.user_id", index=True)
    bouquet_id: Mapped[str] = fk("Bouquets.bouquet_id")
    title: Mapped[str] = mapped_column(Unicode(100))
    giver_name: Mapped[str | None] = mapped_column(Unicode(50))
    received_date: Mapped[date | None]
    reason: Mapped[str | None] = mapped_column(Unicode(200))
    memo: Mapped[str | None] = mapped_column(UnicodeText)
    created_at: Mapped[datetime] = mapped_column(default=now)

    bouquet: Mapped[Bouquet] = relationship()
    images: Mapped[list["RecordImage"]] = relationship(cascade="all, delete-orphan")
    schedules: Mapped[list["CareSchedule"]] = relationship(
        cascade="all, delete-orphan", order_by="CareSchedule.care_date"
    )
    statuses: Mapped[list["FlowerStatus"]] = relationship(
        cascade="all, delete-orphan", order_by="FlowerStatus.recorded_at"
    )
    chats: Mapped[list["ChatHistory"]] = relationship(cascade="all, delete-orphan")


class RecordImage(Base):
    __tablename__ = "RecordImages"
    image_id: Mapped[str] = pk()
    record_id: Mapped[str] = fk("FlowerRecords.record_id", index=True)
    image_url: Mapped[str] = mapped_column(Unicode(500))


class CareSchedule(Base):
    __tablename__ = "CareSchedules"
    schedule_id: Mapped[str] = pk()
    record_id: Mapped[str] = fk("FlowerRecords.record_id", index=True)
    care_date: Mapped[date]
    care_item: Mapped[str] = mapped_column(Unicode(100))


class FlowerStatus(Base):
    __tablename__ = "FlowerStatus"
    status_id: Mapped[str] = pk()
    record_id: Mapped[str] = fk("FlowerRecords.record_id", index=True)
    recorded_at: Mapped[datetime] = mapped_column(default=now)
    condition: Mapped[str] = mapped_column(String(10))
    memo: Mapped[str | None] = mapped_column(UnicodeText)


class ChatHistory(Base):
    __tablename__ = "ChatHistory"
    chat_id: Mapped[str] = pk()
    user_id: Mapped[str] = fk("Users.user_id", index=True)
    record_id: Mapped[str | None] = fk("FlowerRecords.record_id")
    question: Mapped[str] = mapped_column(UnicodeText)
    answer: Mapped[str] = mapped_column(UnicodeText)
    sources: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(default=now)
