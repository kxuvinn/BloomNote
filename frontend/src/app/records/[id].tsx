import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import type { ComponentProps } from 'react';
import { Fragment, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { ApiError, deleteRecord, getRecord, toAbsoluteUrl } from '@/api';
import { BouquetArt, FlowerBox } from '@/components/flower-art';
import { Divider } from '@/components/flower-tile';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/chip';
import { goBack, NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';
import { formatDate } from '@/lib/format';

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
      <NavBar title="꽃다발 상세" right={<Ionicons name="heart-outline" size={24} color="#1A1A1A" />} />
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

        {/* 정보 */}
        <View className="gap-3.5 rounded-card border border-line bg-surface px-5 py-[18px]">
          {(
            [
              ['person-outline', '선물한 사람', record.giver_name],
              ['calendar-outline', '받은 날짜', formatDate(record.received_date, true)],
              ['gift-outline', '받은 이유', record.reason],
              ['sparkles-outline', '꽃 구성', flowerNames],
            ] as const
          ).map(([icon, label, value], i) => (
            <Fragment key={label}>
              {i > 0 && <Divider />}
              <InfoRow icon={icon} label={label} value={value || '-'} />
            </Fragment>
          ))}
        </View>

        {record.memo ? (
          <View className="gap-2 rounded-card bg-surface-alt px-5 py-4">
            <Text className="text-label font-medium text-muted">메모</Text>
            <Text className="text-body leading-6 text-ink">{record.memo}</Text>
          </View>
        ) : null}

        <Button
          title="AI에게 물어보기"
          variant="secondary"
          onPress={() => router.push({ pathname: '/ai', params: { recordId: record.record_id } })}
        />
        {/* 수정 화면은 피그마에 없어서 삭제만 */}
        <Pressable hitSlop={8} onPress={askDelete} className="self-center">
          <Text className="text-center text-caption text-muted">기록 삭제</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
}) {
  return (
    <View className="flex-row items-center gap-2.5">
      <Ionicons name={icon} size={18} color="#8E8E8E" />
      <Text className="flex-1 text-body text-muted">{label}</Text>
      <Text className="shrink text-right text-body font-medium text-ink">{value}</Text>
    </View>
  );
}
