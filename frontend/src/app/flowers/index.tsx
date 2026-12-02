import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

import { getFlowers, type Flower } from '@/api';
import { FlowerArt, flowerBg } from '@/components/flower-art';
import { ErrorBox, Loading } from '@/components/state-view';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { FONT, Text } from '@/components/ui/text';
import { useApi } from '@/hooks/use-api';
import { dots } from '@/lib/format';
import { hangulIncludes } from '@/lib/hangul-search';

// 피그마에는 "봄 · 여름"도 있지만 서버에 계절 정보가 없어서, 꽃말로 찾을 수 있는 칩만 둔다
const KEYWORDS = ['사랑', '감사', '희망', '행복'];

/** 이름(초성 포함) · 영어 이름 · 꽃말로 찾기 */
function matches(f: Flower, q: string) {
  if (!q) return true;
  return (
    hangulIncludes(f.name, q) || f.name_en.toLowerCase().includes(q.toLowerCase()) || hangulIncludes(f.meaning, q)
  );
}

/**
 * 피그마 D-02 꽃 도감 (GET /flowers)
 * 꽃이 몇 종 안 돼서 한 번에 받아 폰에서 거른다 → 초성 검색("ㅁㄷㄹ" → 민들레), 입력할 때 깜빡임 없음
 */
export default function FlowerList() {
  const [text, setText] = useState('');
  const [keyword, setKeyword] = useState<string | null>(null);
  const q = (keyword ?? text).trim();
  const { data: all, loading, error, reload } = useApi(() => getFlowers());
  const items = (all?.items ?? []).filter((f) => matches(f, q));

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

        <Text className="text-label font-medium text-muted">꽃 {items.length}종</Text>

        {loading && !all ? (
          <Loading />
        ) : error ? (
          <ErrorBox message={error} onRetry={reload} />
        ) : items.length ? (
          // 나열식 목록: 흰 바탕 + 줄 사이 얇은 구분선
          <View>
            {items.map((f, i) => (
              <View key={f.flower_id}>
                {i > 0 ? <View className="ml-[80px] h-px bg-line" /> : null}
                <FlowerItem flower={f} />
              </View>
            ))}
          </View>
        ) : (
          // 검색 결과 없음: 큰 그림 상자 대신 목록 자리에 한 줄만
          <Text className="py-10 text-center text-body text-muted">‘{q}’에 맞는 꽃이 아직 도감에 없어요</Text>
        )}
      </ScrollView>
    </Screen>
  );
}

/** 꽃 한 줄 (피그마 D-02 FlowerItem): [연한 꽃 색 그림 칸] 이름 · 영문명 / 꽃말 / 특징  > */
function FlowerItem({ flower }: { flower: Flower }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/flowers/[id]', params: { id: flower.flower_id } })}
      className="flex-row items-center gap-4 py-4 active:opacity-60">
      <View className={`size-16 items-center justify-center overflow-hidden rounded-2xl border border-line ${flowerBg(flower.flower_id)}`}>
        <FlowerArt flowerId={flower.flower_id} size={52} fill zoom={1.7} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-baseline gap-1.5">
          <Text className="text-subtitle font-bold text-ink">{flower.name}</Text>
          <Text className="text-caption text-muted" numberOfLines={1}>
            {flower.name_en}
          </Text>
        </View>
        <Text className="mt-0.5 text-label font-medium text-primary" numberOfLines={1}>
          {dots(flower.meaning)}
        </Text>
        <Text className="mt-0.5 text-caption text-muted" numberOfLines={1}>
          {flower.features}
        </Text>
      </View>
      <Icon name="chevron-right" size={16} color="#C4C4C4" />
    </Pressable>
  );
}
