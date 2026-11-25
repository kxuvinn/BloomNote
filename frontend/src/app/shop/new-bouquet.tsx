import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, View } from 'react-native';

import {
  ApiError,
  approveBouquet,
  createBouquet,
  getFlowers,
  issueQr,
  toAbsoluteUrl,
  type LocalPhoto,
  type QrIssue,
} from '@/api';
import { FlowerArt } from '@/components/flower-art';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';

const STEPS = ['1. 꽃 선택', '2. 정보 확인', '3. QR 발급'];

/**
 * 피그마 F-06 꽃다발 등록 · QR 발급
 * 사진 + 꽃 선택 → POST /bouquets → /approve → /qr
 */
export default function NewBouquet() {
  const flowers = useApi(() => getFlowers());
  const [photo, setPhoto] = useState<LocalPhoto | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [issuing, setIssuing] = useState(false);
  const [qr, setQr] = useState<QrIssue | null>(null);

  const step = qr ? 2 : photo && selected.length ? 1 : 0;
  const names = (flowers.data?.items ?? []).filter((f) => selected.includes(f.flower_id)).map((f) => f.name);

  const toggle = (id: string) => {
    if (qr) return; // 발급 후에는 이 화면에서 바꾸지 않음
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.8 });
    if (!result.canceled) setPhoto({ uri: result.assets[0].uri, mimeType: result.assets[0].mimeType });
  };

  const issue = async () => {
    if (!photo) return;
    setIssuing(true);
    try {
      const bouquet = await createBouquet(photo, selected);
      await approveBouquet(bouquet.bouquet_id);
      setQr(await issueQr(bouquet.bouquet_id));
    } catch (e) {
      Alert.alert('QR을 발급하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
    } finally {
      setIssuing(false);
    }
  };

  return (
    <Screen>
      <NavBar title="QR 만들기" />
      <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-3">
        {/* 단계 표시 */}
        <View className="flex-row gap-2">
          {STEPS.map((label, i) => {
            // 지난 단계: 초록 / 지금 단계: 빨강 / 남은 단계: 회색 (클래스는 통째로 써야 Tailwind가 만듦)
            const look =
              i < step
                ? { bar: 'bg-sage', text: 'text-sage' }
                : i === step
                  ? { bar: 'bg-primary', text: 'text-primary' }
                  : { bar: 'bg-line', text: 'text-muted' };
            return (
              <View key={label} className="flex-1 gap-2">
                <View className={`h-1 rounded-sm ${look.bar}`} />
                <Text className={`text-label font-medium ${look.text}`}>{label}</Text>
              </View>
            );
          })}
        </View>

        {/* 꽃다발 사진 (서버에서 필수) */}
        <View className="gap-3">
          <Text className="text-subtitle font-bold text-ink">꽃다발 사진</Text>
          <Pressable
            onPress={qr ? undefined : pickPhoto}
            className="h-[160px] items-center justify-center overflow-hidden rounded-card border border-line bg-surface active:opacity-70">
            {photo ? (
              <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
            ) : (
              <View className="items-center gap-1.5">
                <Ionicons name="add" size={20} color="#8E8E8E" />
                <Text className="text-label font-medium text-muted">사진 추가</Text>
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
                      on ? 'border-[1.5px] border-primary bg-primary-soft' : 'border border-line bg-surface'
                    }`}>
                    <FlowerArt flowerId={f.flower_id} size={60} />
                    <Text className={`text-label font-medium ${on ? 'text-primary' : 'text-ink'}`}>{f.name}</Text>
                    {on ? (
                      <View className="absolute right-2 top-2 size-5 items-center justify-center rounded-full bg-primary">
                        <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {qr ? (
          <QrResult qr={qr} names={names} />
        ) : (
          <>
            <Button title="QR 발급하기" disabled={!photo || !selected.length} loading={issuing} onPress={issue} />
            <Text className="text-center text-caption text-muted">
              꽃 구성을 확인한 뒤 QR을 발급해 주세요. 발급 후에도 꽃 정보는 수정할 수 있어요.
            </Text>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

/** 발급 결과: QR 이미지 + 인쇄(공유) · 링크 복사 */
function QrResult({ qr, names }: { qr: QrIssue; names: string[] }) {
  return (
    <View className="items-center gap-3 rounded-card border border-line bg-surface px-5 pb-5 pt-6">
      <Text className="text-center text-title font-bold text-ink">QR코드가 발급되었어요</Text>
      <Text className="text-center text-caption text-muted">
        {names.join(' · ')} 꽃다발 · 디지털 플라워 카드 생성 완료
      </Text>
      <View className="rounded-card border border-line bg-surface p-3.5">
        <Image source={{ uri: toAbsoluteUrl(qr.image_url) }} style={{ width: 148, height: 148 }} contentFit="contain" />
      </View>
      <View className="rounded-md bg-surface-alt px-2.5 py-1">
        <Text className="text-caption text-muted" numberOfLines={1}>
          {qr.access_token.slice(0, 12)}…
        </Text>
      </View>
      <View className="w-full flex-row gap-2.5">
        {/* 앱에서 바로 인쇄하는 기능은 아직 없어서, 공유 시트로 프린터·메신저에 보내게 한다 */}
        <Button title="인쇄하기" className="flex-1" onPress={() => Share.share({ message: qr.url })} />
        <Button
          title="링크 복사"
          variant="outline"
          className="flex-1"
          onPress={async () => {
            await Clipboard.setStringAsync(qr.url);
            Alert.alert('링크를 복사했어요');
          }}
        />
      </View>
    </View>
  );
}
