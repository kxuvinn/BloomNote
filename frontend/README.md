# BloomNote 프론트엔드

React Native + Expo (SDK 58) + TypeScript + NativeWind(v4, Tailwind v3)

## 처음 한 번만

1. 설치: [Node.js LTS](https://nodejs.org), [Git](https://git-scm.com/downloads/win), 휴대폰에 **Expo Go** 앱
2. 코드 받기
   ```powershell
   git clone https://github.com/aneyna/flower.git
   cd flower
   git checkout frontend
   cd frontend
   npm install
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
    (tabs)/home.tsx     → 홈 (꽃 도감·아카이브는 실제 API)
    (tabs)/archive.tsx  → 아카이브   ┐
    (tabs)/scan.tsx     → QR 스캔    │ UI 확정 전 (Placeholder)
    (tabs)/ai.tsx       → AI 관리    │
    (tabs)/my.tsx       → 마이       ┘ (개발용 정보 표시 중)
    flowers/index.tsx   → 꽃 도감 전체 (실제 API)
    flowers/[id].tsx    → 꽃 상세 (실제 API)
  api/                  ← 백엔드 호출은 전부 여기
    client.ts           → 주소, X-User-Id 헤더, 에러 처리, 20초 제한
    index.ts            → getFlowers() 같은 함수 모음 (새 API는 여기에 추가)
    types.ts            → 응답 타입
  components/           ← 여러 화면에서 같이 쓰는 부품
    ui/                 → Button, TextField, NavBar, Screen, Placeholder
  hooks/use-api.ts      ← 화면에서 API 부를 때: loading / error / reload 처리
  lib/user-id.ts        ← 처음 실행 때 UUID 만들어 저장
  global.css
tailwind.config.js      ← 피그마 색상·글자 크기
```

## 약속

- **로그인은 페이크.** 아이디·비밀번호를 서버로 보내지 않음. 사용자 구분은 `lib/user-id.ts`의 UUID → `X-User-Id` 헤더.
- **색은 피그마 변수 이름으로.** `bg-primary`, `text-ink`, `text-muted`, `border-line` … (`tailwind.config.js` 참고). `#D9475C` 직접 쓰지 않기.
- **API 주소는 `.env`.** 로컬 백엔드로 테스트할 땐 `.env.local`을 만들어 `EXPO_PUBLIC_API_URL=http://<내 PC IP>:8000` (커밋 안 됨).
- **새 라이브러리는 `npx expo install 패키지명`** 으로 설치 (`npm install` 말고). SDK에 맞는 버전으로 깔아줌.
- **UI 확정 전 화면**은 `<Placeholder>`로 자리만 잡아둠. 실제 화면 만들 때 지우고 작업.
- 작업은 `frontend` 브랜치에서 각자 기능 브랜치(`fe/login` 등)를 따서 하고, 끝나면 `frontend`로 PR.

## 아직 할 것

- [ ] 폰트: 피그마는 Noto Sans KR → `npx expo install @expo-google-fonts/noto-sans-kr expo-font`
- [ ] 꽃다발 일러스트 고해상도로 교체 (`assets/images/bouquet.png`, 지금은 피그마 1x 캡처)
- [ ] 꽃 사진/일러스트 (지금은 이모지)
- [ ] 앱 아이콘
- [ ] QR 스캔: `npx expo install expo-camera`
