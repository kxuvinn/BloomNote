import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import { ApiError, deleteRecord } from '@/api';

type Props = {
  recordId: string;
  /** 삭제가 끝난 뒤 (화면 닫기, 다시 불러오기 등) */
  onDeleted: () => void;
};

/**
 * 오른쪽 위 ⋯ 메뉴: 수정하기 · 삭제하기 (내 기록이 있는 플라워 카드 · 꽃다발 상세)
 * 아이콘 파일은 피그마 원본만 두기로 해서, 점 세 개는 직접 그린다
 */
export function RecordMenu({ recordId, onDeleted }: Props) {
  const remove = () =>
    Alert.alert('기록을 삭제할까요?', '삭제한 기록은 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteRecord(recordId);
            onDeleted();
          } catch (e) {
            Alert.alert('삭제하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
          }
        },
      },
    ]);

  const open = () =>
    Alert.alert('내 기록', undefined, [
      { text: '수정하기', onPress: () => router.push({ pathname: '/records/edit', params: { id: recordId } }) },
      { text: '삭제하기', style: 'destructive', onPress: remove },
      { text: '취소', style: 'cancel' },
    ]);

  return (
    <Pressable hitSlop={12} onPress={open} className="h-6 w-6 flex-row items-center justify-center gap-[3px] active:opacity-60">
      {[0, 1, 2].map((i) => (
        <View key={i} className="size-1 rounded-full bg-ink" />
      ))}
    </Pressable>
  );
}
