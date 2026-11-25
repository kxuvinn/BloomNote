import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { getFlower } from '@/api';
import { flowerEmoji } from '@/components/flower-tile';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';

const COLOR_NAME: Record<string, string> = {
  red: '빨강',
  pink: '분홍',
  white: '흰색',
  yellow: '노랑',
  orange: '주황',
  purple: '보라',
};

/** 꽃 상세 (GET /flowers/{id}) — 디자인은 피그마 D 확정되면 맞추기 */
export default function FlowerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: flower, loading, error } = useApi(() => getFlower(id), [id]);

  return (
    <Screen>
      <NavBar title={flower?.name ?? '꽃 정보'} />
      {loading ? (
        <ActivityIndicator color="#D9475C" className="mt-10" />
      ) : error || !flower ? (
        <Text className="mt-10 text-center text-label text-muted">{error}</Text>
      ) : (
        <ScrollView contentContainerClassName="gap-6 px-6 pb-10">
          <View className="h-48 items-center justify-center rounded-2xl bg-primary-soft">
            <Text className="text-[80px]">{flowerEmoji(flower.flower_id)}</Text>
          </View>

          <View className="gap-1">
            <Text className="text-[24px] font-bold text-ink">{flower.name}</Text>
            <Text className="text-label text-muted">{flower.name_en}</Text>
          </View>

          <Row label="꽃말" value={flower.meaning} />
          <Row label="특징" value={flower.features} />
          <Row label="관리법" value={flower.care_info} />

          {Object.keys(flower.meaning_by_color ?? {}).length > 0 && (
            <View className="gap-2">
              <Text className="text-label font-bold text-muted">색깔별 꽃말</Text>
              {Object.entries(flower.meaning_by_color).map(([color, meaning]) => (
                <Text key={color} className="text-body text-ink">
                  {COLOR_NAME[color] ?? color} · {meaning}
                </Text>
              ))}
            </View>
          )}

          {flower.source ? <Text className="text-[11px] text-muted">출처: {flower.source}</Text> : null}
        </ScrollView>
      )}
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-1">
      <Text className="text-label font-bold text-muted">{label}</Text>
      <Text className="text-body text-ink">{value}</Text>
    </View>
  );
}
