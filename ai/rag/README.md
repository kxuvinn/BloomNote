# RAG (꽃 문서 · 챗봇) — 담당: 오서진

꽃말 · 관리법 문서와 챗봇 평가 결과를 보관합니다. 보고서의 근거 자료이기도 합니다.

```
rag/
├─ flower_catalog.json   ← 꽃별 출처 · 섹션 · 검토 메모 목록
├─ docs/                 ← 원문 (rose.md …), flower_catalog.json의 source_file
├─ search/               ← Azure AI Search에 올리는 문서, flower_catalog.json의 search_file
└─ eval/                 ← 평가 질문 20개(꽃말 7 · 관리법 7 · 상황 추천 6)와 채점 결과
```

## 지금 상태

- `flower_catalog.json`: 5종 (rose, tulip, sunflower, daisy, dandelion). Azure 인덱싱은 아직 검증 전 (`not_validated_on_azure`)
- `docs/`, `search/`의 `.md` 파일은 아직 올라오지 않음 → 카드의 꽃말 · 관리법을 채우려면 필요
- 이미지 인식은 10종으로 정했으므로 거베라 · 카네이션 · 국화 · 백합 · 수국 · 프리지아 문서가 추가로 필요 (기능 명세서 v2 결정 #2)

## 백엔드와 맞출 것

- `flower_id`는 백엔드 꽃 데이터와 같은 영문 키를 씁니다 (`rose`, `tulip` …)
- 챗봇 응답의 출처는 `{ "title": "...", "url": "..." }` 배열로 돌려줍니다 → 앱의 출처 칩
- 카드의 관리법은 물 · 줄기 · 환경 3항목으로 나눠 보여줍니다. 「꽃다발 관리법」 섹션에서 세 항목을 어떻게 뽑을지 백엔드와 정하기
- API 키는 `.env`로만 공유하고 커밋하지 않습니다
