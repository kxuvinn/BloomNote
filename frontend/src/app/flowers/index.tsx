import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Text, TextInput, View } from 'react-native';

import { getFlowers } from '@/api';
import { FlowerTile } from '@/components/flower-tile';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';

/** 꽃 도감 전체 목록 (GET /flowers?q=) — 디자인은 피그마 D 확정되면 맞추기 */
export default function FlowerList() {
  const [q, setQ] = useState('');
  const { data, loading, error } = useApi(() => getFlowers(q.trim()), [q]);

  return (
    <Screen>
      <NavBar title="꽃 도감" />
      <View className="px-6 pb-3">
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="꽃 이름이나 꽃말로 검색"
          placeholderTextColor="#8E8E8E"
          className="h-11 rounded-xl border border-line px-4 text-body text-ink"
        />
      </View>

      {loading && !data ? (
        <ActivityIndicator color="#D9475C" className="mt-10" />
      ) : error ? (
        <Text className="mt-10 text-center text-label text-muted">{error}</Text>
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(f) => f.flower_id}
          numColumns={3}
          contentContainerClassName="gap-5 px-6 pb-8"
          columnWrapperClassName="gap-3"
          ListEmptyComponent={<Text className="mt-10 text-center text-label text-muted">검색 결과가 없어요</Text>}
          renderItem={({ item }) => (
            <FlowerTile
              flower={item}
              className="flex-1 max-w-[31%]"
              onPress={() => router.push({ pathname: '/flowers/[id]', params: { id: item.flower_id } })}
            />
          )}
        />
      )}
    </Screen>
  );
}
