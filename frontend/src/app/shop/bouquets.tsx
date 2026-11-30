import { router } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { cardQrPath, getBouquets, toAbsoluteUrl, type Bouquet } from '@/api';
import { FlowerBox } from '@/components/flower-art';
import { EmptyBox, ErrorBox, Loading } from '@/components/state-view';
import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { formatDate } from '@/lib/format';
import { printQrLabel } from '@/lib/print-qr';

/** 피그마 F-03 QR 발급 내역 (GET /bouquets, 날짜별로 묶음). 오른쪽 위 + → 꽃다발 등록 */
export default function BouquetHistory() {
  const { data, loading, error, reload } = useApi(() => getBouquets());
  useReloadOnFocus(reload);

  // 날짜별 그룹 (서버가 최신순으로 줌)
  const groups: { day: string; items: Bouquet[] }[] = [];
  for (const b of data?.items ?? []) {
    const day = b.created_at.slice(0, 10);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(b);
    else groups.push({ day, items: [b] });
  }

  return (
    <Screen>
      <NavBar
        title="QR 발급 내역"
        right={
          <Pressable hitSlop={8} onPress={() => router.push('/shop/new-bouquet')} className="active:opacity-60">
            <Icon name="plus" />
          </Pressable>
        }
      />
      <ScrollView contentContainerClassName="gap-4 px-6 pb-7 pt-3">
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorBox message={error} onRetry={reload} />
        ) : groups.length ? (
          groups.map((g) => (
            // 피그마: 흰 카드 + 얇은 테두리, 줄 사이 구분선
            <View key={g.day} className="rounded-card border border-line bg-surface px-4">
              {g.items.map((b, i) => (
                <Fragment key={b.bouquet_id}>
                  {i > 0 && <View className="h-px bg-line" />}
                  <QrItem bouquet={b} />
                </Fragment>
              ))}
            </View>
          ))
        ) : (
          <EmptyBox
            title="아직 발급한 QR이 없어요"
            description="꽃다발을 등록하고 QR을 발급해 보세요"
            action={{ title: '꽃다발 등록하기', onPress: () => router.push('/shop/new-bouquet') }}
          />
        )}
      </ScrollView>
    </Screen>
  );
}

/** 발급 번호: BN-YYMMDD-앞 4자리 (피그마 "BN-260214-0371" 모양) */
function qrCode(b: Bouquet) {
  const ymd = b.created_at.slice(2, 10).replaceAll('-', '');
  return `BN-${ymd}-${b.bouquet_id.replace(/-/g, '').slice(0, 4).toUpperCase()}`;
}

/** 피그마 QRItem: [꽃 그림] 꽃 이름 / 발급 번호 · 날짜  [인쇄] */
function QrItem({ bouquet }: { bouquet: Bouquet }) {
  const names = bouquet.flowers.map((f) => f.name).join(' · ');
  const token = bouquet.access_token;
  // 꽃이 하나면 그 꽃 그림, 여러 개면 꽃다발 그림
  const single = bouquet.flowers.length === 1 ? bouquet.flowers[0].flower_id : undefined;

  return (
    <View className="flex-row items-center gap-3 py-3.5">
      <FlowerBox flowerId={single} bouquet={!single} size={46} art={38} />
      <View className="flex-1 gap-0.5">
        <Text className="text-body font-medium text-ink" numberOfLines={1}>
          {names || '꽃 미선택'}
        </Text>
        <Text className="text-caption text-muted" numberOfLines={1}>
          {token ? qrCode(bouquet) : 'QR 미발급'} · {formatDate(bouquet.created_at, true)}
        </Text>
      </View>
      {token ? (
        <Pressable
          hitSlop={10}
          onPress={() => printQrLabel({ qrSrc: toAbsoluteUrl(cardQrPath(token))!, names })}
          className="active:opacity-60">
          <Icon name="printer" size={20} color="#8E8E8E" />
        </Pressable>
      ) : null}
    </View>
  );
}
