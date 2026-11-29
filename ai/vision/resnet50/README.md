# BloomNote 꽃 분류 (ResNet50 + Azure ML)

꽃 사진 1장 → 꽃 종류 Top-3 + 확률. 확률이 기준값보다 낮으면 `needs_review: true`를 돌려준다.
이 값이 true면 앱에서 판매자 승인·편집 화면을 띄운다.

```
src/prepare_data.py     데이터 다운로드·정리·분할 → data/flowers_split/ (split.csv, class_map.json)
src/train.py            ResNet50 2단계 전이학습 + 평가 (Azure ML 작업에서 실행)
src/predict.py          백엔드용 예측 모듈 (CPU)
azure/setup_workspace.py  기존 리소스 그룹에 Azure ML 작업 영역 생성 + config.json
azure/submit_job.py       데이터 등록 → GPU 클러스터(자동 종료) → 학습 제출 → 결과 내려받기
environment/conda.yaml    Azure ML 학습 환경
```

## 0. 준비 (내 컴퓨터)

```bash
pip install -r requirements.txt
az login            # Azure CLI가 없으면 생략: 스크립트 실행 시 브라우저 로그인 창이 뜸
```

## 1. Azure ML 작업 영역 만들기 (리소스 그룹은 이미 있음, 한 번만)

```bash
python azure/setup_workspace.py --subscription <구독 ID> --resource-group <리소스 그룹 이름> \
    --name bloomnote-ml --location koreacentral
```
- 같은 리소스 그룹에 Storage Account(Blob)·Key Vault·Application Insights가 함께 생긴다.
- 첫 학습 때 환경 이미지를 빌드하면서 Container Registry도 생긴다(소액 월 과금).
- 포털에서 만들어도 된다: 리소스 그룹 → 만들기 → "Azure Machine Learning". 그 경우 작업 영역 개요 화면의 "config 파일 다운로드"로 받은 `config.json`을 이 폴더 맨 위에 둔다.

**GPU 할당량 먼저 확인.** 포털 → 구독 → 사용량 + 할당량에서 Korea Central의 "Standard NCASv3_T4 Family vCPUs"가 4 이상이어야 한다.
학생·교육용 구독은 0인 경우가 많다. 그때 고를 수 있는 방법은 세 가지다.
- 할당량 증가를 요청한다.
- `--low-priority` 옵션을 쓴다 ("Low-priority vCPUs" 할당량을 사용).
- `--size Standard_DS3_v2`처럼 CPU로 돌린다. 느리지만 데이터가 수백 장이라 1단계 학습은 가능하다.

## 2. 데이터 준비

```bash
python src/prepare_data.py --per-class 200                          # tf_flowers 5종, 150/25/25
python src/prepare_data.py --per-class 200 --oxford carnation gerbera   # Oxford 102 일부 추가
python src/prepare_data.py --extra-dir data/extra                    # 직접 모은 사진 추가
```
- 깨진 사진, 짧은 변 224px 미만, 같은 파일 중복을 자동으로 뺀다. Custom Vision에도 쓸 거면 `--min-size 256`.
- Oxford 라벨 번호는 공식 장수로 자동 검증한다. 장수가 맞지 않으면 스크립트가 멈춘다.
- `data/flowers_split/split.csv`는 GitHub에 올려 팀 전체가 같은 분할을 쓴다. 테스트 사진은 Custom Vision에 올리지 않는다.
- 한글 이름은 `LABEL_KO`(prepare_data.py)에서 고친다. 이 매핑을 RAG·백엔드와 공유한다.

## 3. Azure ML에서 학습

```bash
python azure/submit_job.py --note "5종-200장" --stream
```
- 데이터를 작업 영역 Blob에 올려 데이터 자산 `flowers-split:<날짜>`로 등록한다.
- 클러스터 `gpu-t4`(최소 0 / 최대 1)를 만들고 학습을 제출한다.
- 학습 곡선과 지표는 Azure ML 스튜디오 → 작업(Jobs) → bloomnote-resnet50 에서 볼 수 있다. 실험끼리 비교할 수 있어 보고서용으로 좋다.
- 클러스터는 5분 동안 놀면 자동으로 꺼진다. 대기 비용이 없다.
- 같은 데이터로 설정만 바꿔 다시 돌릴 때: `--skip-data --data-version <버전> --epochs-ft 20`

결과 내려받기:
```bash
python azure/submit_job.py --download <작업 이름>     # runs/<작업 이름>/ 에 저장
```

| 파일 | 내용 |
| --- | --- |
| `model.pt` | 백엔드에 넘길 모델 (predict.py가 읽음) |
| `model.onnx` | onnxruntime용 (선택) |
| `test_metrics.json` | 정확도, macro F1, 클래스별 정밀도·재현율, 학습 시간 |
| `test_confusion_matrix.png` | 혼동행렬 |
| `test_threshold_table.csv` | 신뢰도 기준값별 자동 승인 비율과 그때의 정확도 → 승인/편집 기준값 결정에 사용 |
| `field_*` | `--field-test`로 직접 찍은 사진을 넣었을 때의 실환경 결과 |

## 4. 직접 찍은 사진으로 실환경 평가

`data/field/<label>/*.jpg` 형태로 모은다. label 이름은 학습 클래스와 같아야 한다.
로컬에서 평가하려면 내려받은 `model.pt` 대신 다시 학습해도 되지만, 가장 간단한 방법은 학습 때 함께 넣는 것이다.
이 경우 submit_job.py의 command에 `--field-test`를 추가하고, field 폴더도 데이터 자산으로 올린다.

## 5. 백엔드(FastAPI) 연동

```python
from predict import FlowerClassifier
clf = FlowerClassifier("model.pt")          # 서버 시작 시 1번만

@app.post("/classify")
def classify(file: UploadFile):   # async 없이 def로 (예측이 다른 요청을 막지 않게)
    return clf.predict(file.file.read(), top_k=3, threshold=0.7)
# {"top": [{"label": "rose", "name_ko": "장미", "prob": 0.93}, ...], "needs_review": false}
```
- CPU에서 사진 1장에 수백 ms 수준이다. Azure ML 온라인 엔드포인트는 켜져 있는 동안 계속 과금되므로 쓰지 않는다.
- 백엔드 서버 안에서 바로 예측한다.

## 로컬 동작 점검 (GPU·인터넷 없이)
```bash
python src/train.py --data data/flowers_split --epochs-head 1 --epochs-ft 1 --workers 0 --no-pretrained
```
