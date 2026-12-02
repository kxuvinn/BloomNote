import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, deleteRecord } from '@/api';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { deleteExample } from '@/lib/example-store';

type Props = {
  /** 삭제가 끝난 뒤 (화면 닫기, 다시 불러오기 등) */
  onDeleted: () => void;
} & (
  | /** 서버에 저장된 내 기록 */ { recordId: string; exampleId?: undefined }
  | /** 시연용 꽃다발 (수정 · 삭제는 이 폰에만 저장) */ { exampleId: string; recordId?: undefined }
);

/**
 * 오른쪽 위 ⋯ 메뉴: 누르면 바로 아래에 작은 메뉴(수정하기 · 삭제하기)가 펼쳐진다
 * 삭제는 가운데 확인 창을 한 번 더 띄운다. (내 기록이 있는 플라워 카드 · 꽃다발 상세)
 * 아이콘 파일은 피그마 원본만 두기로 해서, 점 세 개는 직접 그린다
 */
export function RecordMenu({ recordId, exampleId, onDeleted }: Props) {
  const { top } = useSafeAreaInsets();
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const edit = () => {
    setMenu(false);
    router.push({ pathname: '/records/edit', params: recordId ? { id: recordId } : { example: exampleId } });
  };

  const remove = async () => {
    setDeleting(true);
    try {
      if (recordId) await deleteRecord(recordId);
      else await deleteExample(exampleId!);
      setConfirm(false);
      onDeleted();
    } catch (e) {
      Alert.alert('삭제하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Pressable
        hitSlop={12}
        onPress={() => setMenu(true)}
        className="h-6 w-6 flex-row items-center justify-center gap-[3px] active:opacity-60">
        {[0, 1, 2].map((i) => (
          <View key={i} className="size-1 rounded-full bg-ink" />
        ))}
      </Pressable>

      {/* 작은 메뉴: ⋯ 바로 아래 오른쪽에. 바깥을 누르면 닫힘 */}
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable className="flex-1" onPress={() => setMenu(false)}>
          <View
            style={{ top: top + 44, boxShadow: '0px 6px 20px rgba(0,0,0,0.12)' }}
            className="absolute right-5 w-[148px] overflow-hidden rounded-card border border-line bg-surface">
            <MenuItem label="수정하기" onPress={edit} />
            <View className="h-px bg-line" />
            <MenuItem
              label="삭제하기"
              danger
              onPress={() => {
                setMenu(false);
                setConfirm(true);
              }}
            />
          </View>
        </Pressable>
      </Modal>

      {/* 삭제 확인 창 */}
      <Modal visible={confirm} transparent animationType="fade" onRequestClose={() => setConfirm(false)}>
        <View className="flex-1 items-center justify-center px-8" style={{ backgroundColor: 'rgba(26,26,26,0.4)' }}>
          <View className="w-full gap-2 rounded-2xl bg-surface px-6 pb-5 pt-7">
            <Text className="text-center text-title font-bold text-ink">기록을 삭제할까요?</Text>
            <Text className="text-center text-body text-muted">삭제한 기록은 되돌릴 수 없어요.</Text>
            <View className="mt-4 flex-row gap-2.5">
              <Button title="취소" variant="outline" className="flex-1" onPress={() => setConfirm(false)} />
              <Button title="삭제" className="flex-1" loading={deleting} onPress={remove} />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function MenuItem({ label, danger, onPress }: { label: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} className="px-4 py-3.5 active:bg-surface-alt">
      <Text className={`text-body font-medium ${danger ? 'text-primary' : 'text-ink'}`}>{label}</Text>
    </Pressable>
  );
}
