import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getFlowers, getMyShop, getRecords, type FlowerRecord } from '@/api';
import { BouquetArt, FlowerArt, flowerBg } from '@/components/flower-art';
import { FlowerTile } from '@/components/flower-tile';
import { SectionHeader } from '@/components/section-header';
import { EmptyBox, ErrorBox, Loading } from '@/components/state-view';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { formatDate } from '@/lib/format';

/**
 * 피그마 B-01 홈 / B-01 사장님 등록 시 홈
 * 꽃 도감 · 아카이브 · 내 매장 모두 실제 백엔드 데이터
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const flowers = useApi(() => getFlowers());
  const records = useApi(() => getRecords({ sort: 'latest' }));
  const shop = useApi(() => getMyShop());

  const refresh = () => {
    flowers.reload();
    records.reload();
    shop.reload();
  };
  // 기록 저장·매장 등록 후 돌아오면 새로 반영
  useReloadOnFocus(records.reload);
  useReloadOnFocus(shop.reload);

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentContainerClassName="gap-5 px-6"
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 16 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}>
      {/* 상단: 로고 + 알림 */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1">
          <FlowerArt flowerId="rose" size={32} />
          <Text className="text-display font-bold text-ink">BloomNote</Text>
        </View>
        <Pressable hitSlop={8} onPress={() => router.push('/notifications')}>
          <Ionicons name="notifications-outline" size={24} color="#1A1A1A" />
        </Pressable>
      </View>

      {/* 사장님: 매장 이름 + 꽃다발 등록 */}
      {shop.data ? (
        <>
          <Text className="text-title font-bold text-ink">{shop.data.name}</Text>
          <Pressable
            onPress={() => router.push('/shop/new-bouquet')}
            className="flex-row items-center gap-3 rounded-card bg-primary px-5 py-[18px] active:opacity-80">
            <View className="flex-1 gap-1">
              <Text className="text-subtitle font-bold text-on-primary">꽃다발 등록</Text>
              <Text className="text-caption text-on-primary">꽃 선택 → QR 발급 → 인쇄</Text>
            </View>
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </Pressable>
        </>
      ) : null}

      {/* 꽃다발 스캔 배너 */}
      <View className="flex-row items-center rounded-card bg-primary-soft py-4 pl-5 pr-2">
        <View className="flex-1 gap-1.5">
          <Text className="text-title font-bold text-ink">{shop.data ? '꽃다발 QR 스캔' : '꽃다발 스캔'}</Text>
          <Text className="text-caption text-muted">꽃 종류 · 꽃말 · 관리법을 바로 확인</Text>
          <Pressable
            onPress={() => router.push('/scan')}
            className="mt-2.5 flex-row items-center gap-1.5 self-start rounded-card bg-primary py-2 pl-3.5 pr-4 active:opacity-80">
            <Ionicons name="scan-outline" size={16} color="#FFFFFF" />
            <Text className="text-label font-medium text-on-primary">QR 스캔하기</Text>
          </Pressable>
        </View>
        <BouquetArt width={100} />
      </View>

      {/* 꽃 도감 */}
      <View>
        <SectionHeader title="꽃 도감" onPressMore={() => router.push('/flowers')} />
        {flowers.loading && !flowers.data ? (
          <Loading />
        ) : flowers.error ? (
          <ErrorBox message={flowers.error} onRetry={flowers.reload} />
        ) : (
          <View className="flex-row gap-3">
            {flowers.data?.items.slice(0, 3).map((f) => (
              <FlowerTile
                key={f.flower_id}
                flower={f}
                className="flex-1"
                onPress={() => router.push({ pathname: '/flowers/[id]', params: { id: f.flower_id } })}
              />
            ))}
          </View>
        )}
      </View>

      {/* 나의 꽃 아카이브 */}
      <View>
        <SectionHeader title="나의 꽃 아카이브" right="전체보기" onPressMore={() => router.push('/archive')} />
        {records.loading && !records.data ? (
          <Loading />
        ) : records.error ? (
          <ErrorBox message={records.error} onRetry={records.reload} />
        ) : records.data?.items.length ? (
          <View className="flex-row gap-3">
            {records.data.items.slice(0, 3).map((r) => (
              <ArchiveMini key={r.record_id} record={r} />
            ))}
            {/* 3개보다 적을 때 칸 너비 유지 */}
            {Array.from({ length: Math.max(0, 3 - records.data.items.length) }, (_, i) => (
              <View key={i} className="flex-1" />
            ))}
          </View>
        ) : (
          <EmptyBox title="아직 기록한 꽃다발이 없어요" description="QR을 스캔해서 첫 꽃다발을 기록해 보세요" />
        )}
      </View>
    </ScrollView>
  );
}

/** 홈 아카이브 한 칸 (피그마 ArchiveMini) */
function ArchiveMini({ record }: { record: FlowerRecord }) {
  const first = record.flowers[0]?.flower_id;
  return (
    <Pressable
      className="flex-1 gap-1.5 active:opacity-70"
      onPress={() => router.push({ pathname: '/records/[id]', params: { id: record.record_id } })}>
      <View className={`h-20 items-center justify-center rounded-card ${flowerBg(first)}`}>
        <FlowerArt flowerId={first} size={60} />
      </View>
      <Text className="text-label font-medium text-ink" numberOfLines={1}>
        {record.title}
      </Text>
      <Text className="text-caption text-muted">{formatDate(record.received_date ?? record.created_at)}</Text>
    </Pressable>
  );
}
