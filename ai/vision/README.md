# 이미지 분류 (꽃 인식) — 담당: 김예나

Custom Vision과 PyTorch ResNet50으로 꽃 10종을 분류하고 비교합니다. 보고서의 근거 자료이기도 합니다.

```
vision/
├─ data_sources.csv      ← 사진별 출처 · 작성자 · 라이선스 (사진 파일 자체는 올리지 않음, Blob에 보관)
├─ splits/               ← 학습 · 테스트 분할 목록 (두 모델이 같은 테스트 30장을 쓰도록)
├─ notebooks/            ← 학습 · 평가 노트북
└─ eval/                 ← 정확도 · 정밀도 · 재현율 · Macro F1 · 혼동행렬 결과
```

## 분류 대상 (10종)

| flower_id | 꽃 |
| --- | --- |
| rose | 장미 |
| tulip | 튤립 |
| sunflower | 해바라기 |
| daisy | 데이지 |
| gerbera | 거베라 |
| carnation | 카네이션 |
| chrysanthemum | 국화 |
| lily | 백합 |
| hydrangea | 수국 |
| freesia | 프리지아 |

- Custom Vision 태그 이름 ↔ `flower_id` 매핑은 위 표를 기준으로 백엔드에 전달합니다
- 신뢰도 0.6 미만이면 앱이 자동 선택하지 않습니다
- 예측 주소 · 키는 `.env`로만 공유하고 커밋하지 않습니다
- GPU VM은 쓰고 나면 반드시 중지합니다
