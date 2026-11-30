import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';

type Props = {
  title: string;
  /** 오른쪽 회색 글자 (예: "3종") */
  right?: string;
  /** 있으면 오른쪽 글자를 눌러서 이동 (기본 글자 "전체 보기") */
  onPressMore?: () => void;
};

/** "꽃 도감 ........ 전체 보기" 같은 섹션 제목 줄 */
export function SectionHeader({ title, right, onPressMore }: Props) {
  const label = right ?? (onPressMore ? '전체 보기' : undefined);
  return (
    <View className="mb-3.5 flex-row items-center justify-between">
      <Text className="text-subtitle font-bold text-ink">{title}</Text>
      {label ? (
        <Pressable hitSlop={8} disabled={!onPressMore} onPress={onPressMore}>
          <Text className="text-label font-medium text-muted">{label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
