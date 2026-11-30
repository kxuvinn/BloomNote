import { getUserId } from '@/lib/user-id';

import type { ApiErrorBody } from './types';

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ??
  'https://bloomnote-api-smu1-d2bbcxf3cfeqa6gk.koreacentral-01.azurewebsites.net'
).replace(/\/$/, '');

/** 백엔드가 { error_code, message }로 돌려준 에러 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** "/uploads/abc.jpg" 같은 상대 경로를 전체 주소로 바꿔준다 */
export function toAbsoluteUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  return path.startsWith('http') ? path : `${API_URL}${path}`;
}

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown; // 객체면 JSON, FormData면 그대로(사진 업로드)
  query?: Record<string, string | number | undefined>;
  /** 이 시간(ms) 넘게 응답이 없으면 실패 처리 (기본 20초) */
  timeoutMs?: number;
};

/**
 * 모든 API 호출은 이걸로.
 * - X-User-Id 헤더를 자동으로 붙인다 (/flowers 같은 공개 API에 붙어도 문제없음)
 * - 20초(timeoutMs) 넘게 응답이 없으면 실패 처리
 */
export async function api<T>(path: string, { method = 'GET', body, query, timeoutMs = 20_000 }: Options = {}): Promise<T> {
  const params = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== '') params.append(k, String(v));
  });
  const qs = params.toString();
  const url = `${API_URL}${path}${qs ? `?${qs}` : ''}`;

  const headers: Record<string, string> = { 'X-User-Id': await getUserId() };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body; // Content-Type은 fetch가 알아서 넣음
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, { method, headers, body: payload, signal: controller.signal });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // 응답이 왔는데 JSON이 아니면(서버 500 등) "연결 실패"가 아니라 서버 오류로 알려준다
      throw new ApiError(res.status, 'INVALID_RESPONSE', `서버 오류가 발생했어요. (HTTP ${res.status})`);
    }

    if (!res.ok) {
      const err = data as Partial<ApiErrorBody> | null;
      throw new ApiError(res.status, err?.error_code ?? 'UNKNOWN', err?.message ?? `요청에 실패했어요. (HTTP ${res.status})`);
    }
    return data as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof Error && e.name === 'AbortError') {
      throw new ApiError(0, 'TIMEOUT', '서버 응답이 너무 늦어요. 잠시 후 다시 시도해 주세요.');
    }
    throw new ApiError(0, 'NETWORK', '서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.');
  } finally {
    clearTimeout(timer);
  }
}
