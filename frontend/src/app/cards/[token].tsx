import { useLocalSearchParams } from 'expo-router';

import { getCard, getFlowers, getRecords, type Flower } from '@/api';
import { FlowerCardScreen, toCardView, type CardView } from '@/components/flower-card-screen';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { findExample, isExampleId } from '@/lib/examples';

async function loadCard(token: string): Promise<CardView> {
  if (isExampleId(token)) {
    // 시연용 카드: 꽃 정보만 서버 꽃 도감에서 가져온다
    const ex = findExample(token);
    if (!ex) throw new Error('카드를 찾을 수 없어요.');
    const all = (await getFlowers()).items;
    return {
      title: ex.title,
      sub: `From. ${ex.giver}`,
      date: ex.date,
      flowers: ex.flowerIds.map((id) => all.find((f) => f.flower_id === id)).filter((f): f is Flower => !!f),
      message: ex.message ?? null,
      photo: ex.photos?.[0],
      example: true,
      record: { giver: ex.giver, date: ex.date, reason: ex.reason, memo: ex.memo ?? null, photos: ex.photos ?? [] },
    };
  }

  const [card, records] = await Promise.all([getCard(token), getRecords()]);
  // 같은 꽃다발을 기록한 게 있으면 가장 최근 것
  const mine = records.items.find((r) => r.bouquet_id === card.bouquet_id);
  return toCardView({ card, record: mine });
}

/**
 * 피그마 B-05 디지털 플라워 카드 (GET /cards/{access_token}, 또는 /cards/example-… 시연용)
 * QR을 찍으면 여기로 온다. 화면은 components/flower-card-screen.tsx (아카이브의 내 기록과 같은 화면)
 */
export default function FlowerCard() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { data, loading, error, reload } = useApi(() => loadCard(token), [token]);
  // 기록 수정 화면에서 돌아오면 바뀐 내용으로 (다시 불러오는 동안 화면은 그대로 둔다)
  useReloadOnFocus(reload);

  return (
    <FlowerCardScreen
      card={data}
      loading={loading}
      error={error}
      reload={reload}
      token={isExampleId(token) ? undefined : token}
      // 삭제하면 이 카드는 다시 "기록 전" 상태로
      onDeleted={reload}
    />
  );
}
