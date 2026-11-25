import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { getCard, toAbsoluteUrl } from '@/api';
import { BouquetArt, FlowerArt, flowerBg } from '@/components/flower-art';
import { Divider, FlowerRow } from '@/components/flower-tile';
import { SectionHeader } from '@/components/section-header';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/chip';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';
import { formatDateLong } from '@/lib/format';

/** 피그마 B-05 디지털 플라워 카드 (GET /cards/{access_token}) */
export default function FlowerCard() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { data: card, loading, error, reload } = useApi(() => getCard(token), [token]);

  const title = card ? `${card.flowers.map((f) => f.name).join(' · ') || '선물'} 꽃다발` : '';
  const photo = toAbsoluteUrl(card?.photo_url);

  return (
    <Screen>
      <NavBar title="플라워 카드" right={<Ionicons name="heart-outline" size={24} color="#1A1A1A" />} />
      {loading ? (
        <Loading />
      ) : error || !card ? (
        <View className="px-6 pt-4">
          <ErrorBox message={error ?? '카드를 찾을 수 없어요.'} onRetry={reload} />
        </View>
      ) : (
        <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-3">
          {/* 카드 */}
          <View className="items-center gap-2 rounded-card bg-primary-soft px-5 pb-7 pt-6">
            <Pill label="디지털 플라워 카드" tone="primary-on-white" className="self-center" />
            {photo ? (
              <Image source={{ uri: photo }} style={{ width: 190, height: 207, borderRadius: 14 }} contentFit="cover" />
            ) : (
              <BouquetArt width={190} />
            )}
            <Text className="text-center text-display font-bold text-ink">{title}</Text>
            <Text className="text-center text-caption text-muted">{formatDateLong(card.created_at)}</Text>
            {card.message ? (
              <Text className="mt-2 text-center text-body text-ink">“{card.message}”</Text>
            ) : null}
          </View>

          {/* 이 꽃다발의 꽃 */}
          <View>
            <SectionHeader title="이 꽃다발의 꽃" right={`${card.flowers.length}종`} />
            <View className="gap-3.5 rounded-card border border-line bg-surface px-5 py-4">
              {card.flowers.map((f, i) => (
                <Fragment key={f.flower_id}>
                  {i > 0 && <Divider />}
                  <FlowerRow
                    flower={f}
                    onPress={() => router.push({ pathname: '/flowers/[id]', params: { id: f.flower_id } })}
                  />
                </Fragment>
              ))}
            </View>
          </View>

          {/* 관리법: 꽃마다 care_info */}
          <View>
            <SectionHeader title="이 꽃다발 관리법" right="꽃다발 구성 기준" />
            <View className="gap-2.5">
              {card.flowers.map((f) => (
                <View key={f.flower_id} className="flex-row gap-3 rounded-card border border-line bg-surface p-3.5">
                  <View className={`size-8 items-center justify-center rounded-lg ${flowerBg(f.flower_id)}`}>
                    <FlowerArt flowerId={f.flower_id} size={26} />
                  </View>
                  <View className="flex-1 gap-1">
                    <Text className="text-label font-medium text-ink">{f.name}</Text>
                    <Text className="text-caption text-muted">{f.care_info}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <Button
            title="내 꽃다발로 기록하기"
            onPress={() => router.push({ pathname: '/records/new', params: { token } })}
          />
        </ScrollView>
      )}
    </Screen>
  );
}
