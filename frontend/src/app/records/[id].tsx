import { useLocalSearchParams } from 'expo-router';

import { getCard, getRecord } from '@/api';
import { FlowerCardScreen, toCardView, type CardView } from '@/components/flower-card-screen';
import { goBack } from '@/components/ui/nav-bar';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { findRecordCard } from '@/lib/record-cards';

async function loadRecordCard(id: string): Promise<CardView> {
  const [record, token] = await Promise.all([getRecord(id), findRecordCard(id)]);
  // 이 폰에서 QR로 만든 기록이면 판매자 사진 · 메시지도 같이 (카드를 못 불러와도 기록은 보여준다)
  const card = token ? await getCard(token).catch(() => null) : null;
  return toCardView({ card, record });
}

/**
 * 아카이브에서 연 내 꽃다발 (GET /records/{id})
 * QR로 연 플라워 카드와 같은 화면: [플라워 카드 | 내 기록] 탭 + ⋯(수정 · 삭제) + AI에게 물어보기
 */
export default function RecordDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error, reload } = useApi(() => loadRecordCard(id), [id]);
  // 기록 수정 화면에서 돌아오면 바뀐 내용으로
  useReloadOnFocus(reload);

  return <FlowerCardScreen card={data} loading={loading} error={error} reload={reload} onDeleted={goBack} />;
}
