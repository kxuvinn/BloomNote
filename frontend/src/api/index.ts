// 화면에서는 이 파일의 함수만 가져다 쓰기: import { getFlowers } from '@/api';
// 새 API가 필요하면 여기에 함수 하나씩 추가 (노션 "API 연동 안내사항" 참고)
import { api } from './client';
import type { Flower, FlowerRecord, ListResponse } from './types';

export { ApiError, API_URL, toAbsoluteUrl } from './client';
export type * from './types';

// ── 꽃 도감 (헤더 없이도 됨) ──
export const getFlowers = (q?: string) => api<ListResponse<Flower>>('/flowers', { query: { q } });
export const getFlower = (flowerId: string) => api<Flower>(`/flowers/${flowerId}`);

// ── 수령자: 내 꽃다발 기록 ──
export const getRecords = (opts: { q?: string; sort?: 'latest' | 'oldest' } = {}) =>
  api<ListResponse<FlowerRecord>>('/records', { query: opts });
export const getRecord = (recordId: string) => api<FlowerRecord>(`/records/${recordId}`);

// ── 서버 상태 확인 ──
export const getHealth = () => api<{ status: string; use_mock: boolean }>('/health');
