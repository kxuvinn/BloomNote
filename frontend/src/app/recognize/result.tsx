import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ApiError, getFlowers, predictFlower } from '@/api';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { goBack, NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi } from '@/hooks/use-api';
import { dots } from '@/lib/format';
import { takePhoto } from '@/lib/photo-handoff';

/** 피그마 B-04 AI 꽃 인식 결과 (POST /vision/predict/upload) */
export default function RecognizeResult() {
  const { photo } = useLocalSearchParams<{ photo?: string }>();
  // 앱을 새로 불러오면 보관한 사진이 사라진다 → 서버로 보내지 않고 다시 찍기를 안내
  const uri = takePhoto(photo);
  const prediction = useApi(
    () =>
      uri
        ? predictFlower({ uri })
        : Promise.reject(new ApiError(0, 'NO_PHOTO', '사진을 찾을 수 없어요. 다시 찍어 주세요.')),
    [uri],
  );
  const flowers = useApi(() => getFlowers());

  // 꽃다발에는 여러 꽃이 섞여 있으니 여러 개를 고를 수 있다.
  // 사용자가 아직 안 건드렸으면(null) AI가 "있다"고 판단한 꽃 전부를 고른 상태로 시작
  const [picked, setPicked] = useState<string[] | null>(null);
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);

  const all = flowers.data?.items ?? [];
  const candidates = prediction.data?.candidates ?? [];
  // AI가 확신하지 못했거나(모르는 꽃이거나 일치도 60% 미만) 인식에 실패했으면 직접 선택을 처음부터 펼쳐 둔다
  const unsure = (!!prediction.data && prediction.data.predicted_flower_id === null) || !!prediction.error;
  const manual = manualOpen ?? unsure;
  const aiPicked = prediction.data
    ? prediction.data.predicted_flower_ids.length
      ? prediction.data.predicted_flower_ids
      : prediction.data.predicted_flower_id
        ? [prediction.data.predicted_flower_id]
        : []
    : [];
  const selectedIds = picked ?? aiPicked;
  const selected = selectedIds
    .map((id) => all.find((f) => f.flower_id === id))
    .filter((f): f is NonNullable<typeof f> => !!f);
  const toggle = (id: string) =>
    setPicked(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  // 일치도 막대는 한 종류만 골랐을 때만
  const confidenceOf = (id: string) => candidates.find((c) => c.flower_id === id)?.confidence;
  const confidence = selectedIds.length === 1 ? confidenceOf(selectedIds[0]) : undefined;
  const nameOf = (id: string) => all.find((f) => f.flower_id === id)?.name ?? id;

  return (
    <Screen>
      <NavBar
        title="AI 인식 결과"
        right={
          <Pressable hitSlop={8} onPress={() => router.navigate('/scan')}>
            <Icon name="close" />
          </Pressable>
        }
      />
      <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-3">
        <View className="h-[230px] overflow-hidden rounded-2xl bg-gold-soft">
          {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : null}
        </View>

        {flowers.loading ? (
          <Loading />
        ) : flowers.error ? (
          <ErrorBox message={flowers.error} onRetry={flowers.reload} />
        ) : prediction.loading ? (
          <View className="items-center gap-3 py-8">
            <Loading className="" />
            <Text className="text-body text-muted">AI가 사진에서 꽃을 찾고 있어요…</Text>
          </View>
        ) : (
          <>
            {/* 고른 꽃 이름 + 일치도 */}
            <View className="gap-2.5">
              <Text className="text-display font-bold text-ink">
                {selected.length ? selected.map((f) => f.name).join(' · ') : '꽃을 골라 주세요'}
              </Text>
              {confidence !== undefined ? (
                <View className="flex-row items-center gap-2.5">
                  <Text className="text-caption text-muted">일치도</Text>
                  <View className="h-2 flex-1 overflow-hidden rounded bg-line">
                    <View className="h-2 rounded bg-primary" style={{ width: `${Math.round(confidence * 100)}%` }} />
                  </View>
                  <Text className="text-label font-medium text-primary">{Math.round(confidence * 100)}%</Text>
                </View>
              ) : null}
              {prediction.error && !picked ? (
                // 인식 실패: 이유 + 다시 시도. 아래 목록에서 직접 고를 수도 있다
                <View className="flex-row items-center gap-3 rounded-card bg-surface-alt px-4 py-3">
                  <Text className="flex-1 text-label text-muted">
                    {prediction.error} 아래에서 직접 골라도 돼요.
                  </Text>
                  <Button title="다시 인식" size="sm" variant="outline" onPress={prediction.reload} />
                </View>
              ) : unsure && !picked ? (
                <Text className="text-body text-muted">
                  AI가 어떤 꽃인지 확신하지 못했어요. 아래에서 비슷한 꽃을 골라 주세요.
                </Text>
              ) : (
                <Text className="text-label text-muted">꽃다발에 있는 꽃을 모두 골라 주세요. 다시 누르면 빠져요.</Text>
              )}
            </View>

            {/* AI 추천과 직접 고르기를 나눠 보여 준다 (둘 다 여러 개 선택, 다시 누르면 빠짐) */}
            <View className="gap-3">
              {candidates.length ? (
                <View className="gap-2">
                  <Text className="text-label font-medium text-muted">AI 추천</Text>
                  <View className="flex-row flex-wrap gap-2">
                    {candidates.map((c) => (
                      <Chip
                        key={c.flower_id}
                        label={nameOf(c.flower_id)}
                        selected={selectedIds.includes(c.flower_id)}
                        onPress={() => toggle(c.flower_id)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              <View className="gap-2 border-t border-line pt-3">
                <Pressable
                  hitSlop={6}
                  onPress={() => setManualOpen(!manual)}
                  className="flex-row items-center gap-1 self-start active:opacity-60"
                  accessibilityRole="button">
                  <Text className="text-label font-medium text-ink">
                    {candidates.length ? '다른 꽃 직접 고르기' : '꽃 직접 고르기'}
                  </Text>
                  <View style={{ transform: [{ rotate: manual ? '-90deg' : '90deg' }] }}>
                    <Icon name="chevron-right" size={16} color="#1A1A1A" />
                  </View>
                </Pressable>
                {manual ? (
                  <View className="flex-row flex-wrap gap-2">
                    {/* AI 추천에 이미 있는 꽃은 빼고 보여 준다 */}
                    {all
                      .filter((f) => !candidates.some((c) => c.flower_id === f.flower_id))
                      .map((f) => (
                        <Chip
                          key={f.flower_id}
                          label={f.name}
                          selected={selectedIds.includes(f.flower_id)}
                          onPress={() => toggle(f.flower_id)}
                        />
                      ))}
                  </View>
                ) : null}
              </View>
            </View>

            {/* 고른 꽃마다 꽃말 · 특징 · 관리 */}
            {selected.map((f) => (
              <View key={f.flower_id} className="gap-3 rounded-card bg-surface-alt px-5 py-4">
                {selected.length > 1 ? <Text className="text-subtitle font-bold text-ink">{f.name}</Text> : null}
                <InfoLine label="꽃말" value={dots(f.meaning)} />
                <InfoLine label="특징" value={f.features} />
                <InfoLine label="관리" value={f.care_info} />
              </View>
            ))}

            <Text className="text-caption text-muted">
              비슷하게 생긴 꽃이나 여러 꽃이 섞인 꽃다발은 결과가 다를 수 있어요.
            </Text>
          </>
        )}

        <View className="gap-2.5">
          {/* QR 없이 기록 (POST /records/direct): 고른 꽃 전부 + 이 사진으로 기록하기 화면 */}
          <Button
            title="이 꽃다발로 기록하기"
            disabled={!selectedIds.length}
            onPress={() =>
              router.push({
                pathname: '/recognize/record',
                params: { flowers: selectedIds.join(','), photo: photo ?? '' },
              })
            }
          />
          {!selectedIds.length ? (
            <Text className="text-center text-caption text-muted">꽃을 고르면 기록할 수 있어요.</Text>
          ) : null}
          <Button title="다시 촬영하기" variant="outline" onPress={goBack} />
        </View>
      </ScrollView>
    </Screen>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start gap-3">
      <Text className="w-11 text-label font-medium text-muted">{label}</Text>
      <Text className="flex-1 text-body font-medium text-ink">{value}</Text>
    </View>
  );
}
