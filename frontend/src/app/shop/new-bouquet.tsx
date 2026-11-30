import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';

import { ApiError, approveBouquet, createBouquet, getFlowers, issueQr, predictFlower, type LocalPhoto } from '@/api';
import { BouquetSteps } from '@/components/bouquet-steps';
import { FlowerArt } from '@/components/flower-art';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi } from '@/hooks/use-api';
import { blankPhoto } from '@/lib/blank-photo';

/** 이 일치도 이상인 후보는 꽃다발에 들어 있다고 보고 자동 선택 (꽃다발은 여러 꽃이 섞여 있어서 1등만 고르지 않음) */
const AUTO_PICK = 0.3;
/** 사진 칸 비율(가로/세로) 범위: 이보다 긴 사진은 칸 안에 통째로 보이게(잘리지 않게) 줄인다 */
const MIN_RATIO = 3 / 4;
const MAX_RATIO = 16 / 9;

/** AI 인식 상태 */
type Ai =
  { state: 'idle' } | { state: 'loading' } | { state: 'done'; count: number } | { state: 'fail'; message: string };

/**
 * 피그마 F-06 꽃다발 등록
 * 사진 → AI 인식(POST /vision/predict/upload)으로 사용한 꽃 자동 선택 → 확인 후 발급
 * 발급: POST /bouquets → /approve → /qr → QR 화면(/shop/qr)으로 이동
 */
