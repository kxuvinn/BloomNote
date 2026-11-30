import * as Print from 'expo-print';

import { getMyShop } from '@/api';

import { loadShopSettings, type LabelSize } from './shop-settings';

/** 라벨 크기별 QR 한 변 (cm) */
const QR_CM: Record<LabelSize, number> = { 소형: 3.5, 중형: 5, 대형: 7 };

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * QR 라벨 인쇄 (휴대폰 인쇄 창). 매장 관리의 라벨 크기 · 매장명 표시 설정을 따른다.
 * 인쇄 창에서 취소해도 에러로 오므로 따로 알리지 않는다.
 */
export async function printQrLabel({ qrSrc, names }: { qrSrc: string; names: string }) {
  const settings = await loadShopSettings();
  const shopName = settings.showShopName ? ((await getMyShop().catch(() => null))?.name ?? '') : '';
  const cm = QR_CM[settings.labelSize];
  const html = `<!doctype html><html><head><meta charset="utf-8" />
<style>
  body { font-family: -apple-system, 'Noto Sans KR', sans-serif; text-align: center; padding-top: 40px; color: #1A1A1A; }
  img { width: ${cm}cm; height: ${cm}cm; }
  h1 { font-size: ${Math.round(cm * 3.6)}px; margin: 14px 0 4px; }
  p { font-size: ${Math.round(cm * 2.4)}px; color: #8E8E8E; margin: 2px 0 0; }
</style></head><body>
  <img src="${esc(qrSrc)}" />
  <h1>${esc(names || '꽃다발')}</h1>
  <p>QR을 찍으면 디지털 플라워 카드가 열려요</p>
  ${shopName ? `<p>${esc(shopName)}</p>` : ''}
</body></html>`;
  try {
    await Print.printAsync({ html });
  } catch {
    // 취소
  }
}
