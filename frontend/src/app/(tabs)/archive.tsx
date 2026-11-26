import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, useWindowDimensions, View } from 'react-native';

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
import { formatDate } from '@/lib/format';

/** 카드 높이 (피그마 ArchiveCard 182) */
const CARD_H = 'h-[182px]';

/** 2열 카드 한 칸 너비: (화면 - 좌우 여백 24×2 - 사이 12) / 2 */
function useCardWidth() {
  return (useWindowDimensions().width - 48 - 12) / 2;
}

/**
 * 피그마 C-02 나의 꽃 아카이브 (GET /records?sort=latest)
 * 기록이 없으면 시연용 꽃다발 4개를 보여준다 (누르면 플라워 카드)
 */
export default function Archive() {
  const [year, setYear] = useState<string | null>(null);
  const { data, loading, error, reload } = useApi(() => getRecords({ sort: 'latest' }));
  useReloadOnFocus(reload);

  const items = useMemo(() => archiveItems(data?.items), [data]);
  // 연도 칩은 보여주는 카드에 있는 연도로 만든다
  const years = useMemo(() => [...new Set(items.map((i) => i.date.slice(0, 4)))].sort().reverse(), [items]);
  const shown = year ? items.filter((i) => i.date.startsWith(year)) : items;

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
          data={shown}
          keyExtractor={(c) => c.key}
          numColumns={2}
          contentContainerClassName="gap-3 px-6 pb-6"
          columnWrapperClassName="gap-3"
          refreshControl={<RefreshControl refreshing={false} onRefresh={reload} />}
          renderItem={({ item }) => <ArchiveCard item={item} />}
        />
      )}
    </Screen>
  );
}

/** 피그마 ArchiveCard: 위 그림(또는 사진) + 제목 / From / 날짜 */
function ArchiveCard({ item }: { item: ArchiveItem }) {
  const bouquet = item.art === 'bouquet';
  const width = useCardWidth();
  return (
    <Pressable
      style={{ width }}
      className={`overflow-hidden rounded-card bg-surface-alt active:opacity-70 ${CARD_H}`}
      onPress={item.open}>
      <View className={`h-[104px] items-center justify-center ${flowerBg(bouquet ? undefined : item.art)}`}>
        {item.photo ? (
          <Image source={{ uri: item.photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : bouquet ? (
          <BouquetArt width={92} />
        ) : (
          <FlowerArt flowerId={item.art} size={84} />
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
