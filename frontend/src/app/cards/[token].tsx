import { useLocalSearchParams } from 'expo-router';

import { getCard, getFlowers, getRecords, type Flower } from '@/api';
import { FlowerCardScreen, toCardView, type CardView } from '@/components/flower-card-screen';
import { goBack } from '@/components/ui/nav-bar';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { getExample } from '@/lib/example-store';
import { isExampleId } from '@/lib/examples';

async function loadCard(token: string): Promise<CardView> {
  if (isExampleId(token)) {
    // 시연용 카드: 꽃 정보만 서버 꽃 도감에서 가져온다 (⋯ 메뉴로 수정한 내용 반영, 삭제했으면 없음)
    const ex = await getExample(token);
    if (!ex) throw new Error('삭제된 카드예요.');
    const all = (await getFlowers()).items;
    return {
      title: ex.title,
      sub: `From. ${ex.giver}`,
      date: ex.date,
      flowers: ex.flowerIds.map((id) => all.find((f) => f.flower_id === id)).filter((f): f is Flower => !!f),
      photos: ex.photos ?? [],
      example: true,
      exampleId: token,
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
      // QR을 찍어서 열면 "내 기록" 탭부터 (기록 전이면 바로 입력 폼)
      initialTab={isExampleId(token) ? '플라워 카드' : '내 기록'}
      // 내 기록 삭제: 이 카드는 다시 "기록 전" 상태로 / 시연용 카드 삭제: 카드가 없어지니 뒤로
      onDeleted={isExampleId(token) ? goBack : reload}
    />
  );
}
