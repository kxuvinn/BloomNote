import { Pressable, Text, View } from 'react-native';

type Props = { title: string; onPressMore?: () => void };

/** "꽃 도감 ........ 전체 보기" 같은 섹션 제목 줄 */
export function SectionHeader({ title, onPressMore }: Props) {
  return (
    <View className="mb-3 flex-row items-center justify-between">
      <Text className="text-subtitle font-bold text-ink">{title}</Text>
      {onPressMore && (
        <Pressable hitSlop={8} onPress={onPressMore}>
          <Text className="text-label text-muted">전체 보기</Text>
        </Pressable>
      )}
    </View>
  );
}
