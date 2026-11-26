import { View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';

type Props = {
  /** 피그마 섹션 이름 (예: "C. 꽃다발 기록 · 아카이브") */
  figma: string;
  /** 이 화면에 들어갈 기능 목록 */
  todo: string[];
};

/**
 * UI가 아직 확정 안 된 화면에 임시로 넣는 안내 박스.
 * 화면을 실제로 만들 때 이 컴포넌트를 지우면 된다.
 */
export function Placeholder({ figma, todo }: Props) {
  return (
    <View className="mx-6 mt-4 gap-3 rounded-2xl border border-dashed border-line bg-gold-soft p-5">
      <View className="flex-row items-center gap-2">
        <Icon name="sparkle" size={18} color="#D9475C" />
        <Text className="text-subtitle font-bold text-ink">UI 확정 전</Text>
      </View>
      <Text className="text-label text-muted">피그마: {figma}</Text>
      <View className="gap-1">
        {todo.map((item) => (
          <Text key={item} className="text-body text-ink">
            • {item}
          </Text>
        ))}
      </View>
    </View>
  );
}
