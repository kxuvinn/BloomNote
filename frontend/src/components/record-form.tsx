import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';

import { addRecordImage, ApiError, createRecord, type Flower, type LocalPhoto } from '@/api';
import { FlowerBox } from '@/components/flower-art';
import { Button } from '@/components/ui/button';
import { Chip, Pill } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { today } from '@/lib/format';

const REASONS = ['생일', '졸업', '기념일', '감사', '위로', '축하', '기타'];
const MAX_PHOTOS = 5;
const MAX_MEMO = 300;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type Props = {
  /** QR 카드의 access_token (기록이 이 꽃다발에 연결됨) */
  token: string;
  /** QR에서 불러온 꽃 */
  flowers: Flower[];
  /** 저장이 끝나면 (만든 기록 id) */
  onSaved: (recordId: string) => void;
};

/**
 * 피그마 C-01 꽃다발 기록하기 입력 폼 (POST /records → 사진은 POST /records/{id}/images)
 * 플라워 카드의 "내 기록" 탭에서 쓴다. 날짜 · 선물한 사람 · 이유 · 메모를 다 채우면 저장 버튼이 켜진다.
 */
export function RecordForm({ token, flowers, onSaved }: Props) {
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [date, setDate] = useState(today());
  const [giver, setGiver] = useState('');
  const [reason, setReason] = useState<string | null>(null);
  const [memo, setMemo] = useState('');
  const [saving, setSaving] = useState(false);

  const filled = DATE_RE.test(date) && !!giver.trim() && !!reason && !!memo.trim();

  const addPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      quality: 0.8, // jpg로 압축 (서버는 jpg/png, 10MB 이하만 받음)
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
    });
    if (result.canceled) return;
    const picked = result.assets.map((a) => ({ uri: a.uri, mimeType: a.mimeType }));
    setPhotos((prev) => [...prev, ...picked].slice(0, MAX_PHOTOS));
  };

  const save = async () => {
    if (!filled) return;
    setSaving(true); // 버튼 연타로 같은 기록이 여러 개 생기지 않게
    try {
      const record = await createRecord({
        access_token: token,
        title: `${reason} 꽃다발`,
        giver_name: giver.trim(),
        received_date: date,
        reason,
        memo: memo.trim(),
      });
      // 사진은 기록을 만든 뒤 한 장씩 올린다. 실패해도 기록은 남김
      const failed = (
        await Promise.allSettled(photos.map((p) => addRecordImage(record.record_id, p)))
      ).filter((r) => r.status === 'rejected').length;
      if (failed) Alert.alert('사진 일부를 올리지 못했어요', `${failed}장은 저장되지 않았어요.`);
      onSaved(record.record_id);
    } catch (e) {
      Alert.alert('저장하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-4" keyboardShouldPersistTaps="handled">
        {/* QR에서 불러온 꽃 */}
        <View className="gap-2.5 rounded-card bg-sage-soft p-4">
          <View className="flex-row items-center gap-1.5">
            <Icon name="check" size={18} color="#2F7752" />
            <Text className="text-body font-medium text-sage">QR 꽃 정보 불러옴</Text>
          </View>
          <View className="flex-row flex-wrap gap-1.5">
            {flowers.map((f) => (
              <Pill key={f.flower_id} label={f.name} tone="sage" />
            ))}
          </View>
        </View>

        {/* 꽃다발 사진 */}
        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-subtitle font-bold text-ink">꽃다발 사진</Text>
            <Text className="text-label font-medium text-muted">
              {photos.length}/{MAX_PHOTOS}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2.5">
            {photos.length < MAX_PHOTOS && (
              <Pressable
                onPress={addPhoto}
                className="size-24 items-center justify-center gap-1 rounded-card border-[1.5px] border-dashed border-primary bg-surface active:opacity-70">
                <Icon name="camera" size={24} color="#D9475C" />
                <Text className="text-caption text-primary">사진 추가</Text>
              </Pressable>
            )}
            {photos.map((p, i) => (
              <Pressable key={p.uri} onLongPress={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}>
                <Image source={{ uri: p.uri }} style={{ width: 96, height: 96, borderRadius: 14 }} contentFit="cover" />
              </Pressable>
            ))}
            {/* 사진이 없을 땐 꽃 그림으로 자리 표시 */}
            {photos.length === 0 && flowers[0] ? (
              <>
                <FlowerBox bouquet size={96} art={80} />
                <FlowerBox flowerId={flowers[0].flower_id} size={96} art={70} />
              </>
            ) : null}
          </ScrollView>
        </View>

        <TextField
          label="선물받은 날짜"
          value={date}
          onChangeText={setDate}
          placeholder="2026-02-14"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          right={<Icon name="calendar" size={20} color="#8E8E8E" />}
        />
        <TextField
          label="선물한 사람"
          value={giver}
          onChangeText={setGiver}
          placeholder="민지"
          maxLength={50}
          right={<Icon name="user" size={20} color="#8E8E8E" />}
        />

        {/* 선물받은 이유 */}
        <View className="gap-2.5">
          <Text className="text-label font-medium text-muted">선물받은 이유</Text>
          <View className="flex-row flex-wrap gap-2">
            {REASONS.map((r) => (
              <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(reason === r ? null : r)} />
            ))}
          </View>
        </View>

        <TextField
          label="메모"
          value={memo}
          onChangeText={setMemo}
          placeholder="이 꽃다발에 대한 기억을 남겨 보세요"
          multiline
          maxLength={MAX_MEMO}
          counter={`${memo.length}/${MAX_MEMO}`}
        />

        <Button title="내 꽃다발로 기록하기" className="mt-1" loading={saving} disabled={!filled} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
