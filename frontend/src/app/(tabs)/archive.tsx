import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';

import { getRecords, toAbsoluteUrl, type FlowerRecord } from '@/api';
import { BouquetArt, FlowerArt, flowerBg } from '@/components/flower-art';
import { EmptyBox, ErrorBox, Loading } from '@/components/state-view';
import { Chip } from '@/components/ui/chip';
import { PageTitle } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { formatDate } from '@/lib/format';

const yearOf = (r: FlowerRecord) => (r.received_date ?? r.created_at).slice(0, 4);

/** 피그마 C-02 나의 꽃 아카이브 (GET /records?q=&sort=latest) */
export default function Archive() {
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const [year, setYear] = useState<string | null>(null);
  const { data, loading, error, reload } = useApi(() => getRecords({ q: q.trim(), sort: 'latest' }), [q]);
  useReloadOnFocus(reload);

  const all = data?.items ?? [];
  // 연도 칩은 실제 기록에 있는 연도로 만든다
  const years = useMemo(() => [...new Set(all.map(yearOf))].sort().reverse(), [all]);
  const items = year ? all.filter((r) => yearOf(r) === year) : all;

  return (
    <Screen bottomInset={false}>
      <PageTitle
        title="나의 꽃 아카이브"
        right={
          <Pressable hitSlop={8} onPress={() => setSearching((s) => !s)}>
            <Ionicons name={searching ? 'close' : 'search-outline'} size={24} color="#1A1A1A" />
          </Pressable>
        }
      />

      <View className="gap-4 px-6 pb-4">
        {searching ? (
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="제목 · 선물한 사람 · 메모로 검색"
            placeholderTextColor="#8E8E8E"
            className="h-[50px] rounded-card border border-line px-4 text-body text-ink"
          />
        ) : (
          <Text className="text-body text-muted">받은 꽃다발 {data?.total ?? 0}개</Text>
        )}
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
          data={items}
          keyExtractor={(r) => r.record_id}
          numColumns={2}
          contentContainerClassName="gap-3 px-6 pb-6"
          columnWrapperClassName="gap-3"
          refreshControl={<RefreshControl refreshing={false} onRefresh={reload} />}
          ListEmptyComponent={
            q ? (
              <EmptyBox title="검색 결과가 없어요" />
            ) : (
              <EmptyBox title="아직 기록한 꽃다발이 없어요" description="QR을 스캔해서 첫 꽃다발을 기록해 보세요" />
            )
          }
          renderItem={({ item }) => <ArchiveCard record={item} />}
        />
      )}
    </Screen>
  );
}

/** 피그마 ArchiveCard: 위 그림(또는 사진) + 제목 / From / 날짜 */
function ArchiveCard({ record }: { record: FlowerRecord }) {
  const photo = toAbsoluteUrl(record.images[0]?.image_url);
  const flowerIds = record.flowers.map((f) => f.flower_id);
  const single = flowerIds.length === 1 ? flowerIds[0] : undefined;

  return (
    <Pressable
      className="max-w-[50%] flex-1 overflow-hidden rounded-card border border-line bg-surface active:opacity-70"
      onPress={() => router.push({ pathname: '/records/[id]', params: { id: record.record_id } })}>
      <View className={`h-[104px] items-center justify-center ${flowerBg(single)}`}>
        {photo ? (
          <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : single ? (
          <FlowerArt flowerId={single} size={84} />
        ) : (
          <BouquetArt width={92} />
        )}
      </View>
      <View className="gap-0.5 px-3 pb-3 pt-2.5">
        <Text className="text-label font-medium text-ink" numberOfLines={1}>
          {record.title}
        </Text>
        {record.giver_name ? <Text className="text-caption text-muted">From. {record.giver_name}</Text> : null}
        <Text className="text-caption text-muted">{formatDate(record.received_date ?? record.created_at)}</Text>
      </View>
    </Pressable>
  );
}
