"""jpg/png 사진 저장. Blob 연결 문자열이 있으면 Blob, 없으면 로컬 디스크."""
import uuid
from pathlib import Path

from fastapi import UploadFile

from .. import config
from ..errors import ApiError, bad_request


def save_image(file: UploadFile) -> str:
    data = file.file.read(config.MAX_IMAGE_BYTES + 1)
    if len(data) > config.MAX_IMAGE_BYTES:
        raise ApiError(413, "FILE_TOO_LARGE", "사진은 10MB 이하만 업로드할 수 있습니다.")
    # 확장자나 Content-Type은 속일 수 있어 파일 앞부분으로 판별
    if data.startswith(b"\xff\xd8\xff"):
        ext, mime = "jpg", "image/jpeg"
    elif data.startswith(b"\x89PNG\r\n\x1a\n"):
        ext, mime = "png", "image/png"
    else:
        raise bad_request("jpg 또는 png 파일만 업로드할 수 있습니다.")

    name = f"{uuid.uuid4().hex}.{ext}"
    if config.STORAGE_CONNECTION_STRING:
        from azure.storage.blob import BlobServiceClient, ContentSettings

        client = BlobServiceClient.from_connection_string(config.STORAGE_CONNECTION_STRING)
        blob = client.get_blob_client(config.STORAGE_CONTAINER, name)
        blob.upload_blob(data, content_settings=ContentSettings(content_type=mime))
        return blob.url

    directory = Path(config.UPLOAD_DIR)
    directory.mkdir(parents=True, exist_ok=True)
    (directory / name).write_bytes(data)
    return f"/uploads/{name}"