export default function NewBouquet() {
  const flowers = useApi(() => getFlowers());
  const [photo, setPhoto] = useState<LocalPhoto | null>(null);
  const [ratio, setRatio] = useState(4 / 3); // 고른 사진의 가로/세로
  const [selected, setSelected] = useState<string[]>([]);
  const [ai, setAi] = useState<Ai>({ state: 'idle' });
  const [issuing, setIssuing] = useState(false);
  const photoSeq = useRef(0); // 인식 중에 사진을 또 바꾸면 예전 결과는 버린다

  const step = selected.length ? 1 : 0;
  const names = (flowers.data?.items ?? []).filter((f) => selected.includes(f.flower_id)).map((f) => f.name);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const recognize = async (next: LocalPhoto) => {
    const seq = ++photoSeq.current;
    setAi({ state: 'loading' });
    try {
      const res = await predictFlower(next);
      if (seq !== photoSeq.current) return;
      const ids = res.candidates
        .filter((c) => c.flower_id === res.predicted_flower_id || c.confidence >= AUTO_PICK)
        .map((c) => c.flower_id);
      setSelected(ids);
      setAi({ state: 'done', count: ids.length });
    } catch (e) {
      if (seq !== photoSeq.current) return;
      setAi({
        state: 'fail',
        message: e instanceof ApiError ? e.message : '사진을 분석하지 못했어요.',
      });
    }
  };

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      quality: 0.8,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const next = { uri: asset.uri, mimeType: asset.mimeType };
    if (asset.width && asset.height) setRatio(asset.width / asset.height);
    setPhoto(next);
    recognize(next);
  };

  const issue = async () => {
    if (!selected.length) return;
    setIssuing(true);
    try {
      // 사진은 선택: 없으면 빈 사진을 대신 올린다 (서버가 사진을 꼭 받아서. 카드에서는 안 보임)
      const bouquet = await createBouquet(photo ?? blankPhoto(), selected);
      await approveBouquet(bouquet.bouquet_id);
      const qr = await issueQr(bouquet.bouquet_id);
      // 발급 화면에서 뒤로 가면 이 화면이 아니라 홈으로 가야 해서 replace
      router.replace({
        pathname: '/shop/qr',
        params: { url: qr.url, image: qr.image_url, names: names.join(' · ') },
      });
    } catch (e) {
      Alert.alert('QR을 발급하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
      setIssuing(false);
    }
  };

  return (
    <Screen>
      <NavBar title="QR 만들기" />
      <ScrollView contentContainerClassName="gap-6 px-6 pb-8 pt-3">
        <BouquetSteps current={step} />

        {/* 꽃다발 사진 (서버에서 필수) */}
        <View className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-subtitle font-bold text-ink">
              꽃다발 사진 <Text className="text-label font-medium text-muted">(선택)</Text>
            </Text>
            {photo ? <Text className="text-label font-medium text-muted">눌러서 바꾸기</Text> : null}
          </View>
          <Pressable
            onPress={pickPhoto}
            // 사진이 있으면 칸 높이를 사진 비율에 맞춘다 (위아래가 잘리지 않게)
            style={
              photo
                ? {
                    aspectRatio: Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio)),
                  }
                : { height: 200 }
            }
            className="items-center justify-center overflow-hidden rounded-card bg-surface-alt active:opacity-70">
            {photo ? (
              <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" />
            ) : (
              <View className="items-center gap-2">
                <Icon name="camera" size={28} color="#8E8E8E" />
                <Text className="text-body font-medium text-muted">사진을 올리면 AI가 꽃을 골라 드려요</Text>
                <Text className="text-caption text-muted">사진 없이 아래에서 꽃만 골라도 돼요</Text>
              </View>
            )}
          </Pressable>
        </View>

        {/* 사용한 꽃 */}
        <View className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-subtitle font-bold text-ink">사용한 꽃</Text>
            <Text className="text-label font-medium text-muted">{selected.length}종 선택됨</Text>
          </View>
          <AiNote ai={ai} />
          {flowers.loading ? (
            <Loading className="py-4" />
          ) : flowers.error ? (
            <ErrorBox message={flowers.error} onRetry={flowers.reload} />
          ) : (
            <View className="flex-row flex-wrap gap-2.5">
              {flowers.data?.items.map((f) => {
                const on = selected.includes(f.flower_id);
                return (
                  <Pressable
                    key={f.flower_id}
                    onPress={() => toggle(f.flower_id)}
                    className={`h-[108px] w-[31%] items-center justify-center gap-1 rounded-card active:opacity-70 ${
                      on ? 'border-[1.5px] border-primary bg-primary-soft' : 'bg-surface-alt'
                    }`}>
                    <FlowerArt flowerId={f.flower_id} size={60} />
                    <Text className={`text-label font-medium ${on ? 'text-primary' : 'text-ink'}`}>{f.name}</Text>
                    {on ? (
                      <View className="absolute right-2 top-2 size-5 items-center justify-center rounded-full bg-primary">
                        <Icon name="check" size={12} color="#FFFFFF" />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* 화면 아래 고정 버튼 */}
      <View className="gap-2 border-t border-line bg-surface px-6 pb-2 pt-3">
        <Text className="text-center text-caption text-muted">
          {selected.length ? '꽃 구성을 확인한 뒤 QR을 발급해 주세요' : '사용한 꽃을 골라 주세요'}
        </Text>
        <Button
          title="QR 발급하기"
          disabled={!selected.length || ai.state === 'loading'}
          loading={issuing}
          onPress={issue}
        />
      </View>
    </Screen>
  );
}

/** AI 인식 결과 한 줄 안내 */
function AiNote({ ai }: { ai: Ai }) {
  if (ai.state === 'idle') return null;
  if (ai.state === 'loading') {
    return (
      <View className="flex-row items-center gap-2 rounded-card bg-surface-alt px-4 py-3">
        <ActivityIndicator size="small" color="#D9475C" />
        <Text className="text-label text-muted">AI가 사진에서 꽃을 찾고 있어요…</Text>
      </View>
    );
  }
  const found = ai.state === 'done' && ai.count > 0;
  const text =
    ai.state === 'fail'
      ? `${ai.message} 사용한 꽃을 직접 골라 주세요.`
      : found
        ? 'AI가 사진에서 찾은 꽃을 골라 뒀어요. 다르면 눌러서 바꿔 주세요.'
        : 'AI가 꽃을 알아보지 못했어요. 사용한 꽃을 직접 골라 주세요.';
  return (
    <View className={`rounded-card px-4 py-3 ${found ? 'bg-sage-soft' : 'bg-surface-alt'}`}>
      <Text className={`text-label ${found ? 'text-sage' : 'text-muted'}`}>{text}</Text>
    </View>
  );
}
