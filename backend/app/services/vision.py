"""업로드한 사진을 백엔드 안의 모델(CPU)로 분류한다. 외부 호출이 없어 호출당 비용이 없다."""
import io
import logging
import threading
from functools import lru_cache
from pathlib import Path

from PIL import Image

from .. import config
from ..errors import ApiError, bad_request

_lock = threading.Lock()


def model_available() -> bool:
    return Path(config.VISION_MODEL_PATH).is_file()


@lru_cache(maxsize=1)
def _load(path: str):
    from .flower_classifier import FlowerClassifier  # torch는 실제로 쓸 때만 불러온다

    return FlowerClassifier(path)


def classify(data: bytes) -> list[dict]:
    """모든 라벨의 [{flower_id, confidence}] (확률 높은 순)."""
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except Exception:  # 깨진 파일, 사진이 아닌 파일, 지나치게 큰 해상도
        raise bad_request("사진 파일로 읽을 수 없습니다.")
    try:
        with _lock:  # 작은 서버에서 동시에 여러 번 불러오거나 추론하지 않게 한다
            classifier = _load(config.VISION_MODEL_PATH)
            result = classifier.predict(image, top_k=len(classifier.classes))
    except Exception:
        logging.exception("이미지 분류 실패")
        raise ApiError(503, "AI_UNAVAILABLE", "사진을 분석할 수 없습니다. 잠시 후 다시 시도해주세요.")
    return [{"flower_id": t["label"], "confidence": t["prob"]} for t in result["top"]]
