// 백엔드(backend 브랜치 app/schemas.py) 응답 모양을 그대로 옮긴 타입

export type FlowerId = 'daisy' | 'dandelion' | 'rose' | 'sunflower' | 'tulip';

export interface Flower {
  flower_id: FlowerId | string;
  name: string;
  name_en: string;
  meaning: string; // 예) "사랑, 애정"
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
  images: RecordImage[];
  statuses: {
    status_id: string;
    condition: 'good' | 'wilting' | 'withered';
    memo: string | null;
    recorded_at: string;
  }[];
}

export interface RecordImage {
  image_id: string;
  image_url: string; // "/uploads/..." → toAbsoluteUrl()로 바꿔 쓰기
}

/** POST /records 보낼 값 */
export interface RecordInput {
  access_token: string;
  title: string;
  giver_name?: string | null;
  received_date?: string | null; // YYYY-MM-DD
  reason?: string | null;
  memo?: string | null;
}

/** 사장님 매장 (GET /shops/me) */
export interface Shop {
  shop_id: string;
  name: string;
  business_number: string;
  address: string;
  phone: string;
  is_seller: boolean;
}

export interface ShopInput {
  name: string;
  business_number: string; // 숫자 10자리 ('-' 있어도 됨)
  address: string;
  phone: string;
}

/** 사장님이 등록한 꽃다발 */
export interface Bouquet {
  bouquet_id: string;
  photo_url: string;
  status: 'draft' | 'approved';
  created_at: string;
  flowers: Flower[];
  message: string | null;
  care_guide: string | null;
  access_token: string | null;
}

/** QR로 여는 디지털 플라워 카드 (Bouquet에서 status만 빠짐) */
export type Card = Omit<Bouquet, 'status'>;

/** POST /bouquets/{id}/qr */
export interface QrIssue {
  access_token: string;
  url: string;
  image_url: string; // "/cards/{token}/qr.png"
}

/** POST /chat */
export interface ChatAnswer {
  answer: string;
  resolved_flower_ids: string[];
  sources: string[];
  needs_clarification: boolean;
}

/** POST /vision/predict — 신뢰도 0.6 미만이면 predicted_flower_id가 null */
export interface FlowerPrediction {
  predicted_flower_id: string | null;
  confidence: number; // 0~1
  candidates: { flower_id: string; confidence: number }[];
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
