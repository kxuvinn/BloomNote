import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { getFlowers, predictFlower } from '@/api';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { goBack, NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi } from '@/hooks/use-api';
import { dots } from '@/lib/format';

/** 피그마 B-04 AI 꽃 인식 결과 (POST /vision/predict/upload) */
export default function RecognizeResult() {
  const { uri } = useLocalSearchParams<{ uri: string }>();
  const prediction = useApi(() => predictFlower({ uri }), [uri]);
  const flowers = useApi(() => getFlowers());

  // 사용자가 고른 꽃 (없으면 AI가 고른 꽃)
  const [picked, setPicked] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState<boolean | null>(null);

  const all = flowers.data?.items ?? [];
  const candidates = prediction.data?.candidates ?? [];
  // AI가 확신하지 못했으면(모르는 꽃이거나 일치도 60% 미만) 직접 선택을 처음부터 펼쳐 둔다
  const unsure = !!prediction.data && prediction.data.predicted_flower_id === null;
  const manual = manualOpen ?? unsure;
  const selectedId = picked ?? prediction.data?.predicted_flower_id ?? null;
  const selected = all.find((f) => f.flower_id === selectedId);
  const confidence = candidates.find((c) => c.flower_id === selectedId)?.confidence;
  const nameOf = (id: string) => all.find((f) => f.flower_id === id)?.name ?? id;

  const loading = prediction.loading || flowers.loading;
  const error = prediction.error ?? flowers.error;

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

        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorBox
            message={error}
            onRetry={() => {
              prediction.reload();
              flowers.reload();
            }}
          />
        ) : (
          <>
            {/* 이름 + 일치도 */}
            <View className="gap-2.5">
              <Text className="text-display font-bold text-ink">{selected?.name ?? '꽃을 골라 주세요'}</Text>
              {confidence !== undefined ? (
                <View className="flex-row items-center gap-2.5">
                  <Text className="text-caption text-muted">일치도</Text>
                  <View className="h-2 flex-1 overflow-hidden rounded bg-line">
                    <View className="h-2 rounded bg-primary" style={{ width: `${Math.round(confidence * 100)}%` }} />
                  </View>
                  <Text className="text-label font-medium text-primary">{Math.round(confidence * 100)}%</Text>
                </View>
              ) : null}
              {unsure && !picked ? (
                <Text className="text-body text-muted">
                  AI가 어떤 꽃인지 확신하지 못했어요. 아래에서 비슷한 꽃을 골라 주세요.
                </Text>
              ) : null}
            </View>

            {/* 후보 + 직접 선택 */}
            <View className="gap-2">
              <View className="flex-row flex-wrap gap-2">
                {candidates.map((c) => (
                  <Chip
                    key={c.flower_id}
                    label={nameOf(c.flower_id)}
                    selected={!manual && selectedId === c.flower_id}
                    onPress={() => {
                      setManualOpen(false);
                      setPicked(c.flower_id);
                    }}
                  />
                ))}
                <Chip label="직접 선택" selected={manual} onPress={() => setManualOpen(!manual)} />
              </View>
              {manual ? (
                <View className="flex-row flex-wrap gap-2">
                  {all.map((f) => (
                    <Chip
                      key={f.flower_id}
                      label={f.name}
                      selected={selectedId === f.flower_id}
                      onPress={() => setPicked(f.flower_id)}
                    />
                  ))}
                </View>
              ) : null}
            </View>

            {selected ? (
              <View className="gap-3 rounded-card bg-surface-alt px-5 py-4">
                <InfoLine label="꽃말" value={dots(selected.meaning)} />
                <InfoLine label="특징" value={selected.features} />
                <InfoLine label="관리" value={selected.care_info} />
              </View>
            ) : null}

            <Text className="text-caption text-muted">
              비슷하게 생긴 꽃이나 여러 꽃이 섞인 꽃다발은 결과가 다를 수 있어요.
            </Text>
          </>
        )}

        <View className="gap-2.5">
          {/* 기록은 QR(카드)로만 만들 수 있어서 피그마처럼 흐리게 둔다 */}
          <Button title="이 꽃다발로 기록하기" disabled />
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
