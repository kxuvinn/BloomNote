import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cardQrPath, getBouquets, toAbsoluteUrl, type Bouquet } from '@/api';
import { FlowerBox } from '@/components/flower-art';
import { Divider } from '@/components/flower-tile';
import { EmptyBox, ErrorBox, Loading } from '@/components/state-view';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { formatDate } from '@/lib/format';

/** 피그마 F-03 QR 발급 내역 (GET /bouquets, 날짜별로 묶음) */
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
      <ScrollView contentContainerClassName="gap-4 px-6 pb-7 pt-2">
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorBox message={error} onRetry={reload} />
        ) : groups.length ? (
          groups.map((g) => (
            <View key={g.day} className="gap-3 rounded-card bg-surface-alt px-4 py-3.5">
              {g.items.map((b, i) => (
                <Fragment key={b.bouquet_id}>
                  {i > 0 && <Divider />}
                  <QrItem bouquet={b} />
                </Fragment>
              ))}
            </View>
          ))
        ) : (
          <EmptyBox title="아직 등록한 꽃다발이 없어요" description="꽃다발을 등록하고 QR을 발급해 보세요" />
        )}
      </ScrollView>
    </Screen>
  );
}

function QrItem({ bouquet }: { bouquet: Bouquet }) {
  const photo = toAbsoluteUrl(bouquet.photo_url);
  const first = bouquet.flowers[0]?.flower_id;
  const names = bouquet.flowers.map((f) => f.name);
  const title = names.join(' · ');
  const token = bouquet.access_token;
  const state = token ? 'QR 발급됨' : bouquet.status === 'approved' ? '승인됨 · QR 미발급' : '임시 저장';

  return (
    <View className="flex-row items-center gap-3">
      {photo ? (
        <Image source={{ uri: photo }} style={{ width: 46, height: 46, borderRadius: 14 }} contentFit="cover" />
      ) : (
        <FlowerBox flowerId={first} size={46} art={38} />
      )}
      <View className="flex-1 gap-0.5">
        <Text className="text-body font-medium text-ink" numberOfLines={1}>
          {title || '꽃 미선택'}
        </Text>
        <Text className="text-caption text-muted" numberOfLines={1}>
          {state} · {formatDate(bouquet.created_at, true)}
        </Text>
      </View>
      {token ? (
        // 인쇄 기능이 없어서 QR 이미지 주소를 공유 시트로 넘긴다 (프린터 앱·메신저로 보내기)
        <Pressable
          hitSlop={8}
          onPress={() => Share.share({ message: toAbsoluteUrl(cardQrPath(token))! })}
          className="active:opacity-60">
          <Icon name="printer" size={20} color="#1A1A1A" />
        </Pressable>
      ) : null}
    </View>
  );
}
