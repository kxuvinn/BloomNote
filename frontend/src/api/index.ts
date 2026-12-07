// 화면에서는 이 파일의 함수만 가져다 쓰기: import { getFlowers } from '@/api';
// 새 API가 필요하면 여기에 함수 하나씩 추가 (노션 "API 연동 안내사항" 참고)
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { api, ApiError } from './client';
import type {
  Bouquet,
  Card,
  ChatAnswer,
  ChatInput,
  Flower,
  FlowerPrediction,
  FlowerRecord,
  ListResponse,
  QrIssue,
  RecordImage,
  RecordInput,
  DirectRecordInput,
  RecordPatch,
  Shop,
  ShopInput,
} from './types';

export { ApiError, API_URL, toAbsoluteUrl } from './client';
export type * from './types';

/** 폰 사진을 FormData에 넣을 수 있는 모양으로 (서버는 jpg/png만 받음) */
export type LocalPhoto = { uri: string; mimeType?: string };

function appendPhoto(form: FormData, field: string, photo: LocalPhoto) {
  // Expo SDK 58의 fetch(expo/fetch)는 예전 RN 방식 { uri, name, type } 파일을 보내지 못하고
  // 요청 전에 에러를 낸다("서버에 연결할 수 없어요"로 보임). expo-file-system의 File로 넣어야 한다.
  form.append(field, new File(photo.uri));
}

// ── 꽃 도감 (헤더 없이도 됨) ──
export const getFlowers = (q?: string) => api<ListResponse<Flower>>('/flowers', { query: { q } });
export const getFlower = (flowerId: string) => api<Flower>(`/flowers/${flowerId}`);

// ── 플라워 카드 (QR) ──
export const getCard = (accessToken: string) => api<Card>(`/cards/${accessToken}`);
/** QR 이미지 주소 (Image에 바로 쓰기) */
export const cardQrPath = (accessToken: string) => `/cards/${accessToken}/qr.png`;

// ── 수령자: 내 꽃다발 기록 ──
export const getRecords = (opts: { q?: string; sort?: 'latest' | 'oldest' } = {}) =>
  api<ListResponse<FlowerRecord>>('/records', { query: opts });
export const getRecord = (recordId: string) => api<FlowerRecord>(`/records/${recordId}`);
export const createRecord = (body: RecordInput) => api<FlowerRecord>('/records', { method: 'POST', body });
/** QR 없이 기록 (AI 인식 결과 · 직접 고른 꽃). 서버가 이 기록 전용 개인 꽃다발을 만든다 */
export const createDirectRecord = (body: DirectRecordInput) =>
  api<FlowerRecord>('/records/direct', { method: 'POST', body });
export const deleteRecord = (recordId: string) => api<null>(`/records/${recordId}`, { method: 'DELETE' });
export const updateRecord = (recordId: string, body: RecordPatch) =>
  api<FlowerRecord>(`/records/${recordId}`, { method: 'PATCH', body });
export const addRecordImage = (recordId: string, photo: LocalPhoto) => {
  const form = new FormData();
  appendPhoto(form, 'image', photo);
  return api<RecordImage>(`/records/${recordId}/images`, { method: 'POST', body: form });
};

// ── AI ──
export const chat = (body: ChatInput) =>
  api<ChatAnswer>('/chat', { method: 'POST', body, timeoutMs: 35_000 });
/**
 * 사진으로 꽃 인식 (서버 안의 ResNet50 모델). 사진은 서버에 저장되지 않는다.
 * - 후보에는 DB에 있는 꽃만 나온다. predicted_flower_ids: 사진에 있다고 판단한 꽃 전부(없으면 [])
 * - predicted_flower_id: 가장 확실한 꽃 1송이 (없으면 null)
 */
export const predictFlower = async (photo: LocalPhoto) => {
  const form = new FormData();
  appendPhoto(form, 'image', await shrinkForAi(photo));
  // 서버가 쉬고 있다가 모델을 처음 불러올 때는 오래 걸릴 수 있어서 넉넉히 기다린다
  return api<FlowerPrediction>('/vision/predict/upload', { method: 'POST', body: form, timeoutMs: 60_000 });
};

/**
 * 인식용으로 사진을 작게 (폰 사진은 몇 MB라 올리는 데 오래 걸림. 모델은 어차피 224px로 줄여서 봄)
 * 줄이기에 실패하면 원본 그대로 보낸다
 */
async function shrinkForAi(photo: LocalPhoto): Promise<LocalPhoto> {
  try {
    const image = await ImageManipulator.manipulate(photo.uri).resize({ width: 1024 }).renderAsync();
    const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    return { uri: saved.uri, mimeType: 'image/jpeg' };
  } catch {
    return photo;
  }
}

// ── 사장님: 매장 ──
/** 내 매장. 등록 안 했으면 null (서버는 404) */
export const getMyShop = async (): Promise<Shop | null> => {
  try {
    return await api<Shop>('/shops/me');
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
};
export const registerShop = (body: ShopInput) => api<Shop>('/shops', { method: 'POST', body });

// ── 사장님: 꽃다발 등록 → 승인 → QR 발급 ──
export const getBouquets = () => api<ListResponse<Bouquet>>('/bouquets');
export const createBouquet = (photo: LocalPhoto, flowerIds: string[]) => {
  const form = new FormData();
  appendPhoto(form, 'photo', photo);
  flowerIds.forEach((id) => form.append('flower_ids', id));
  return api<Bouquet>('/bouquets', { method: 'POST', body: form });
};
export const approveBouquet = (bouquetId: string) =>
  api<Bouquet>(`/bouquets/${bouquetId}/approve`, { method: 'POST' });
export const issueQr = (bouquetId: string) => api<QrIssue>(`/bouquets/${bouquetId}/qr`, { method: 'POST' });

// ── 서버 상태 확인 ──
export const getHealth = () => api<{ status: string; use_mock: boolean }>('/health');
