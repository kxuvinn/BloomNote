# BloomNote 백엔드 + DB

FastAPI + Azure Database for PostgreSQL. 로그인 없이 `X-User-Id`(UUID) 헤더로 사용자를 구분합니다.

## 로컬 실행 (PowerShell)

아래 명령은 모두 `backend` 폴더에서 실행합니다.

```powershell
cd backend
```
```powershell
py -3.12 -m venv .venv
```
```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```
```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

API 문서: http://localhost:8000/docs

테스트:
```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

응답 형식(`app/schemas.py`의 `*Out` 모델)이나 라우터를 바꿨으면 API 형식 파일을 다시 만들어 **같이 커밋**합니다. 프론트 타입이 이 파일로 만들어집니다.
```powershell
.\.venv\Scripts\python.exe -m scripts.export_openapi
```

## 환경변수

`.env.example`을 `.env`로 복사해 사용합니다. **`.env`는 커밋하지 않습니다.**

| 키 | 설명 |
|---|---|
| `USE_MOCK` | `false`라고 적어야만 실제 AI 호출. 기본 `true` |
| `DATABASE_URL` | 비우면 SQLite |
| `QR_BASE_URL` | QR에 담기는 웹 주소 (프론트 카드 페이지) |
| `AZURE_STORAGE_CONNECTION_STRING` | 있으면 사진을 Blob에 저장 |
| `AZURE_STORAGE_CONTAINER` | 기본 `photos` |
| `UPLOAD_DIR` | Blob 미사용 시 저장 폴더 |
| `VISION_API_URL`, `CHAT_API_URL` | 1번·2번 팀원 API 주소 |
| `RAG_SERVICE_API_KEY` | 배포용 RAG와 동일한 서버 간 공유키. `X-RAG-API-Key` 헤더 전용이며 프런트·Expo에 전달하지 않음 |
| `CORS_ORIGINS` | 프론트 주소 |

배포용 RAG 연결 예: main의 `USE_MOCK=false`, `CHAT_API_URL=https://<rag-app-host>`와 양쪽의 동일한 `RAG_SERVICE_API_KEY`를 환경 설정에 주입합니다. main이 `/api/chat`을 덧붙이므로 기본 주소만 지정합니다. HTTPS 연결에 키가 없으면 시작 시 실패하고, RAG 인증 실패는 앱에 기존 503 `AI_UNAVAILABLE`로 반환합니다. 내부 504와 30초 제한은 유지합니다. 키는 응답·URL에 포함하지 않습니다.

로컬은 `CHAT_API_URL=http://127.0.0.1:8001`을 사용합니다. 개발용 `dev_server:app`은 키 없이, 배포용 `production_server:create_app --factory`는 공유키와 Azure 설정을 갖춰 실행합니다. 원격 HTTP는 허용하지 않습니다. RAG 실행·Docker 산출물·환경변수는 [RAG README](../ai/rag/README.md)의 배포용 진입점을 참고하세요.

## Azure 배포 (smu-team1)

> 선행 조건: 리소스 그룹의 **읽기 전용 잠금**이 풀려 있어야 리소스를 만들 수 있습니다.

1. Web App 생성: Linux, Python 3.12, **Free F1** (할당량 오류가 나면 지역 변경)
2. **Azure Database for PostgreSQL 유연한 서버** 생성 (유료)
   - 워크로드 유형 개발/테스트, 컴퓨팅 **Burstable B1ms**, 스토리지 32GB, 고가용성 사용 안 함
   - 인증은 PostgreSQL 인증, 데이터베이스는 `bloomnote` 생성
3. 서버 > 네트워킹: 공용 액세스, "Azure 서비스에서 이 서버에 액세스하도록 허용" 켜기
4. Web App > 환경 변수
   - `USE_MOCK=true`
   - `DATABASE_URL=postgresql://<user>:<password>@<server>.postgres.database.azure.com:5432/bloomnote?sslmode=require`
     (비밀번호의 `@ : / # ?`는 URL 인코딩)
   - `SCM_DO_BUILD_DURING_DEPLOYMENT=true`
   - `UPLOAD_DIR=/home/uploads` (재배포해도 사진 유지)
   - `QR_BASE_URL=https://<앱주소>/cards`
5. Web App > 구성 > 시작 명령
   ```
   gunicorn -w 1 -k uvicorn.workers.UvicornWorker app.main:app
   ```
6. 배포 센터에서 GitHub 저장소 연결 (GitHub Actions)
   - 앱이 `backend/` 안에 있으므로, 자동 생성된 `.github/workflows/*.yml`을 수정해야 합니다.
   - `pip install -r requirements.txt` 단계와 압축·업로드 단계가 `backend` 폴더를 대상으로 하게 바꿉니다.
   - 배포 결과물의 최상단에 `app/`과 `requirements.txt`가 있어야 합니다.
7. `https://<앱주소>/health` → `/docs` 순서로 확인

테이블과 초기 꽃 5종(데이지·민들레·장미·해바라기·튤립)은 앱이 시작할 때 자동 생성됩니다. 직접 만들려면 `sql/schema.sql`을 사용하세요.
이미 만들어진 테이블의 컬럼 변경은 자동 반영되지 않습니다.

비용: PostgreSQL 서버는 켜져 있는 동안 과금됩니다. 안 쓸 때는 **중지**하세요(컴퓨팅 요금만 멈추고 스토리지는 계속 과금,
7일 뒤 자동으로 다시 시작). 프로젝트가 끝나면 서버를 삭제하세요.

## API

모든 목록은 `{items, total}`, 모든 에러는 `{error_code, message}`.
`/flowers`, `/cards`, `/recommendations`, `/health` 외에는 `X-User-Id`가 필요합니다.

- 사장님: `POST /shops`, `GET /shops/me`
- 꽃: `GET /flowers?q=`, `GET /flowers/{id}`
- 꽃다발(사장님): `POST|GET /bouquets`, `GET|PATCH /bouquets/{id}`, `POST /bouquets/{id}/approve|message|qr`
  - `POST /bouquets`는 multipart: `photo`(파일), `flower_ids`(선택, 반복 가능)
- 카드: `GET /cards/{token}`, `GET /cards/{token}/qr.png`
- 기록: `POST|GET /records?q=&sort=latest|oldest`, `GET|PATCH|DELETE /records/{id}`,
  `POST /records/{id}/images`(multipart `image`), `GET /records/{id}/care|schedule`, `POST /records/{id}/status`
- AI: `POST /chat`, `POST /vision/predict`, `POST /recommendations`

## 팀과 확인할 것 (지금은 임시값)

- [ ] 1번: 모델 요청/응답 포맷 (`app/services/ai.py`의 `predict`), 모델이 사진 URL에 접근하는 방법
- [ ] 2번: `flower_catalog.json` → 꽃 5종 교체 (`app/seed.py`)
- [ ] 프론트: 응답 필드명, `X-User-Id` 헤더 방식, 추천 선택지(합의 #16), 기록 정렬값
- [ ] 관리 일정은 임시 고정 일정(1·2·3·5·7일 후)
- [ ] QR은 재호출 시 기존 것 유지. 계획서의 "재발급 시 새 토큰" 문구는 수정 필요

## 알려진 한계

로그인이 없어서 `X-User-Id`를 아는 사람은 그 사용자로 요청할 수 있습니다.
학교 데모용으로만 사용하고 실제 개인정보는 넣지 마세요.
