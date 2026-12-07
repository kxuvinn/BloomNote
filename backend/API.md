# BloomNote API 안내 (프론트용)

- **서버:** `https://bloomnote-api-smu1-d2bbcxf3cfeqa6gk.koreacentral-01.azurewebsites.net`
- **직접 눌러보기:** 위 주소 뒤에 `/docs`
- **상태 확인:** `GET /health`
- AI(챗봇·이미지 인식·관리법)는 지금 **가짜(mock) 응답**입니다.

## 꼭 먼저 읽기

1. **로그인 없음.** 앱 최초 실행 때 UUID를 만들어 저장하고, 요청마다 `X-User-Id` 헤더에 넣습니다. 새로 만들면 다른 사용자가 되어 기록이 안 보입니다.
2. **이미지 경로는 앞부분이 없습니다.** `photo_url`, `image_url`이 `/`로 시작하면 서버 주소를 붙이세요.
3. **QR의 주소(`url`)는 화면이 아니라 JSON을 돌려줍니다.** 앱에서 QR을 스캔해 마지막 경로(`access_token`)를 꺼내고, `GET /cards/{access_token}`으로 카드 화면을 그리세요.
4. 목록은 항상 `{ "items": [...], "total": 0 }`, 에러는 항상 `{ "error_code": "...", "message": "..." }`입니다. `message`는 화면에 그대로 보여줄 수 있는 한글입니다(입력값 오류는 일부 영어).

## 기본 호출 예시 (React Native / Expo)

프론트 프로젝트의 `.env`에 서버 주소를 넣습니다(끝에 `/` 없이). 바꾼 뒤에는 `npx expo start`를 다시 실행하세요.

```
EXPO_PUBLIC_API_URL=https://bloomnote-api-smu1-d2bbcxf3cfeqa6gk.koreacentral-01.azurewebsites.net
```

```ts
const BASE = process.env.EXPO_PUBLIC_API_URL;

async function api(path: string, userId: string, init: RequestInit = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { "X-User-Id": userId, ...(init.headers ?? {}) },
  });
  if (res.status === 204) return null;
  const body = await res.json();
  if (!res.ok) throw body; // { error_code, message }
  return body;
}

// JSON 보내기
api("/shops", userId, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name, business_number, address, phone }),
});

// 사진 보내기: Content-Type은 직접 넣지 않습니다
const form = new FormData();
form.append("photo", { uri, name: "photo.jpg", type: "image/jpeg" } as any);
form.append("flower_ids", "rose");
form.append("flower_ids", "tulip");
api("/bouquets", userId, { method: "POST", body: form });
```

사진은 **jpg/png만, 10MB 이하**입니다. 아이폰의 HEIC 사진은 jpg로 변환해서 보내야 합니다.

### 사용자 ID 만들기와 QR 스캔

```ts
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

export async function getUserId() {
  let id = await SecureStore.getItemAsync("userId");
  if (!id) {
    id = Crypto.randomUUID();
    await SecureStore.setItemAsync("userId", id);
  }
  return id;
}

// expo-camera의 onBarcodeScanned에서 받은 data(QR 주소)로 카드 조회
const token = data.split("/cards/")[1];
const card = await api(`/cards/${token}`, await getUserId());
```

이미지는 `<Image source={{ uri: BASE + card.photo_url }} />`처럼 씁니다(`photo_url`이 `/`로 시작할 때).

(예시 코드는 앱에서 실행해 확인하지 않았습니다.)

## 엔드포인트

`헤더` 열이 ○이면 `X-User-Id`가 필요합니다. `사장님`은 매장 등록을 한 사용자만 됩니다.

### 사장님 등록

| 요청 | 헤더 | 보내는 값 | 응답 |
|---|---|---|---|
| `POST /shops` | ○ | `name`, `business_number`(숫자 10자리, `-` 허용), `address`, `phone` | Shop (201) |
| `GET /shops/me` | ○ | | Shop. 미등록이면 404 → 일반 사용자 화면 |

### 꽃 정보

| 요청 | 헤더 | 보내는 값 | 응답 |
|---|---|---|---|
| `GET /flowers` | | `?q=` (선택) | 목록 of Flower |
| `GET /flowers/{flower_id}` | | | Flower |

현재 `flower_id`: `daisy`, `dandelion`, `rose`, `sunflower`, `tulip`

