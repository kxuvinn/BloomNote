import os
import tempfile
import uuid

_tmp = tempfile.mkdtemp()
# .env에 Azure 값이 있어도 테스트는 항상 임시 SQLite + Mock으로 돈다
os.environ.update(
    DATABASE_URL=f"sqlite:///{_tmp}/test.db".replace("\\", "/"),
    UPLOAD_DIR=f"{_tmp}/uploads",
    USE_MOCK="true",
    AZURE_STORAGE_CONNECTION_STRING="",
    VISION_MODEL_PATH=f"{_tmp}/no-model.pt",
)

import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 32
SHOP = {"name": "블룸 꽃집", "business_number": "123-45-67890",
        "address": "서울시 종로구", "phone": "02-123-4567"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def user():
    return {"X-User-Id": str(uuid.uuid4())}


def photo(data=PNG):
    return {"photo": ("a.png", data, "image/png")}


def seller_bouquet(client):
    seller = user()
    assert client.post("/shops", json=SHOP, headers=seller).status_code == 201
    r = client.post("/bouquets", files=photo(), data={"flower_ids": ["rose", "tulip"]},
                    headers=seller)
    assert r.status_code == 201, r.text
    return seller, r.json()["bouquet_id"]


def test_health_and_flowers(client):
    assert client.get("/health").json() == {"status": "ok", "use_mock": True}
    assert client.get("/flowers").json()["total"] == 12
    assert client.get("/flowers", params={"q": "장미"}).json()["items"][0]["flower_id"] == "rose"
    assert client.get("/flowers", params={"q": "%"}).json()["total"] == 0
    assert client.get("/flowers/rose").json()["meaning_by_color"]["red"]
    assert client.get("/flowers/none").json()["error_code"] == "NOT_FOUND"


def test_seller_registration(client):
    me = user()
    r = client.post("/bouquets", files=photo(), headers=me)
    assert (r.status_code, r.json()["error_code"]) == (403, "FORBIDDEN")
    assert client.get("/shops/me", headers=me).status_code == 404
    assert client.post("/shops", json={**SHOP, "business_number": "1"}, headers=me).status_code == 400
    assert client.post("/shops", json=SHOP, headers=me).json()["is_seller"] is True
    assert client.post("/shops", json=SHOP, headers=me).status_code == 409
    assert client.get("/shops/me", headers=me).json()["name"] == "블룸 꽃집"
    assert client.get("/shops/me").json()["error_code"] == "INVALID_REQUEST"


def test_full_flow(client):
    seller, bid = seller_bouquet(client)
    assert client.post(f"/bouquets/{bid}/qr", headers=seller).json()["error_code"] == "NOT_APPROVED"
    assert client.post(f"/bouquets/{bid}/message", json={"content": "가" * 201},
                       headers=seller).status_code == 400
    assert client.post(f"/bouquets/{bid}/message", json={"content": "축하해"},
                       headers=seller).status_code == 200
    assert client.post(f"/bouquets/{bid}/approve", headers=seller).json()["status"] == "approved"

    qr = client.post(f"/bouquets/{bid}/qr", headers=seller).json()
    client.patch(f"/bouquets/{bid}", json={"flower_ids": ["daisy"]}, headers=seller)
    assert client.post(f"/bouquets/{bid}/qr", headers=seller).json() == qr
    card = client.get(f"/cards/{qr['access_token']}").json()
    assert card["message"] == "축하해" and "데이지" in card["care_guide"]
    assert client.get(qr["image_url"]).content.startswith(b"\x89PNG")

    me = user()
    r = client.post("/records", headers=me, json={
        "access_token": qr["access_token"], "title": "졸업 선물", "received_date": "2026-11-25"})
    assert r.status_code == 201, r.text
    rid = r.json()["record_id"]
    assert client.get("/records", params={"q": "졸업"}, headers=me).json()["total"] == 1
    assert client.patch(f"/records/{rid}", json={"memo": "좋았다"}, headers=me).json()["memo"] == "좋았다"
    assert client.patch(f"/records/{rid}", json={"title": None}, headers=me).status_code == 400
    assert client.get(f"/records/{rid}", headers=user()).status_code == 403
    assert client.post(f"/records/{rid}/images", headers=me,
                       files={"image": ("a.png", PNG, "image/png")}).status_code == 201
    assert client.get(f"/records/{rid}/care", headers=me).json()["care"]
    assert client.get(f"/records/{rid}/schedule", headers=me).json()["total"] == 5
    assert client.post(f"/records/{rid}/status", json={"condition": "wilting"},
                       headers=me).status_code == 201
    assert client.post(f"/records/{rid}/status", json={"condition": "bad"},
                       headers=me).status_code == 400
    assert client.post("/chat", json={"message": "물은?", "record_id": rid},
                       headers=me).json()["resolved_flower_ids"] == ["daisy"]
    # 하위 데이터(사진·일정·상태·챗봇 이력)가 있어도 삭제돼야 한다
    assert client.delete(f"/records/{rid}", headers=me).status_code == 204
    assert client.get(f"/records/{rid}", headers=me).status_code == 404


def test_direct_record_without_qr(client):
    # QR 없이 꽃 종류만 골라 기록 → 받은 사람만 보는 개인 꽃다발에 연결
    me = user()
    r = client.post("/records/direct", headers=me, json={
        "flower_ids": ["rose", "daisy", "rose"], "title": "생일 꽃다발", "received_date": "2026-12-01"})
    assert r.status_code == 201, r.text
    record = r.json()
    rid, bid = record["record_id"], record["bouquet_id"]
    assert sorted(f["flower_id"] for f in record["flowers"]) == ["daisy", "rose"]  # 중복은 한 번만
    assert client.get("/records", headers=me).json()["total"] == 1
    assert client.get(f"/records/{rid}", headers=user()).status_code == 403
    assert client.post(f"/records/{rid}/images", headers=me,
                       files={"image": ("a.png", PNG, "image/png")}).status_code == 201
    assert client.get(f"/records/{rid}", headers=me).json()["images"]
    assert client.get(f"/records/{rid}/schedule", headers=me).json()["total"] == 5
    assert sorted(client.post("/chat", json={"message": "물은?", "record_id": rid},
                              headers=me).json()["resolved_flower_ids"]) == ["daisy", "rose"]

    # 기록한 사람이 꽃집 주인이어도 개인 꽃다발은 꽃집 목록·수정·QR 대상이 아니다
    assert client.post("/shops", json=SHOP, headers=me).status_code == 201
    assert client.get("/bouquets", headers=me).json()["total"] == 0
    assert client.get(f"/bouquets/{bid}", headers=me).status_code == 404
    assert client.post(f"/bouquets/{bid}/qr", headers=me).status_code == 404

    # 꽃은 1개 이상, 등록된 꽃만, 제목은 필수
    assert client.post("/records/direct", headers=me, json={"flower_ids": [], "title": "x"}).status_code == 400
    r = client.post("/records/direct", headers=me, json={"flower_ids": ["orchid"], "title": "x"})
    assert (r.status_code, r.json()["error_code"]) == (400, "INVALID_REQUEST")
    assert client.post("/records/direct", headers=me, json={"flower_ids": ["rose"]}).status_code == 400

    # 기록을 지우면 그 기록 전용 개인 꽃다발도 지운다
    assert client.delete(f"/records/{rid}", headers=me).status_code == 204
    assert client.get(f"/records/{rid}", headers=me).status_code == 404


def test_upload_limits(client):
    seller, _ = seller_bouquet(client)
    assert client.post("/bouquets", files=photo(b"GIF89a"), headers=seller).status_code == 400
    big = PNG + b"0" * config.MAX_IMAGE_BYTES
    assert client.post("/bouquets", files=photo(big), headers=seller).status_code == 413


def test_ai_mock_and_failure(client, monkeypatch):
    r = client.post("/vision/predict", json={"image_url": "x"}, headers=user()).json()
    assert r["predicted_flower_id"] == "rose"
    assert client.post("/recommendations", json={"occasion": "졸업"}).json()["total"] == 2
    monkeypatch.setattr(config, "USE_MOCK", False)
    monkeypatch.setattr(config, "CHAT_API_URL", "")
    r = client.post("/chat", json={"message": "안녕"}, headers=user())
    assert (r.status_code, r.json()["error_code"]) == (503, "AI_UNAVAILABLE")


def test_unexpected_error_is_json(client, monkeypatch):
    # 사진 저장(Blob 등)에서 예상 못 한 에러가 나도 JSON 500으로 돌려준다
    def broken(_):
        raise RuntimeError("blob down")

    monkeypatch.setattr("app.routers.bouquets.save_image", broken)
    seller = user()
    client.post("/shops", json=SHOP, headers=seller)
    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.post("/bouquets", files=photo(), headers=seller)
    assert r.status_code == 500
    assert r.json()["error_code"] == "INTERNAL_ERROR"


def test_vision_upload(client, monkeypatch):
    def send(data=PNG):
        return client.post("/vision/predict/upload", headers=user(),
                           files={"image": ("a.png", data, "image/png")})

    assert send().json()["predicted_flower_id"] == "rose"  # 모델 파일이 없으면 mock
    assert send(b"").status_code == 400
    assert send(PNG + b"0" * config.MAX_IMAGE_BYTES).status_code == 413

    ranked = [{"flower_id": "rose", "confidence": 0.9}, {"flower_id": "orchid", "confidence": 0.1}]
    model = {"ranked": ranked, "flowers": ["rose"]}
    monkeypatch.setattr("app.services.vision.model_available", lambda: True)
    monkeypatch.setattr("app.services.vision.classify", lambda _: model)
    r = send().json()
    assert r["predicted_flower_id"] == "rose"
    assert r["predicted_flower_ids"] == ["rose"]
    assert [c["flower_id"] for c in r["candidates"]] == ["rose"]  # DB에 없는 orchid는 제외

    # 1등이 DB에 없는 꽃이면 DB에 있는 2등이 있어도 predicted_flower_id는 비운다
    model["ranked"] = [{"flower_id": "orchid", "confidence": 0.65}, {"flower_id": "rose", "confidence": 0.3}]
    model["flowers"] = ["orchid"]
    r = send().json()
    assert (r["predicted_flower_id"], r["predicted_flower_ids"]) == (None, [])

    # 다중 라벨: 여러 송이를 한 번에. DB에 없는 꽃(orchid)은 목록에서 빠지고, 후보에는 있다고 한 꽃이 모두 들어간다
    model["ranked"] = [{"flower_id": f, "confidence": c} for f, c in
                       [("rose", 0.8), ("orchid", 0.7), ("tulip", 0.5), ("daisy", 0.45), ("sunflower", 0.4)]]
    model["flowers"] = ["rose", "orchid", "tulip", "daisy", "sunflower"]
    r = send().json()
    assert r["predicted_flower_id"] == "rose"
    assert r["predicted_flower_ids"] == ["rose", "tulip", "daisy", "sunflower"]
    assert len(r["candidates"]) == 4

    # 있다고 판단한 꽃이 없으면 직접 선택 화면으로 (빈 목록)
    model["flowers"] = []
    r = send().json()
    assert (r["predicted_flower_id"], r["predicted_flower_ids"]) == (None, [])
    assert r["candidates"]  # 직접 고를 수 있게 후보는 그대로 준다
