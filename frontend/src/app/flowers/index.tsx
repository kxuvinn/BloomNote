import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { getFlowers, type Flower } from '@/api';
import { FlowerArt, flowerBg } from '@/components/flower-art';
import { EmptyBox, ErrorBox, Loading } from '@/components/state-view';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { FONT, Text } from '@/components/ui/text';
import { useApi } from '@/hooks/use-api';
import { splitMeaning } from '@/lib/format';

// 피그마에는 "봄 · 여름"도 있지만 서버에 계절 정보가 없어서, 꽃말로 찾을 수 있는 칩만 둔다
const KEYWORDS = ['사랑', '감사', '희망', '행복'];

/** 피그마 D-02 꽃 도감 (GET /flowers?q= — 이름·영어 이름·꽃말 검색) */
export default function FlowerList() {
  const [text, setText] = useState('');
  const [keyword, setKeyword] = useState<string | null>(null);
  const q = (keyword ?? text).trim();
  const { data, loading, error, reload } = useApi(() => getFlowers(q), [q]);

  return (
    <Screen>
      <NavBar title="꽃 도감" />
      <ScrollView contentContainerClassName="gap-4 px-6 pb-7 pt-2" keyboardShouldPersistTaps="handled">
        <View className="flex-row items-center gap-2.5 rounded-card bg-surface-alt px-4">
          <Icon name="search" size={20} color="#8E8E8E" />
          <TextInput
            style={{ fontFamily: FONT.regular }}
            value={text}
            onChangeText={(v) => {
              setText(v);
              setKeyword(null);
            }}
            placeholder="꽃 이름이나 꽃말로 검색"
            placeholderTextColor="#8E8E8E"
            className="h-[48px] flex-1 text-body text-ink"
          />
        </View>

        <View className="flex-row flex-wrap gap-2">
          <Chip
            label="전체"
            selected={!keyword && !text}
            onPress={() => {
              setKeyword(null);
              setText('');
            }}
          />
          {KEYWORDS.map((k) => (
            <Chip key={k} label={k} selected={keyword === k} onPress={() => setKeyword(keyword === k ? null : k)} />
          ))}
        </View>

        <Text className="text-label font-medium text-muted">꽃 {data?.total ?? 0}종</Text>

        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorBox message={error} onRetry={reload} />
        ) : data?.items.length ? (
          <View className="gap-3">
            {data.items.map((f) => (
              <FlowerCard key={f.flower_id} flower={f} />
            ))}
          </View>
        ) : (
          <EmptyBox title="찾는 꽃이 없어요" description="다른 이름이나 꽃말로 찾아보세요" />
        )}
      </ScrollView>
    </Screen>
  );
}

/** 꽃 한 송이 카드: 꽃 색 바탕 + 흰 칸 안의 큰 그림 + 이름 · 꽃말 · 특징 */
function FlowerCard({ flower }: { flower: Flower }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/flowers/[id]', params: { id: flower.flower_id } })}
      className={`flex-row items-center gap-4 rounded-[20px] p-4 active:opacity-80 ${flowerBg(flower.flower_id)}`}>
      <View className="size-[76px] items-center justify-center rounded-2xl bg-surface">
        <FlowerArt flowerId={flower.flower_id} size={64} />
      </View>
      <View className="flex-1 gap-1.5">
        <View className="flex-row items-baseline gap-1.5">
          <Text className="text-title font-bold text-ink">{flower.name}</Text>
          <Text className="text-caption text-muted">{flower.name_en}</Text>
        </View>
        <View className="flex-row flex-wrap gap-1">
          {splitMeaning(flower.meaning)
            .slice(0, 2)
            .map((m) => (
              <View key={m} className="rounded-md bg-surface px-2 py-0.5">
                <Text className="text-caption font-medium text-primary">{m}</Text>
              </View>
            ))}
        </View>
        <Text className="text-caption text-ink/60" numberOfLines={1}>
          {flower.features}
        </Text>
      </View>
      <Icon name="chevron-right" size={18} color="#8E8E8E" />
    </Pressable>
  );
}