### 꽃다발 (사장님)

| 요청 | 보내는 값 | 응답 |
|---|---|---|
| `POST /bouquets` | multipart: `photo`(필수), `flower_ids`(선택, 여러 번) | Bouquet (201) |
| `GET /bouquets` | | 목록 of Bouquet (최신순) |
| `GET /bouquets/{bouquet_id}` | | Bouquet |
| `PATCH /bouquets/{bouquet_id}` | `{ "flower_ids": ["rose"] }` | Bouquet |
| `POST /bouquets/{bouquet_id}/message` | `{ "content": "200자 이내" }` | Bouquet |
| `POST /bouquets/{bouquet_id}/approve` | | Bouquet. 꽃이 하나 이상 필요 |
| `POST /bouquets/{bouquet_id}/qr` | | `{ access_token, url, image_url }`. 승인 후에만. 다시 불러도 같은 QR |

순서: **등록 → (메시지) → 승인 → QR 발급**. 승인 후 꽃을 수정해도 QR은 그대로입니다.

### 카드 (누구나)

| 요청 | 응답 |
|---|---|
| `GET /cards/{access_token}` | Card |
| `GET /cards/{access_token}/qr.png` | QR 이미지(PNG) |

### 개인 기록 (모두 헤더 필요)

| 요청 | 보내는 값 | 응답 |
|---|---|---|
| `POST /records` | `access_token`, `title`(필수), `giver_name`, `received_date`(`YYYY-MM-DD`), `reason`, `memo` | Record (201) |
| `POST /records/direct` | QR 없이 기록: `flower_ids`(1~20개, 필수), `title`(필수), `giver_name`, `received_date`, `reason`, `memo`. 받은 사람만 보는 개인 꽃다발을 만들어 연결하며, 꽃집 목록·QR과 섞이지 않는다. 사진은 `POST /records/{id}/images`로 | Record (201) |
| `GET /records` | `?q=`, `?sort=latest\|oldest` | 목록 of Record |
| `GET /records/{record_id}` | | Record |
| `PATCH /records/{record_id}` | 바꿀 항목만 | Record |
| `DELETE /records/{record_id}` | | 내용 없음 (204) |
| `POST /records/{record_id}/images` | multipart: `image` | `{ image_id, image_url }` (201) |
| `GET /records/{record_id}/care` | | `{ care, sources }` |
| `GET /records/{record_id}/schedule` | | 목록 of `{ schedule_id, care_date, care_item }` |
| `POST /records/{record_id}/status` | `condition`: `good`/`wilting`/`withered`, `memo`(선택) | 상태 1건 (201) |

- **같은 꽃다발을 여러 번 등록할 수 있습니다.** 등록 버튼 연타를 앱에서 막아주세요.
- 관리 일정은 임시 고정값(수령일 1·2·3·5·7일 후)입니다. 완료 체크 저장 API는 없습니다.

### AI

| 요청 | 헤더 | 보내는 값 | 응답 |
|---|---|---|---|
| `POST /chat` | ○ | `message`, `record_id`(선택), `flower_ids`(선택) | `{ answer, resolved_flower_ids, sources, needs_clarification }` |
| `POST /vision/predict` | ○ | `{ "image_url": "..." }` | `{ predicted_flower_id, confidence, candidates }` |
| `POST /recommendations` | | `occasion`, `relationship`(선택) | 목록 of Flower + `reason` |

**사진 파일로 인식하기 (실제 모델):** `POST /vision/predict/upload`, 헤더 `X-User-Id`, multipart 필드 `image`. 응답은 `/vision/predict`와 같은 모양입니다.

```ts
import { File } from "expo-file-system";

const form = new FormData();
form.append("image", new File(uri) as any); // 카메라·갤러리에서 받은 uri
const result = await api("/vision/predict/upload", userId, { method: "POST", body: form });
```

