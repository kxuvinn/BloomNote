import { useLocalSearchParams } from 'expo-router';

import { getRecord } from '@/api';
import { FlowerCardScreen, toCardView } from '@/components/flower-card-screen';
import { goBack } from '@/components/ui/nav-bar';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';

/**
 * 아카이브에서 연 내 꽃다발 (GET /records/{id})
 * QR로 연 플라워 카드와 같은 화면: 카드(사진 · 이유 · 이름 · 날짜 · 선물한 사람 · 메모) + ⋯(수정 · 삭제) + AI에게 물어보기
 */
export default function RecordDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error, reload } = useApi(async () => toCardView({ record: await getRecord(id) }), [id]);
  // 기록 수정 화면에서 돌아오면 바뀐 내용으로
  useReloadOnFocus(reload);

  return <FlowerCardScreen card={data} loading={loading} error={error} reload={reload} onDeleted={goBack} />;
}
