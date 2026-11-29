# BloomNote 꽃 분류 API

꽃 사진 1장을 보내면 어떤 꽃인지 확률이 높은 순서로 알려 준다.

## 주소

| 환경 | 주소 |
|---|---|
| 로컬 테스트 서버 (모델 담당 PC) | `http://localhost:8000` |
| 실제 서비스 | 백엔드 서버 주소 + `/classify` (백엔드 담당이 정함) |

분류는 별도 서버가 아니라 **백엔드 FastAPI 서버 안에서** 실행한다. 모델 담당은 `model.pt`와 `src/predict.py`를 넘기고, 백엔드 담당이 아래 엔드포인트를 백엔드 앱에 추가한다. 경로와 요청·응답 형식은 테스트 서버와 같다.

| 메서드 | 경로 | 하는 일 |
|---|---|---|
| `POST` | `/classify` | 사진 분류 |
| `GET` | `/health` | 서버 상태와 구분 가능한 꽃 목록 |

## POST /classify

### 요청

- `Content-Type: multipart/form-data`
- 본문 필드 `file`: 사진 파일 (jpg, png, webp 등, 10MB 이하)
- 쿼리 파라미터 (생략 가능)

| 이름 | 기본값 | 범위 | 설명 |
|---|---|---|---|
| `top_k` | 3 | 1–10 | 돌려받을 후보 수 |
| `threshold` | 0.6 | 0–1 | 1등 확률이 이 값 미만이면 `needs_review: true` |

```bash
curl -X POST http://localhost:8000/classify -F "file=@rose.jpg"
curl -X POST "http://localhost:8000/classify?top_k=1&threshold=0.8" -F "file=@rose.jpg"
```

```javascript
// 앱(JavaScript) 예시
const form = new FormData();
form.append("file", photoFile);            // <input type="file"> 또는 카메라로 찍은 File/Blob
const res = await fetch(`${API_BASE}/classify`, { method: "POST", body: form });
const result = await res.json();
```

### 응답 200

실제 10종 모델 응답 (Azure ML에서 학습한 `model.pt`):

```json
{
  "top": [
    {"label": "rose", "name_ko": "장미", "prob": 0.9293},
    {"label": "tulip", "name_ko": "튤립", "prob": 0.0142},
    {"label": "carnation", "name_ko": "카네이션", "prob": 0.0122}
  ],
  "needs_review": false
}
```

확신이 낮을 때 (1등 확률 0.6 미만):

```json
{
  "top": [
    {"label": "carnation", "name_ko": "카네이션", "prob": 0.3553},
    {"label": "hydrangea", "name_ko": "수국", "prob": 0.3125},
    {"label": "chrysanthemum", "name_ko": "국화", "prob": 0.1399}
  ],
  "needs_review": true
}
```

| 필드 | 타입 | 설명 |
|---|---|---|
| `top` | 배열 | 확률이 높은 순서. 길이는 `top_k` |
| `top[].label` | 문자열 | 영문 라벨 (아래 목록 중 하나). 저장·비교할 때는 이 값을 쓴다 |
| `top[].name_ko` | 문자열 | 화면에 보여 줄 한글 이름 |
| `top[].prob` | 숫자 | 0–1 사이 확률, 소수 넷째 자리까지 |
| `needs_review` | 불리언 | `true`면 자동 등록하지 말고 사장님 확인(승인/편집) 화면으로 보낸다 |

`top[0]`이 1등 예측이다. `needs_review`가 `false`여도 앱에서 결과를 수정할 수 있게 두는 것을 권장한다.

### 오류 응답

| 상태 | 언제 | 본문 예시 |
|---|---|---|
| 400 | 빈 파일 | `{"detail": "빈 파일입니다."}` |
| 400 | 사진으로 읽을 수 없는 파일 | `{"detail": "사진 파일로 읽을 수 없습니다."}` |
| 413 | 10MB 초과 | `{"detail": "사진이 10MB를 넘습니다."}` |
| 422 | `file` 필드 없음, `top_k`·`threshold` 범위 밖 | FastAPI 기본 검증 오류 (`detail` 배열) |

## GET /health

```json
{
  "status": "ok",
  "model": "model.pt",
  "classes": [{"label": "carnation", "name_ko": "카네이션"}, "... 10개"]
}
```

## 꽃 라벨 (10종)

| label | name_ko |
|---|---|
| carnation | 카네이션 |
| chrysanthemum | 국화 |
| daisy | 데이지 |
| freesia | 프리지아 |
| gerbera | 거베라 |
| hydrangea | 수국 |
| lily | 백합 |
| rose | 장미 |
| sunflower | 해바라기 |
| tulip | 튤립 |

목록에 없는 꽃을 보내도 10종 중 하나로 답한다. 이런 경우 확률이 낮게 나와 `needs_review: true`가 되는 경우가 많다.

## 참고

- 모델: Azure ML(T4 GPU)에서 학습. 테스트 정확도 0.913, Macro F1 0.914.
- 사진 1장 처리 시간: 모델 담당 맥북에서 약 30–40ms. 백엔드 서버(CPU)에서는 수십~수백 ms.
- 기준값 0.6일 때 테스트 사진의 약 80%가 자동 승인되고, 자동 승인된 사진의 정확도는 97.9%였다. (팀 결정: 0.6 미만이면 자동 선택하지 않음)
- 휴대폰 사진의 회전 정보(EXIF)는 서버가 반영하므로 앱에서 돌려서 보낼 필요 없다.
- 사진은 서버에 저장하지 않는다.

## 로컬 테스트 서버 실행 (모델 담당)

```bash
pip install fastapi "uvicorn[standard]" python-multipart
BLOOMNOTE_MODEL=runs/sincere_salt_rcbfw6rt0x/artifacts/outputs/model.pt uvicorn src.serve:app --port 8000
```

- `http://localhost:8000/docs` 에서 사진을 올려 바로 시험할 수 있다.
- 같은 와이파이의 휴대폰에서 시험하려면 `--host 0.0.0.0`을 붙이고 `http://<내 컴퓨터 IP>:8000`으로 보낸다.

## 백엔드에 넣을 때 (백엔드 담당)

받을 파일

| 파일 | 설명 |
|---|---|
| `model.pt` | 학습된 모델 (약 90MB, Git 대신 드라이브 등으로 전달) |
| `src/predict.py` | 모델을 불러와 예측하는 모듈 |
| `src/serve.py` | `/classify`, `/health` 구현 예시. 그대로 쓰거나 함수만 옮겨도 된다 |
| `requirements-serve.txt` | 필요한 패키지 목록 |

필요한 패키지: `pip install -r requirements-serve.txt` (torch, torchvision, pillow, fastapi, uvicorn, python-multipart. GPU 불필요)

```python
from fastapi import FastAPI, File, HTTPException, UploadFile
from predict import FlowerClassifier

app = FastAPI()
clf = FlowerClassifier("model.pt")   # 서버 시작 시 1번만 (요청마다 불러오면 느림)

@app.post("/classify")
def classify(file: UploadFile = File(...)):   # async 없이 def로: FastAPI가 스레드에서 돌려 다른 요청을 막지 않음
    return clf.predict(file.file.read(), top_k=3, threshold=0.6)
```

오류 처리(빈 파일, 사진 아닌 파일, 10MB 초과)까지 맞추려면 `src/serve.py`의 `classify` 함수를 그대로 가져가면 된다. 모델이 바뀌면 `model.pt` 파일만 바꾸면 되고 코드는 그대로다.