- 휴대폰 안의 파일 경로(`file://...`)를 `image_url`로 보내면 서버가 사진을 열 수 없습니다. 위 방식을 쓰세요. 기존 `/vision/predict`는 가짜 응답입니다.
- 모델은 10종을 구분하지만 후보에는 DB에 있는 5종만 나옵니다. 모델의 1등이 5종이 아니면 `predicted_flower_id`는 `null`입니다.
- `predicted_flower_id`는 신뢰도 0.6 미만이면 `null`입니다 → 직접 선택하게 해주세요.
- `occasion`: `생일`, `졸업`, `기념일`, `위로`, `감사`. 다른 값은 기본 추천이 나옵니다. `relationship`은 아직 결과에 반영되지 않습니다.
- 채팅 제한은 RAG 전체 25초, 백엔드 HTTP 전체 30초, 앱 채팅 35초입니다. 다른 API의 기본 제한은 그대로입니다.
- 채팅 시간 초과는 `504 AI_TIMEOUT`, 다른 AI 실패는 `503 AI_UNAVAILABLE`이며 기존 `{ error_code, message }` 형식을 유지합니다.
- `record_id`가 있으면 백엔드가 인증·소유권을 확인한 기록의 받은 날짜·제목을 RAG에 전달합니다. 클라이언트가 이 값을 지정하지 않습니다. history는 아직 전달하지 않습니다.
- 새 RAG 출처는 `{ "title": "자료 제목", "publisher": "기관명", "url": "https://..." }`입니다. `ChatOut`·`CareOut`은 기존 문자열·mock과 기관명 없는 기존 객체도 허용합니다. 기관명 누락은 빈 문자열입니다. 저장 JSON을 일괄 변환하지 않습니다.
- 인용이 있으면 해당 자료만 본문 번호 순서로 반환합니다. 인용이 없으면 생성에 전달된 검색 청크 순서의 중복 없는 참고 자료 최대 3개입니다. 자료 없음 안내는 빈 배열입니다. 5개는 생성 목표이며, 유효 인용이 더 많으면 번호 대응을 위해 모두 반환하고 내부 로그에 개수를 남깁니다. 목록은 문장별 근거 검증 결과를 뜻하지 않습니다.

## 응답 모양

```jsonc
// Shop
{ "shop_id": "", "name": "", "business_number": "1234567890", "address": "", "phone": "", "is_seller": true }

// Flower
{ "flower_id": "rose", "name": "장미", "name_en": "Rose", "meaning": "사랑, 애정",
  "meaning_by_color": { "red": "열정적인 사랑" }, "features": "", "care_info": "", "source": "" }

// Bouquet (Card는 여기서 status만 빠짐)
{ "bouquet_id": "", "photo_url": "/uploads/xxx.jpg", "status": "draft",   // draft | approved
  "created_at": "2026-11-25T01:00:00Z", "flowers": [ /* Flower */ ],
  "message": null, "care_guide": null, "access_token": null }

// Record
{ "record_id": "", "bouquet_id": "", "title": "", "giver_name": null, "received_date": "2026-11-25",
  "reason": null, "memo": null, "created_at": "", "flowers": [ /* Flower */ ],
  "images": [ { "image_id": "", "image_url": "" } ],
  "statuses": [ { "status_id": "", "condition": "good", "memo": null, "recorded_at": "" } ] }
```

Record에는 꽃다발 사진과 선물 메시지가 없습니다. 아카이브 상세에 필요하면 알려주세요.

## 에러 코드

| 상태 | `error_code` | 상황 |
|---|---|---|
| 400 | `INVALID_REQUEST` | 입력값 오류, `X-User-Id` 없음, jpg/png 아님 |
| 403 | `FORBIDDEN` | 남의 데이터, 사장님 등록 안 함 |
| 404 | `NOT_FOUND` | 대상 없음 |
| 409 | `ALREADY_REGISTERED` | 매장 중복 등록 |
| 409 | `NO_FLOWERS` | 꽃 없이 승인 |
| 409 | `NOT_APPROVED` | 승인 전 QR 발급 |
| 413 | `FILE_TOO_LARGE` | 10MB 초과 |
| 503 | `AI_UNAVAILABLE` | AI 응답 실패 |
| 504 | `AI_TIMEOUT` | 채팅 AI 응답 시간 초과 |

## 정해야 할 것

- [ ] 앱 없이 휴대폰 카메라로 QR을 찍어도 카드가 보여야 하는지 (필요하면 카드 웹페이지를 따로 만들어야 함)
- [ ] 추천 화면의 선택지(목적·관계·색상·분위기)
- [ ] 필드 이름이나 추가로 필요한 값

로그인이 없는 데모용 서버이니 **실제 개인정보는 넣지 마세요.**
