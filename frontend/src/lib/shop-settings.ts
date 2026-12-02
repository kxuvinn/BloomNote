import AsyncStorage from '@react-native-async-storage/async-storage';

// 피그마 F-04 매장 관리의 수정 가능한 값. 서버에 매장 수정 API가 없어서 이 폰에만 저장한다.
// (매장명 · 주소 · 사업자번호는 서버 값 그대로, 연락처는 비어 있으면 서버 값을 쓴다)
const KEY = 'bloomnote.shopSettings';

export type LabelSize = '소형' | '중형' | '대형';
export const LABEL_SIZES: LabelSize[] = ['소형', '중형', '대형'];

export type ShopSettings = {
  /** 고친 연락처 (null이면 서버에 등록한 값) */
  phone: string | null;
  /** 영업 시간 (예: 10:00 – 20:00) */
  hours: string;
  /** QR 라벨 인쇄 크기 */
  labelSize: LabelSize;
  /** 라벨에 매장명 표시 */
  showShopName: boolean;
};

export const DEFAULT_SETTINGS: ShopSettings = {
  phone: null,
  hours: '',
  labelSize: '중형',
  showShopName: true,
};

export async function loadShopSettings(): Promise<ShopSettings> {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveShopSettings(settings: ShopSettings) {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}
