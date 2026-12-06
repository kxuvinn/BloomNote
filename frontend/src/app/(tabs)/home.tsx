import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getFlowers, getMyShop, getRecords } from '@/api';
import { BouquetArt, FlowerArt } from '@/components/flower-art';
import { FlowerTile } from '@/components/flower-tile';
import { ArchiveMini } from '@/components/archive-mini';
import { SectionHeader } from '@/components/section-header';
import { ErrorBox, Loading } from '@/components/state-view';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { archiveItems } from '@/lib/archive-items';
import { useExamples } from '@/lib/example-store';

/**
 * 피그마 B-01 홈 / B-01 사장님 등록 시 홈
 * 꽃 도감 · 아카이브 · 내 매장은 실제 백엔드 데이터 (아카이브가 비면 예시 꽃다발)
 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const flowers = useApi(() => getFlowers());
  const records = useApi(() => getRecords({ sort: 'latest' }));
  const shop = useApi(() => getMyShop());
  const examples = useExamples();
  const archive = archiveItems(records.data?.items, examples);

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
      contentContainerClassName="gap-8 px-6"
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}>
      {/* 상단: 로고 + 알림 */}
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1">
          <FlowerArt flowerId="rose" size={32} icon />
          <Text className="text-display font-bold text-ink">BloomNote</Text>
        </View>
        <Pressable hitSlop={8} onPress={() => router.push('/notifications')}>
          <Icon name="bell" size={24} color="#1A1A1A" />
        </Pressable>
      </View>

      {/* 사장님: 꽃다발 등록 */}
      {shop.data ? (
        <>
          <Pressable
            onPress={() => router.push('/shop/new-bouquet')}
            className="flex-row items-center gap-3 rounded-card bg-primary px-5 py-[18px] active:opacity-80">
            <View className="flex-1 gap-1">
              <Text className="text-subtitle font-bold text-on-primary">꽃다발 등록</Text>
              <Text className="text-caption text-on-primary">꽃 선택 → QR 발급 → 인쇄</Text>
            </View>
            <Icon name="plus" size={22} color="#FFFFFF" />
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
            <Icon name="qr" size={16} color="#FFFFFF" />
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
          // 옆으로 넘겨서 꽃 전부 보기
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-6"
            contentContainerClassName="gap-3 px-6">
            {flowers.data?.items.map((f) => (
              <FlowerTile
                key={f.flower_id}
                flower={f}
                className="w-[132px]"
                onPress={() => router.push({ pathname: '/flowers/[id]', params: { id: f.flower_id } })}
              />
            ))}
          </ScrollView>
        )}
      </View>

      {/* 나의 꽃 아카이브 */}
      <View>
        <SectionHeader title="나의 꽃 아카이브" right="전체보기" onPressMore={() => router.push('/my-archive')} />
        {records.loading && !records.data ? (
          <Loading />
        ) : records.error ? (
          <ErrorBox message={records.error} onRetry={records.reload} />
        ) : !archive.length ? (
          <Text className="text-body text-muted">아직 기록한 꽃다발이 없어요</Text>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-6"
            contentContainerClassName="gap-3 px-6">
            {archive.map((item) => (
              <ArchiveMini key={item.key} item={item} />
            ))}
          </ScrollView>
        )}
      </View>
    </ScrollView>
  );
}
