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
| `threshold` | 0.6 | 0–1 | (단일 분류 모델만) 1등 확률이 이 값 미만이면 `needs_review: true` |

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

**다중 라벨 모델** (Azure ML에서 학습, `mode: "multilabel"`): 꽃마다 "있다 / 없다"를 따로 판단한다.
장미·카네이션 꽃다발 사진의 실제 응답:

```json
{
  "mode": "multilabel",
  "top": [
    {"label": "rose", "name_ko": "장미", "prob": 0.9748, "threshold": 0.1},
    {"label": "carnation", "name_ko": "카네이션", "prob": 0.9537, "threshold": 0.15},
    {"label": "sunflower", "name_ko": "해바라기", "prob": 0.0048, "threshold": 0.35}
  ],
  "flowers": [
    {"label": "rose", "name_ko": "장미", "prob": 0.9748, "threshold": 0.1},
    {"label": "carnation", "name_ko": "카네이션", "prob": 0.9537, "threshold": 0.15}
  ],
  "needs_review": false
}
```

| 필드 | 타입 | 설명 |
|---|---|---|
| `mode` | 문자열 | `"multilabel"`(꽃별 판단) 또는 `"single"`(예전 단일 분류 모델) |
| `flowers` | 배열 | **사진에 있다고 판단한 꽃 전부** (확률 높은 순). 꽃다발의 꽃 목록은 이 값을 쓴다 |
| `top` | 배열 | 10종 중 확률이 높은 순서로 `top_k`개. 직접 고르는 화면의 후보 순서로 쓴다 |
| `*.label` | 문자열 | 영문 라벨 (아래 목록 중 하나). 저장 · 비교할 때는 이 값을 쓴다 |
| `*.name_ko` | 문자열 | 화면에 보여 줄 한글 이름 |
| `*.prob` | 숫자 | 다중 라벨: **꽃마다 따로 계산한 "이 꽃이 있을 확률"이라 합이 1이 아니다**. 단일: 합이 1인 확률 |
| `*.threshold` | 숫자 | (다중 라벨만) 이 꽃의 기준값. `prob ≥ threshold`이면 `flowers`에 들어간다. 꽃별 기준값은 `model.pt` 안에 있다 |
| `needs_review` | 불리언 | `flowers`가 비어 있으면 `true` → 직접 선택 화면으로 |

- 앱에서 확률 0.3 같은 기준을 따로 정할 필요가 없다. `flowers`를 그대로 체크하고, 사장님이 수정할 수 있게 둔다.
- 예전 단일 분류 `model.pt`를 넣어도 같은 형식이 나온다 (`flowers`는 1등이 `threshold`(기본 0.6) 이상일 때 1개).
- 쿼리 `threshold`는 단일 분류 모델에서만 쓴다.

**백엔드 `/vision/predict/upload` 제안 (PR #4 리뷰 반영)**

```jsonc
{
  "predicted_flower_id": "rose",              // 기존 그대로: flowers[0] (없으면 null) → 수령자 인식 화면
  "predicted_flower_ids": ["rose", "carnation"], // 추가: flowers 전부 (DB에 있는 꽃만) → 사장님 QR 만들기
  "confidence": 0.9748,
  "candidates": [ { "flower_id": "rose", "confidence": 0.9748 }, ... ]
}
```

### 정확도 (Azure ML 다중 라벨 모델 v5)

| 평가 세트 | 장수 | 기존 단일 분류 + 0.3 규칙 | 다중 라벨 v1 | v2 | v3 | v4 | **v5** |
|---|---|---|---|---|---|---|---|
| 한 송이 사진 1등 정확도 | 299 | 0.913 | 0.910 | 0.923 | 0.896 | 0.900 | **0.960** |
| 합성 꽃다발 사진별 F1 | 300 | 0.481 | 0.873 | 0.864 | 0.854 | 0.871 | **0.907** |
| **실제 꽃다발** 사진별 F1 (라벨 직접 확인) | 77 | 0.553 | 0.646 | 0.718 | 0.774 | 0.789 | **0.791** |
| └ 꽃을 정확히 다 맞힘 | 77 | 39% | 44% | 52% | 60% | 64% | **66%** |
| └ 틀리게 고른 꽃 (77장 합계) | 77 | – | – | – | – | 17 | **7** |
| └ 여러 종이 섞인 꽃다발 F1 | 19 | 0.416 | 0.523 | 0.602 | 0.656 | **0.714** | 0.696 |
| 꽃시장 직접 촬영 사진, 정확히 다 맞힘 | 23 | – | – | – | 17 | **19** | 18 |

- v2: 꽃다발 · 꽃집 사진 96장(Wikimedia Commons). v3: Flickr 꽃다발 242장
- v4: 10종이 아닌 꽃(작약 · 리시안셔스 · 라넌큘러스 · 델피니움 · 금어초 · 다알리아 등) 59장을 **"10종 없음"(빈 라벨)** 으로, 스프레이 국화 18장, 섞인 꽃다발 9장 추가 (학습 실제 꽃다발 424장, 평가 사진과 겹치지 않게 이미지 비교로 확인)
- v5: v4와 같은 데이터, 입력 해상도 224 → **384px**, 미세조정 범위 layer4 → **layer3 · layer4**
- v5는 고른 꽃이 더 정확하고(틀리게 고른 꽃 17 → 7, 한 송이 정확도 0.96) 대신 섞인 꽃다발에서 꽃을 조금 덜 고른다 (실제 2.3종 중 약 1.4종) → 앱에서 **사장님이 빠진 꽃을 추가할 수 있어야 한다**
- 꽃시장 사진 중 스토크(10종 아님)와 크림색 스프레이 국화는 아직 틀린다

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

- 모델: Azure ML(T4 GPU)에서 학습한 다중 라벨 ResNet50.
- 사진 1장 처리 시간: 모델 담당 맥북에서 약 70ms (v5, 384px). 백엔드 서버(CPU)에서는 수십~수백 ms.
- 휴대폰 사진의 회전 정보(EXIF)는 서버가 반영하므로 앱에서 돌려서 보낼 필요 없다.
- 사진은 서버에 저장하지 않는다.

## 로컬 테스트 서버 실행 (모델 담당)

```bash
pip install fastapi "uvicorn[standard]" python-multipart
BLOOMNOTE_MODEL=runs/crimson_candle_j0cvwqk75h/artifacts/outputs/model.pt uvicorn src.serve:app --port 8000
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
