import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ApiError, deleteRecord, getRecord, toAbsoluteUrl } from '@/api';
import { BouquetArt, FlowerBox } from '@/components/flower-art';
import { RecordInfo } from '@/components/record-info';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/chip';
import { goBack, NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';

/** 피그마 C-03 꽃다발 상세 (GET /records/{id}) */
export default function RecordDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: record, loading, error, reload } = useApi(() => getRecord(id), [id]);
  const [index, setIndex] = useState(0);

  const askDelete = () =>
    Alert.alert('기록을 삭제할까요?', '삭제한 기록은 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteRecord(id);
            goBack();
          } catch (e) {
            Alert.alert('삭제하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
          }
        },
      },
    ]);

  if (loading || error || !record) {
    return (
      <Screen>
        <NavBar title="꽃다발 상세" />
        {loading ? (
          <Loading />
        ) : (
          <View className="px-6 pt-4">
            <ErrorBox message={error ?? '기록을 찾을 수 없어요.'} onRetry={reload} />
          </View>
        )}
      </Screen>
    );
  }

  const photos = record.images.map((img) => toAbsoluteUrl(img.image_url)!);
  const flowerNames = record.flowers.map((f) => f.name).join(' · ');

  return (
    <Screen>
      <NavBar title="꽃다발 상세" right={<Icon name="heart" size={24} color="#1A1A1A" />} />
      <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-3">
        {/* 큰 사진 (없으면 꽃다발 그림) */}
        <View className="h-[260px] items-center justify-center overflow-hidden rounded-2xl bg-primary-soft">
          {photos.length ? (
            <Image source={{ uri: photos[index] }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          ) : (
            <BouquetArt width={210} />
          )}
          {photos.length > 1 ? (
            <View className="absolute right-4 top-4 rounded-md bg-surface px-2.5 py-1">
              <Text className="text-caption text-muted">
                {index + 1} / {photos.length}
              </Text>
            </View>
          ) : null}
        </View>

        {/* 썸네일: 사진들, 없으면 꽃 구성 */}
        <View className="flex-row gap-2.5">
          {photos.length
            ? photos.map((uri, i) => (
                <Pressable
                  key={uri}
                  onPress={() => setIndex(i)}
                  className={`overflow-hidden rounded-card ${i === index ? 'border-2 border-primary' : ''}`}>
                  <Image source={{ uri }} style={{ width: 64, height: 64 }} contentFit="cover" />
                </Pressable>
              ))
            : record.flowers.map((f) => <FlowerBox key={f.flower_id} flowerId={f.flower_id} size={64} art={50} />)}
        </View>

        <View className="gap-1.5">
          {record.reason ? <Pill label={record.reason} /> : null}
          <Text className="text-display font-bold text-ink">{record.title}</Text>
        </View>

        <RecordInfo
          giver={record.giver_name}
          date={record.received_date}
          reason={record.reason}
          flowerNames={flowerNames}
          memo={record.memo}
        />

        {/* 수정 화면은 피그마에 없어서 삭제만 */}
        <Pressable hitSlop={8} onPress={askDelete} className="self-center">
          <Text className="text-center text-caption text-muted">기록 삭제</Text>
        </Pressable>
      </ScrollView>
      {/* 화면 아래 고정 버튼 */}
      <View className="border-t border-line bg-surface px-6 pb-2 pt-3">
        <Button
          title="AI에게 물어보기"
          icon="sparkle"
          onPress={() => router.push({ pathname: '/ai-chat', params: { recordId: record.record_id } })}
        />
      </View>
    </Screen>
  );
}
