import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getFlowers, getRecords } from '@/api';
import { flowerEmoji, FlowerTile } from '@/components/flower-tile';
import { SectionHeader } from '@/components/section-header';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/use-api';

/** 피그마 B 홈 (수령자) — 꽃 도감·아카이브는 실제 백엔드 데이터 */
export default function Home() {
  const insets = useSafeAreaInsets();
  const flowers = useApi(() => getFlowers());
  const records = useApi(() => getRecords({ sort: 'latest' }));

  const refreshing = flowers.loading || records.loading;
  const refresh = () => {
    flowers.reload();
    records.reload();
  };

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 24 }}
      refreshControl={
        // 화면을 아래로 당기면 새로고침 (첫 로딩 때는 각 섹션의 스피너만 보여줌)
        <RefreshControl refreshing={refreshing && !!flowers.data} onRefresh={refresh} />
      }>
      {/* 상단: 로고 + 알림 */}
      <View className="h-14 flex-row items-center justify-between px-6">
        <View className="flex-row items-center gap-1.5">
          <Text className="text-[18px]">🌹</Text>
          <Text className="text-[20px] font-bold text-ink">BloomNote</Text>
        </View>
        <Pressable hitSlop={8} onPress={() => {}}>
          <Ionicons name="notifications-outline" size={22} color="#1A1A1A" />
        </Pressable>
      </View>

      {/* 꽃다발 스캔 배너 */}
      <View className="mx-6 mt-2 flex-row items-center overflow-hidden rounded-2xl bg-primary-soft p-5">
        <View className="flex-1 gap-1">
          <Text className="text-subtitle font-bold text-ink">꽃다발 스캔</Text>
          <Text className="text-[11px] text-muted">꽃 종류 · 꽃말 · 관리법을 바로 확인</Text>
          <Button title="QR 스캔하기" size="sm" className="mt-3 self-start" onPress={() => router.push('/scan')} />
        </View>
        <Image source={require('@/assets/images/bouquet.png')} style={{ width: 80, height: 87 }} />
      </View>

      {/* 꽃 도감 */}
      <View className="mt-7 px-6">
        <SectionHeader title="꽃 도감" onPressMore={() => router.push('/flowers')} />
        {flowers.loading && !flowers.data ? (
          <ActivityIndicator color="#D9475C" className="py-8" />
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
      <View className="mt-7 px-6">
        <SectionHeader title="나의 꽃 아카이브" onPressMore={() => router.push('/archive')} />
        {records.loading && !records.data ? (
          <ActivityIndicator color="#D9475C" className="py-8" />
        ) : records.error ? (
          <ErrorBox message={records.error} onRetry={records.reload} />
        ) : records.data?.items.length ? (
          <View className="flex-row gap-3">
            {records.data.items.slice(0, 3).map((r) => (
              <View key={r.record_id} className="flex-1 gap-2">
                <View className="aspect-square items-center justify-center rounded-xl bg-cream-soft">
                  <Text className="text-[40px]">{flowerEmoji(r.flowers[0]?.flower_id ?? '')}</Text>
                </View>
                <View>
                  <Text className="text-label font-bold text-ink" numberOfLines={1}>
                    {r.title}
                  </Text>
                  <Text className="text-[11px] text-muted">{r.received_date?.replaceAll('-', '.') ?? ''}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View className="items-center gap-1 rounded-xl border border-line py-8">
            <Text className="text-body text-ink">아직 기록한 꽃다발이 없어요</Text>
            <Text className="text-label text-muted">QR을 스캔해서 첫 꽃다발을 기록해 보세요</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="items-center gap-3 rounded-xl border border-line py-6">
      <Text className="text-label text-muted">{message}</Text>
      <Button title="다시 시도" size="sm" variant="outline" onPress={onRetry} />
    </View>
  );
}
