// 백엔드(backend 브랜치 app/schemas.py) 응답 모양을 그대로 옮긴 타입

export type FlowerId = 'daisy' | 'dandelion' | 'rose' | 'sunflower' | 'tulip';

export interface Flower {
  flower_id: FlowerId | string;
  name: string;
  name_en: string;
  meaning: string;
  meaning_by_color: Record<string, string>; // 예) { red: '열정적인 사랑', white: '순결' }
  features: string;
  care_info: string;
  source: string;
}

export interface FlowerRecord {
  record_id: string;
  bouquet_id: string;
  title: string;
  giver_name: string | null;
  received_date: string | null; // YYYY-MM-DD
  reason: string | null;
  memo: string | null;
  created_at: string;
  flowers: Flower[];
  images: { image_id: string; image_url: string }[];
  statuses: {
    status_id: string;
    condition: 'good' | 'wilting' | 'withered';
    memo: string | null;
    recorded_at: string;
  }[];
}

/** 모든 목록 응답: { items, total } */
export interface ListResponse<T> {
  items: T[];
  total: number;
}

/** 모든 에러 응답: { error_code, message } */
export interface ApiErrorBody {
  error_code: string;
  message: string;
}
