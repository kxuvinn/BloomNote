// API 응답 · 요청 타입.
// 실제 정의는 shared/openapi.json(백엔드 코드에서 자동 생성) → schema.d.ts(npm run gen:api)에 있고,
// 여기서는 화면 코드가 쓰는 짧은 이름만 붙인다. 백엔드가 바뀌면 `npm run gen:api` 후 타입 오류가 나는 곳을 고친다.
// schema.d.ts는 손으로 고치지 않는다.
import type { components } from './schema';
import type { ChatSource } from '@/lib/chat-sources';

type S = components['schemas'];

/** 서버 꽃 데이터의 flower_id (꽃 목록이 바뀌면 여기도 맞추기) */
export type FlowerId = 'daisy' | 'dandelion' | 'rose' | 'sunflower' | 'tulip';

export type Flower = S['FlowerOut'];
export type FlowerRecord = S['RecordOut'];
export type RecordImage = S['RecordImageOut'];
/** POST /records 보낼 값 */
export type RecordInput = S['RecordIn'];
/** POST /records/direct — QR 없이 꽃 종류를 골라 기록 */
export type DirectRecordInput = S['DirectRecordIn'];
/** PATCH /records/{id} 보낼 값 */
export type RecordPatch = S['RecordPatch'];

/** 사장님 매장 (GET /shops/me) */
export type Shop = S['ShopOut'];
export type ShopInput = S['ShopIn'];

/** 사장님이 등록한 꽃다발 */
export type Bouquet = S['BouquetOut'];
export type BouquetPatch = S['BouquetPatch'];
/** QR로 여는 디지털 플라워 카드 (Bouquet에서 status만 빠짐) */
export type Card = S['CardOut'];
/** POST /bouquets/{id}/qr */
export type QrIssue = S['QrOut'];

/** POST /chat — sources: 지금은 "[1] 기관 · 제목 | URL" 문자열, 이후 { title, publisher, url } 객체. 필드가 빠져도 src/lib/chat-sources.ts가 처리 */
export type ChatAnswer = Omit<S['ChatOut'], 'sources'> & { sources: ChatSource[] };
export type ChatInput = S['ChatIn'];
/** POST /vision/predict — predicted_flower_ids: 사진에 있다고 판단한 꽃 전부, predicted_flower_id: 1송이 (없으면 null) */
export type FlowerPrediction = S['PredictOut'];

/** 모든 목록 응답: { items, total } */
export interface ListResponse<T> {
  items: T[];
  total: number;
}

/** 모든 에러 응답: { error_code, message } */
export type ApiErrorBody = S['ErrorOut'];
