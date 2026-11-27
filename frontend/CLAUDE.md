@AGENTS.md

# BloomNote 프론트 — Claude Code 작업 규칙

- 팀 프로젝트(인공지능산업체특강 1팀). 프론트 담당 2명이 같이 쓴다. 설명은 한국어로.
- 구조·약속은 README.md 참고. 특히:
  - 로그인/회원가입은 **페이크** (서버 호출 금지). 사용자 구분은 `src/lib/user-id.ts` UUID → `X-User-Id`.
  - API 호출은 `src/api/index.ts`에 함수를 추가하고, 화면에서는 `useApi()`로 부른다. 화면에서 fetch 직접 쓰지 않기.
  - 스타일은 NativeWind `className`. 색은 `tailwind.config.js`의 피그마 토큰(primary, ink, muted, line…)만 쓴다.
  - 공용 UI는 `src/components/ui/`의 Button, TextField, NavBar, Screen을 재사용한다.
- 디자인: 피그마 BloomNote (fileKey `CbGRv7T4gf9Ye7aWJpHx77`). 페이지 A 온보딩·로그인 / B 홈·QR·플라워 카드 / C 기록·아카이브 / D AI 관리·꽃 도감 / E 마이페이지. 일부 화면은 UI 미확정이라 `<Placeholder>`로 남겨둠.
- 백엔드 API 문서: `https://bloomnote-api-smu1-d2bbcxf3cfeqa6gk.koreacentral-01.azurewebsites.net/docs`, 코드는 같은 저장소의 `backend/` 폴더. 응답 타입은 `shared/openapi.json` → `npm run gen:api`로 `src/api/schema.d.ts` 생성 (손으로 고치지 않기).
- 작업 끝나면 `npx tsc --noEmit` 통과 확인.
