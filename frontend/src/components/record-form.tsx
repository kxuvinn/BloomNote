import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import {
  addRecordImage,
  ApiError,
  createDirectRecord,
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
import { FieldLabel, TextField } from '@/components/ui/text-field';
import { editExample } from '@/lib/example-store';
import type { ExampleBouquet } from '@/lib/examples';
import { formatDate, today } from '@/lib/format';

const REASONS = ['생일', '졸업', '기념일', '감사', '위로', '축하', '기타'];
/** "기타"를 고르면 이유를 직접 쓴다 */
const ETC = '기타';
const MAX_PHOTOS = 5;
const MAX_MEMO = 300;
/** 사진 칸 한 변 (px). '사진 추가' 버튼과 미리보기 사진을 같은 크기로 맞춘다 */
const THUMB = 96;

/** Date → "YYYY-MM-DD" (폰 시간대 기준 날짜) */
function ymd(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type Props = {
  /** 저장이 끝나면 (기록 id) */
  onSaved: (recordId: string) => void;
} & (
  | /** 새 기록: QR 카드의 access_token (기록이 이 꽃다발에 연결됨) */ { token: string; record?: undefined; example?: undefined; flowerIds?: undefined }
  | /** 새 기록 (QR 없이): 고른 꽃 종류 + AI 인식에 쓴 사진(처음부터 사진 칸에 들어감) */ { flowerIds: string[]; photo?: LocalPhoto; token?: undefined; record?: undefined; example?: undefined }
  | /** 기록 수정: 이미 있는 기록 */ { record: FlowerRecord; token?: undefined; example?: undefined; flowerIds?: undefined }
  | /** 시연용 꽃다발 수정: 이 폰에만 저장 (사진은 바꿀 수 없음) */ { example: ExampleBouquet; token?: undefined; record?: undefined; flowerIds?: undefined }
);

/**
 * 피그마 C-01 꽃다발 기록하기 입력 폼
 * - 새 기록: POST /records (QR 플라워 카드 → 기록 남기기 화면) / 수정: PATCH /records/{id} (기록 수정 화면)
 * - QR 없이 새 기록: POST /records/direct (AI 인식 결과 → 이 꽃다발로 기록하기). 인식에 쓴 사진이 미리 들어간다
 * - 새로 고른 사진은 저장 뒤 POST /records/{id}/images로 한 장씩 올린다
 * - 시연용 꽃다발 수정: 서버가 아니라 이 폰에 저장 (lib/example-store)
 * 필수(*): 날짜 · 선물한 사람 · 받은 이유. 다 채우면 아래 고정 버튼이 켜진다 (꽃다발 이름 · 메모 · 사진은 선택)
 * 꽃다발 이름을 비우면 받은 이유로 "생일 꽃다발"처럼 붙인다
 */
export function RecordForm(props: Props) {
  const { token, record, example, flowerIds, onSaved } = props;
  const saved = record?.images ?? []; // 이미 올린 사진 (수정 때)
  const examplePhotos = example?.photos ?? []; // 시연용 사진 (보기만)
  const [photos, setPhotos] = useState<LocalPhoto[]>(flowerIds && props.photo ? [props.photo] : []);
  const [date, setDate] = useState(record?.received_date ?? example?.date ?? today());
  const [giver, setGiver] = useState(record?.giver_name ?? example?.giver ?? '');
  // 목록에 없는 이유로 저장된 기록은 "기타" + 직접 쓴 글로 불러온다
  const savedReason = record?.reason ?? example?.reason ?? null;
  // 꽃다발 이름: 이유로 자동으로 붙은 이름("졸업 꽃다발")이면 빈칸으로 불러온다 (이유를 바꾸면 이름도 따라 바뀌게)
  const savedTitle = record?.title ?? example?.title ?? '';
  const [name, setName] = useState(savedTitle === `${savedReason} 꽃다발` ? '' : savedTitle);
  const custom = !!savedReason && !REASONS.includes(savedReason);
  const [reason, setReason] = useState<string | null>(custom ? ETC : savedReason);
  const [etc, setEtc] = useState(custom ? savedReason : '');
  const [memo, setMemo] = useState(record?.memo ?? example?.memo ?? '');
  const [saving, setSaving] = useState(false);
  const room = example ? 0 : MAX_PHOTOS - saved.length - photos.length; // 더 올릴 수 있는 장수

  // 실제로 저장할 이유: "기타"면 직접 쓴 글
  const finalReason = reason === ETC ? etc.trim() : reason;
  // 이름을 안 쓰면 받은 이유로 "생일 꽃다발"
  const autoTitle = finalReason ? `${finalReason} 꽃다발` : '';
  const finalTitle = name.trim() || autoTitle;
  // 필수: 날짜(기본 오늘) · 선물한 사람 · 받은 이유. 꽃다발 이름 · 메모 · 사진은 선택
  const filled = !!giver.trim() && !!finalReason;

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
      if (example) {
        // 이유를 그대로 두면 원래 제목 유지
        await editExample(example.id, {
          title: finalTitle,
          giver: giver.trim(),
          date,
          reason: finalReason!,
          memo: memo.trim() || undefined,
        });
        onSaved(example.id);
        return;
      }
      const body = {
        title: finalTitle,
        giver_name: giver.trim(),
        received_date: date,
        reason: finalReason,
        memo: memo.trim() || null,
      };
      const result = record
        ? await updateRecord(record.record_id, body)
        : flowerIds
          ? await createDirectRecord({ flower_ids: flowerIds, ...body })
          : await createRecord({ access_token: token!, ...body });
      // 사진은 기록을 저장한 뒤 한 장씩 올린다. 실패해도 기록은 남김
      const failed = (await Promise.allSettled(photos.map((p) => addRecordImage(result.record_id, p)))).filter(
        (r) => r.status === 'rejected',
      ).length;
      if (failed) Alert.alert('사진 일부를 올리지 못했어요', `${failed}장은 저장되지 않았어요.`);
      onSaved(result.record_id);
    } catch (e) {
      Alert.alert('저장하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
      setSaving(false);
    }
  };

  return (
    // 키보드가 올라오면 입력 중인 칸(메모 등)이 키보드 위로 보이게 자동 스크롤, 아래 기록 버튼은 제자리
    <View className="flex-1">
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 20, paddingHorizontal: 24, paddingBottom: 24, paddingTop: 16 }}>
        {/* 꽃다발 사진 */}
        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-subtitle font-bold text-ink">꽃다발 사진</Text>
            <Text className="text-label font-medium text-muted">
              {example ? examplePhotos.length : saved.length + photos.length}/{MAX_PHOTOS}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2.5">
            {room > 0 && (
              <Pressable
                onPress={addPhoto}
                style={{ width: THUMB, height: THUMB, borderRadius: 14 }}
                className="items-center justify-center gap-1 border-[1.5px] border-dashed border-primary bg-surface active:opacity-70">
                <Icon name="camera" size={24} color="#D9475C" />
                <Text className="text-caption text-primary">사진 추가</Text>
              </Pressable>
            )}
            {examplePhotos.map((src, i) => (
              <Image key={i} source={src} style={{ width: THUMB, height: THUMB, borderRadius: 14 }} contentFit="cover" />
            ))}
            {saved.map((img) => (
              <Image
                key={img.image_id}
                source={{ uri: toAbsoluteUrl(img.image_url) }}
                style={{ width: THUMB, height: THUMB, borderRadius: 14 }}
                contentFit="cover"
              />
            ))}
            {photos.map((p, i) => (
              <Pressable key={p.uri} onLongPress={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}>
                <Image
                  source={{ uri: p.uri }}
                  style={{ width: THUMB, height: THUMB, borderRadius: 14 }}
                  contentFit="cover"
                />
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* 순서: 꽃다발 이름 - 날짜 - 선물한 사람 - 받은 이유 - 메모 */}
        <TextField
          label="꽃다발 이름"
          value={name}
          onChangeText={setName}
          // 비워 두면 받은 이유로 이름이 붙는다 (이유를 고르면 그 이름을 미리 보여줌)
          placeholder={autoTitle ? `비우면 '${autoTitle}'로 입력돼요` : '비우면 받은 이유로 입력돼요'}
          maxLength={30}
        />
        <DateField value={date} onChange={setDate} />
        <TextField
          label="선물한 사람"
          required
          value={giver}
          onChangeText={setGiver}
          placeholder="누구에게 받은 꽃다발인가요?"
          maxLength={50}
        />

        {/* 선물받은 이유 */}
        <View className="gap-2.5">
          <FieldLabel label="선물받은 이유" required />
          <View className="flex-row flex-wrap gap-2">
            {REASONS.map((r) => (
              <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(reason === r ? null : r)} />
            ))}
          </View>
          {reason === ETC ? (
            <TextField
              value={etc}
              onChangeText={setEtc}
              placeholder="어떤 날 받은 꽃다발인가요? (예: 승진, 이사)"
              maxLength={20}
              autoFocus={!custom}
            />
          ) : null}
        </View>

        <TextField
          label="메모"
          value={memo}
          onChangeText={setMemo}
          placeholder="이 꽃다발에 대한 기억을 남겨 보세요"
          multiline
          minHeight={100} // 300자까지 쓰는 칸이라 처음부터 조금 넉넉하게
          maxLength={MAX_MEMO}
          counter={`${memo.length}/${MAX_MEMO}`}
        />
      </KeyboardAwareScrollView>

      {/* 화면 아래 고정 버튼 */}
      <View className="border-t border-line bg-surface px-6 pb-2 pt-3">
        <Button
          title={record || example ? '수정 완료' : '내 꽃다발로 기록하기'}
          loading={saving}
          disabled={!filled}
          onPress={save}
        />
      </View>
    </View>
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
      <FieldLabel label="선물받은 날짜" required />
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
