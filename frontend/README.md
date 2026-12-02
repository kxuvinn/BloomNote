# BloomNote 프론트엔드

React Native + Expo (SDK 58) + TypeScript + NativeWind(v4, Tailwind v3)

## 처음 한 번만

1. 설치: [Node.js LTS](https://nodejs.org), [Git](https://git-scm.com/downloads/win), 휴대폰에 **Expo Go** 앱
2. 코드 받기
   ```powershell
   git clone https://github.com/aneyna/flower.git
   cd flower
   cd frontend
   npm install
   copy .env.example .env
   ```

## 실행

```powershell
npx expo start
```

- 터미널에 뜬 QR을 **Expo Go**로 찍으면 폰에서 앱이 열림 (PC와 폰이 같은 와이파이)
- 같은 와이파이가 아니면 `npx expo start --tunnel`
- 브라우저로 보기: 실행 후 `w` 키
- 코드를 저장하면 폰 화면이 바로 바뀜. 이상하면 `npx expo start -c` (캐시 지우고 실행)

## 확인 명령

```powershell
npx tsc --noEmit   # 타입 오류 검사 (커밋 전에 한 번)
```

## 폴더 구조

```
src/
  app/                  ← 화면. 파일 하나 = 화면 하나 (Expo Router)
    index.tsx           → 앱 시작하면 /welcome 으로 보냄
    (auth)/welcome.tsx  → A-02 시작하기
    (auth)/login.tsx    → A-03 로그인 (페이크)
    (auth)/signup.tsx   → 회원가입 (페이크, 피그마 없음)
    (tabs)/_layout.tsx  → 아래 탭 5개
    (tabs)/home.tsx     → B-01 홈 (매장 등록하면 사장님 홈으로 바뀜)
    (tabs)/archive.tsx  → C-02 나의 꽃 아카이브
    (tabs)/scan.tsx     → B-03 QR 스캔 (expo-camera, 탭바 숨김)
    (tabs)/ai.tsx       → AI 물어보기 탭 첫 화면 (내 꽃다발 고르기 · 질문 예시 → ai-chat)
    ai-chat.tsx         → D-01 "AI에게 물어보기" (?recordId= / ?flowerId= 기준, 하단 메뉴 없음)
    (tabs)/my.tsx       → E-01/E-02 마이페이지
    ai-history.tsx      → 마이페이지 > AI 질문 내역 (폰에만 저장, lib/ai-history.ts)
    notifications.tsx   → B-02 알림 (알림 API 없어서 예시 문구)
    recognize/camera.tsx→ B-03 QR 없을 시 (AI 인식 카메라)
    recognize/result.tsx→ B-04 AI 꽃 인식 결과 (POST /vision/predict/upload, 실제 모델)
    cards/[token].tsx   → B-05 디지털 플라워 카드 + 내 기록 탭(C-01 기록하기 폼) (/cards/example-… 는 예시 카드)
    records/[id].tsx    → 아카이브에서 연 내 꽃다발 (플라워 카드와 같은 화면: components/flower-card-screen.tsx)
    records/edit.tsx    → 기록 수정 (⋯ 메뉴 → 수정하기, C-01 폼 재사용)
    flowers/index.tsx   → D-02 꽃 도감
    flowers/[id].tsx    → D-03 꽃 상세
    shop/register.tsx   → E-05 내 꽃집 등록
    shop/done.tsx       → E-06 사장님 모드 추가 완료
    shop/new-bouquet.tsx→ F-06 꽃다발 등록 (사진 AI 인식 → 꽃 자동 선택)
    shop/qr.tsx         → F-06 QR 발급 완료 · 인쇄
    shop/bouquets.tsx   → F-03 QR 발급 내역
    shop/manage.tsx     → F-04 매장 관리 (연락처 · 영업 시간 · QR 라벨 설정은 폰에만 저장)
  api/                  ← 백엔드 호출은 전부 여기
    client.ts           → 주소, X-User-Id 헤더, 에러 처리, 20초 제한
    index.ts            → getFlowers() 같은 함수 모음 (새 API는 여기에 추가)
    types.ts            → 응답 타입
  components/           ← 여러 화면에서 같이 쓰는 부품
    ui/                 → Button, TextField, NavBar, Screen, Chip·Pill, Placeholder
    flower-art.tsx      → 꽃·꽃다발 그림 (피그마 SVG, assets/images/flowers/)
  hooks/use-api.ts      ← 화면에서 API 부를 때: loading / error / reload 처리
  lib/examples.ts      ← 아카이브가 비었을 때 보여줄 예시 꽃다발 4개 (피그마 C-02)
  lib/user-id.ts        ← 처음 실행 때 UUID 만들어 저장
  global.css
tailwind.config.js      ← 피그마 색상·글자 크기
```

## 약속

- **로그인은 페이크.** 아이디·비밀번호를 서버로 보내지 않음. 사용자 구분은 `lib/user-id.ts`의 UUID → `X-User-Id` 헤더.
- **색은 피그마 변수 이름으로.** `bg-primary`, `text-ink`, `text-muted`, `border-line` … (`tailwind.config.js` 참고). `#D9475C` 직접 쓰지 않기.
- **API 주소는 `.env`** (`.env.example`을 복사, 커밋 안 됨). 로컬 백엔드로 테스트할 땐 `EXPO_PUBLIC_API_URL=http://<내 PC IP>:8000`. 시연 때는 `EXPO_PUBLIC_DEMO_USER_ID`에 팀 공용 UUID를 넣으면 모든 폰이 같은 사용자.
- **API 타입은 자동 생성.** `src/api/schema.d.ts`는 손으로 고치지 않고, 백엔드가 바뀌면 `npm run gen:api`. 화면에서 쓰는 이름은 `src/api/types.ts`.
- **새 라이브러리는 `npx expo install 패키지명`** 으로 설치 (`npm install` 말고). SDK에 맞는 버전으로 깔아줌.
- **UI 확정 전 화면**은 `<Placeholder>`로 자리만 잡아둠. 실제 화면 만들 때 지우고 작업.
- 작업은 `main`에서 기능 브랜치(`fe/login` 등)를 따서 하고, 끝나면 `main`으로 PR (저장소 루트 README 참고).

## 아직 할 것

- [x] 폰트: Noto Sans KR (글자는 `@/components/ui/text`의 Text 사용 — 굵기 클래스에 맞춰 글꼴 파일을 고름)
- [ ] 앱 아이콘
- [x] 아이콘: 피그마 원본 SVG (`<Icon name="bell" />`, components/ui/icon.tsx)
- [ ] 백엔드에 요청할 것: 수령자 사진 업로드(B-04 AI 인식이 실제 AI로 동작하려면 필요), 알림 API, 기록 수정 화면 디자인, 매장 정보 수정·영업시간·QR 라벨 설정
- [ ] 사장님 전용 탭바(🧩 OwnerTabBar)는 아직 안 씀 — 지금은 홈·마이페이지에 사장님 메뉴가 붙는 방식
- [ ] 카메라·사진은 Expo Go에서도 되지만, 권한 문구(app.json)는 개발 빌드에서만 반영됨
