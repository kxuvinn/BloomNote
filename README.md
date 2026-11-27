# BloomNote 🌷

QR코드와 AI를 활용한 디지털 플라워 카드 · 꽃 관리 앱 (인공지능산업체특강 1팀)

| 폴더 | 내용 | 담당 |
| --- | --- | --- |
| [`backend/`](backend/README.md) | FastAPI + Azure PostgreSQL. 배포 주소 · API는 [`backend/API.md`](backend/API.md) | 나이현 |
| [`frontend/`](frontend/README.md) | React Native + Expo 앱 | 김수빈 · 김하영 |
| [`ai/vision/`](ai/vision/README.md) | 꽃 10종 이미지 분류 (Custom Vision · ResNet50) | 김예나 |
| [`ai/rag/`](ai/rag/README.md) | 꽃 문서 · RAG 챗봇 · 평가 | 오서진 |
| `shared/openapi.json` | API 형식 파일. 백엔드 코드에서 자동 생성, **손으로 고치지 않기** | – |

기능 · 화면 · API 정리는 노션의 「기능 명세서」 · 「API 명세」, 디자인은 Figma 「BloomNote」.

## 처음 한 번

```powershell
git clone https://github.com/aneyna/flower.git
cd flower
```

- 앱 실행: [`frontend/README.md`](frontend/README.md) (`npm install` → `.env.example`을 `.env`로 복사 → `npx expo start`)
- 백엔드 실행: [`backend/README.md`](backend/README.md)

## 작업 방법

`main`은 시연용 통합본입니다. **`main`에 직접 push하지 않고** 기능 브랜치 → PR로 합칩니다.

```powershell
git checkout main
git pull
git checkout -b fe/qr-gallery      # 앱 fe/ · 백엔드 be/ · AI ai/ · 문서 docs/
# 작업 → 커밋
git push -u origin fe/qr-gallery
```

1. 깃허브에서 PR을 만들고 화면 ID나 기능 ID를 적습니다 (템플릿이 자동으로 뜸)
2. 자동 검사(CI)가 통과하고, 담당 폴더 밖을 고쳤다면 그 담당자가 확인한 뒤 합칩니다
3. 합친 브랜치는 지웁니다

### API를 바꿀 때

```
백엔드 app/schemas.py · 라우터 수정
  → backend에서  python -m scripts.export_openapi   (shared/openapi.json 다시 생성)
  → 같은 PR에 openapi.json 포함
  → frontend에서 npm run gen:api   (src/api/schema.d.ts 다시 생성)
  → 타입 오류가 나는 화면 수정
```

`openapi.json`이 코드와 다르거나 앱 타입이 맞지 않으면 CI가 실패합니다.

## 약속

- `.env`, API 키, DB 비밀번호는 커밋하지 않습니다 (`.env.example`만). 노션에도 적지 않습니다
- 로그인은 없습니다. 사용자 구분은 `X-User-Id` 헤더이고, 시연 때는 앱 `.env`의 `EXPO_PUBLIC_DEMO_USER_ID`로 모든 폰이 같은 사용자가 됩니다
- AI는 개발 중 mock 응답(`USE_MOCK=true`)이고, 실제 연동은 통합 테스트 · 리허설 때만 켭니다

## 일정

| 날짜 | 체크포인트 |
| --- | --- |
| 11/30 (월) | 1차 통합: 사장님 흐름 (꽃집 등록 → 꽃다발 등록 → QR 발급 → 스캔 → 카드) |
| 12/2 (수) | 2차 통합: 받는 사람 흐름 (카드 → 기록 → 아카이브 → AI 챗봇) |
| 12/4 (금) 18:00 | 코드 프리즈 → `main`에 `demo-v1` 태그 |
| 12/9 (수) | 발표 |
