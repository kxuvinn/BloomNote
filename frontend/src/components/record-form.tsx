import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';

import {
  addRecordImage,
  ApiError,
  createRecord,
  toAbsoluteUrl,
  updateRecord,
  type FlowerRecord,
  type LocalPhoto,
} from '@/api';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { formatDate, today } from '@/lib/format';

const REASONS = ['생일', '졸업', '기념일', '감사', '위로', '축하', '기타'];
const MAX_PHOTOS = 5;
const MAX_MEMO = 300;

/** Date → "YYYY-MM-DD" (폰 시간대 기준 날짜) */
function ymd(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type Props = {
  /** 저장이 끝나면 (기록 id) */
  onSaved: (recordId: string) => void;
} & (
  | /** 새 기록: QR 카드의 access_token (기록이 이 꽃다발에 연결됨) */ { token: string; record?: undefined }
  | /** 기록 수정: 이미 있는 기록 */ { record: FlowerRecord; token?: undefined }
);

/**
 * 피그마 C-01 꽃다발 기록하기 입력 폼
 * - 새 기록: POST /records (플라워 카드의 "내 기록" 탭) / 수정: PATCH /records/{id} (기록 수정 화면)
 * - 새로 고른 사진은 저장 뒤 POST /records/{id}/images로 한 장씩 올린다
 * 선물한 사람 · 이유 · 메모를 다 채우면 아래 고정 버튼이 켜진다 (사진은 선택)
 */
export function RecordForm({ token, record, onSaved }: Props) {
  const saved = record?.images ?? []; // 이미 올린 사진 (수정 때)
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [date, setDate] = useState(record?.received_date ?? today());
  const [giver, setGiver] = useState(record?.giver_name ?? '');
  const [reason, setReason] = useState<string | null>(record?.reason ?? null);
  const [memo, setMemo] = useState(record?.memo ?? '');
  const [saving, setSaving] = useState(false);
  const room = MAX_PHOTOS - saved.length - photos.length; // 더 올릴 수 있는 장수

  const filled = !!giver.trim() && !!reason && !!memo.trim();

  const addPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images',
      quality: 0.8, // jpg로 압축 (서버는 jpg/png, 10MB 이하만 받음)
      allowsMultipleSelection: true,
      selectionLimit: room,
    });
    if (result.canceled) return;
    const picked = result.assets.map((a) => ({ uri: a.uri, mimeType: a.mimeType }));
    setPhotos((prev) => [...prev, ...picked].slice(0, MAX_PHOTOS - saved.length));
  };

  const save = async () => {
    if (!filled) return;
    setSaving(true); // 버튼 연타로 같은 기록이 여러 개 생기지 않게
    try {
      const body = {
        title: `${reason} 꽃다발`,
        giver_name: giver.trim(),
        received_date: date,
        reason,
        memo: memo.trim(),
      };
      const result = record
        ? await updateRecord(record.record_id, body)
        : await createRecord({ access_token: token!, ...body });
      // 사진은 기록을 저장한 뒤 한 장씩 올린다. 실패해도 기록은 남김
      const failed = (
        await Promise.allSettled(photos.map((p) => addRecordImage(result.record_id, p)))
      ).filter((r) => r.status === 'rejected').length;
      if (failed) Alert.alert('사진 일부를 올리지 못했어요', `${failed}장은 저장되지 않았어요.`);
      onSaved(result.record_id);
    } catch (e) {
      Alert.alert('저장하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
      setSaving(false);
    }
  };

  return (
    // 안드로이드도 padding: 화면이 상태바 아래까지 그려지는(edge-to-edge) 앱이라 키보드가 칸을 가리지 않게
    <KeyboardAvoidingView className="flex-1" behavior="padding">
      <ScrollView contentContainerClassName="gap-5 px-6 pb-6 pt-4" keyboardShouldPersistTaps="handled">
        {/* 꽃다발 사진 */}
        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-subtitle font-bold text-ink">꽃다발 사진</Text>
            <Text className="text-label font-medium text-muted">
              {saved.length + photos.length}/{MAX_PHOTOS}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2.5">
            {room > 0 && (
              <Pressable
                onPress={addPhoto}
                className="size-24 items-center justify-center gap-1 rounded-card border-[1.5px] border-dashed border-primary bg-surface active:opacity-70">
                <Icon name="camera" size={24} color="#D9475C" />
                <Text className="text-caption text-primary">사진 추가</Text>
              </Pressable>
            )}
            {saved.map((img) => (
              <Image
                key={img.image_id}
                source={{ uri: toAbsoluteUrl(img.image_url) }}
                style={{ width: 96, height: 96, borderRadius: 14 }}
                contentFit="cover"
              />
            ))}
            {photos.map((p, i) => (
              <Pressable key={p.uri} onLongPress={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}>
                <Image source={{ uri: p.uri }} style={{ width: 96, height: 96, borderRadius: 14 }} contentFit="cover" />
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <DateField value={date} onChange={setDate} />
        <TextField
          label="선물한 사람"
          value={giver}
          onChangeText={setGiver}
          maxLength={50}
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

      </ScrollView>

      {/* 화면 아래 고정 버튼 */}
      <View className="border-t border-line bg-surface px-6 pb-2 pt-3">
        <Button
          title={record ? '수정 완료' : '내 꽃다발로 기록하기'}
          loading={saving}
          disabled={!filled}
          onPress={save}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

/** 피그마 "선물받은 날짜" 칸: 2026.02.14 (토). 누르면 달력 (오늘 이후는 고를 수 없음) */
function DateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false); // iOS: 칸 아래에 달력 펼치기
  const current = new Date(`${value}T00:00:00`);

  const press = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        maximumDate: new Date(),
        onChange: (e, d) => e.type === 'set' && d && onChange(ymd(d)),
      });
    } else {
      setOpen((o) => !o);
    }
  };

  return (
    <View className="gap-2">
      <Text className="text-label font-medium text-muted">선물받은 날짜</Text>
      <Pressable
        onPress={press}
        className={`h-[52px] flex-row items-center rounded-card border bg-surface pl-4 pr-3.5 active:opacity-70 ${
          open ? 'border-primary' : 'border-line'
        }`}>
        <Text className="flex-1 text-body text-ink">{formatDate(value, true)}</Text>
        <Icon name="calendar" size={20} color="#8E8E8E" />
      </Pressable>
      {open ? (
        <DateTimePicker
          value={current}
          mode="date"
          display="inline"
          locale="ko-KR"
          maximumDate={new Date()}
          accentColor="#D9475C"
          onChange={(_, d) => {
            if (d) onChange(ymd(d));
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}
