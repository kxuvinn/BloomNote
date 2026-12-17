# 🌷 BloomNote

**꽃다발에 붙은 QR 하나로 시작하는 디지털 플라워 카드 · 꽃 관리 앱**

<br>

## 📌 소개

꽃을 선물받으면 카드는 버려지고, 꽃은 며칠 만에 시들어 버립니다.
BloomNote는 꽃집이 꽃다발에 QR을 붙여 주면, 받는 사람이 QR을 찍어 보낸 사람의 메시지 카드를 열어 보고, 꽃의 하루하루를 기록하고, AI에게 꽃 관리 방법을 물어볼 수 있는 앱입니다.

<br>

## ✨ 주요 기능

| 기능 | 설명 |
| --- | --- |
| QR 플라워 카드 | 꽃집이 꽃다발을 등록하면 QR이 발급되고, 받는 사람이 QR을 찍으면 메시지 카드가 열림 |
| 꽃 인식 | 사진을 찍으면 꽃 10종 중 어떤 꽃인지 인식 |
| 꽃 기록 · 아카이브 | 꽃 사진과 메모를 날짜별로 남기고 모아 보기 |
| AI 꽃 관리 챗봇 | 꽃 관리 문서를 근거로 답하는 RAG 챗봇, 답변 출처 표시 |
| 꽃 도감 | 꽃별 특징 · 꽃말 · 관리법 |
| 꽃집 관리 | 꽃집 등록, 꽃다발 등록, QR 라벨 출력 |

<br>

## 🛠 기술 스택

| 영역 | 기술 |
| --- | --- |
| 앱 | React Native · Expo (Expo Router) · TypeScript · NativeWind |
| 백엔드 | FastAPI · Azure PostgreSQL · Azure Blob Storage · Azure App Service |
| AI | Azure Custom Vision · ResNet50 · Azure OpenAI · Azure AI Search (RAG) |

<br>

## 📁 폴더 구조

```
BloomNote/
├── frontend/   # React Native + Expo 앱
├── backend/    # FastAPI 서버
├── ai/
│   ├── vision/ # 꽃 이미지 분류
│   └── rag/    # 꽃 문서 · RAG 챗봇
└── shared/     # OpenAPI 명세 (앱 타입 자동 생성)
```

<br>

## ▶️ 실행

```bash
cd frontend
npm install
cp .env.example .env
npx expo start
```

백엔드 실행 방법은 [`backend/README.md`](backend/README.md)를 참고하세요.
