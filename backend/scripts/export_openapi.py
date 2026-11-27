"""백엔드 ↔ 프론트 공통 계약(shared/openapi.json)을 FastAPI 코드에서 생성한다.

    python -m scripts.export_openapi          # 파일 갱신
    python -m scripts.export_openapi --check  # 코드와 파일이 다르면 실패 (CI용)

응답 모델(app/schemas.py)이나 라우터를 바꿨다면 이 스크립트를 실행해 결과까지 같이 커밋한다.
프론트는 이 파일로 TypeScript 타입을 만든다 (frontend: npm run gen:api).
"""
import json
import sys
from pathlib import Path

from app.main import app

OUT = Path(__file__).resolve().parents[2] / "shared" / "openapi.json"


def render() -> str:
    return json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n"


def main() -> None:
    text = render()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            sys.exit("shared/openapi.json이 코드와 다릅니다. "
                     "backend에서 `python -m scripts.export_openapi`를 실행해 커밋하세요.")
        print("shared/openapi.json 최신 상태")
        return
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")
    print(f"생성: {OUT}")


if __name__ == "__main__":
    main()
