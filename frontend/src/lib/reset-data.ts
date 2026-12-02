import { deleteRecord, getRecords } from '@/api';

import { clearAiHistory } from './ai-history';
import { deleteAllExamples } from './example-store';

/**
 * 마이페이지 "기록 · 질문 내역 모두 지우기"
 * - 서버에 저장된 내 꽃다발 기록 전부 (DELETE /records/{id})
 * - 시연용 꽃다발 4개 (이 폰에서 숨김)
 * - AI 질문 내역 (이 폰에 저장된 것)
 * 꽃집 · QR 발급 내역, 이름 같은 설정은 그대로 둔다.
 */
export async function resetMyData() {
  const { items } = await getRecords();
  await Promise.all(items.map((r) => deleteRecord(r.record_id)));
  await Promise.all([deleteAllExamples(), clearAiHistory()]);
}
