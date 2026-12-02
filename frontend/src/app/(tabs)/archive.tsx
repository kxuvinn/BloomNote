import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';

import { getRecords } from '@/api';
import { BouquetArt, FlowerArt, flowerBg } from '@/components/flower-art';
import { ErrorBox, Loading } from '@/components/state-view';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { PageTitle } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { archiveItems, type ArchiveItem } from '@/lib/archive-items';
import { useExamples } from '@/lib/example-store';
import { formatDate } from '@/lib/format';

/** 카드 높이 (피그마 ArchiveCard 182) */
const CARD_H = 'h-[182px]';

/** 홀수 개일 때 마지막 줄을 채우는 빈칸 (마지막 카드가 혼자 넓어지지 않게) */
const FILLER = { key: '__filler__' } as const;

/**
 * 피그마 C-02 나의 꽃 아카이브 (GET /records?sort=latest)
 * 기록이 없으면 시연용 꽃다발 4개를 보여준다 (누르면 플라워 카드)
 */
export default function Archive() {
  const [year, setYear] = useState<string | null>(null);
  const { data, loading, error, reload } = useApi(() => getRecords({ sort: 'latest' }));
  useReloadOnFocus(reload);

  const examples = useExamples();
  const items = useMemo(() => archiveItems(data?.items, examples), [data, examples]);
  // 연도 칩은 보여주는 카드에 있는 연도로 만든다
  const years = useMemo(() => [...new Set(items.map((i) => i.date.slice(0, 4)))].sort().reverse(), [items]);
  const shown = year ? items.filter((i) => i.date.startsWith(year)) : items;
  const cells: (ArchiveItem | typeof FILLER)[] = shown.length % 2 ? [...shown, FILLER] : shown;

  return (
    <Screen bottomInset={false}>
      <PageTitle
        title="나의 꽃 아카이브"
        right={
          // 기록 추가: 기록은 꽃다발 QR(플라워 카드)에서 만들어지므로 QR 스캔으로
          <Pressable hitSlop={8} onPress={() => router.navigate('/scan')} className="active:opacity-60">
            <Icon name="plus" />
          </Pressable>
        }
      />

      <View className="gap-4 px-6 pb-5">
        <Text className="text-body text-muted">받은 꽃다발 {items.length}개</Text>
        <View className="flex-row gap-2">
          <Chip label="전체" selected={!year} onPress={() => setYear(null)} />
          {years.map((y) => (
            <Chip key={y} label={y} selected={year === y} onPress={() => setYear(y)} />
          ))}
        </View>
      </View>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <View className="px-6">
          <ErrorBox message={error} onRetry={reload} />
        </View>
      ) : (
        <FlatList
          data={cells}
          keyExtractor={(c) => c.key}
          numColumns={2}
          // 화면 폭을 계산하지 않고, 실제 목록 폭을 두 칸이 flex: 1로 똑같이 나눠 가진다.
          // (FlatList 줄 묶음에는 className이 안 먹는 경우가 있어 style로 직접 지정)
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24, gap: 12 }}
          columnWrapperStyle={{ gap: 12 }}
          refreshControl={<RefreshControl refreshing={false} onRefresh={reload} />}
          renderItem={({ item }) => ('open' in item ? <ArchiveCard item={item} /> : <View style={{ flex: 1 }} />)}
          ListEmptyComponent={
            <View className="items-center gap-1.5 pt-16">
              <Text className="text-body font-medium text-ink">아직 기록한 꽃다발이 없어요</Text>
              <Text className="text-label text-muted">꽃다발 QR을 찍어 첫 기록을 남겨 보세요</Text>
            </View>
          }
        />
      )}
    </Screen>
  );
}

/** 피그마 ArchiveCard: 위 그림(또는 사진) + 제목 / From / 날짜 */
function ArchiveCard({ item }: { item: ArchiveItem }) {
  const bouquet = item.art === 'bouquet';
  return (
    <Pressable
      style={{ flex: 1 }}
      className={`overflow-hidden rounded-card bg-surface-alt active:opacity-70 ${CARD_H}`}
      onPress={item.open}>
      <View className={`h-[104px] items-center justify-center ${flowerBg(bouquet ? undefined : item.art)}`}>
        {item.photo ? (
          <Image source={item.photo} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : bouquet ? (
          <BouquetArt width={92} />
        ) : (
          <FlowerArt flowerId={item.art} size={84} fill />
        )}
      </View>
      <View className="gap-0.5 px-3 pb-3 pt-2.5">
        <Text className="text-label font-medium text-ink" numberOfLines={1}>
          {item.title}
        </Text>
        {item.giver ? <Text className="text-caption text-muted">From. {item.giver}</Text> : null}
        <Text className="text-caption text-muted">{formatDate(item.date)}</Text>
      </View>
    </Pressable>
  );
}
