import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { getFlowers } from '@/api';
import { Divider, FlowerRow } from '@/components/flower-tile';
import { EmptyBox, ErrorBox, Loading } from '@/components/state-view';
import { Chip } from '@/components/ui/chip';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';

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
        <View className="flex-row items-center gap-2.5 rounded-card border border-line bg-surface px-4">
          <Ionicons name="search-outline" size={20} color="#8E8E8E" />
          <TextInput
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
          <View className="gap-3 rounded-card border border-line bg-surface px-4 py-3.5">
            {data.items.map((f, i) => (
              <Fragment key={f.flower_id}>
                {i > 0 && <Divider />}
                <FlowerRow
                  flower={f}
                  onPress={() => router.push({ pathname: '/flowers/[id]', params: { id: f.flower_id } })}
                />
              </Fragment>
            ))}
          </View>
        ) : (
          <EmptyBox title="검색 결과가 없어요" />
        )}
      </ScrollView>
    </Screen>
  );
}
