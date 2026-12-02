import { View } from 'react-native';

import { Text } from '@/components/ui/text';

const STEPS = ['1. 사진 · 꽃 선택', '2. 정보 확인', '3. QR 발급'];

/**
 * 사장님 QR 만들기 단계 표시 (꽃다발 등록 · QR 발급 화면)
 * 지난 단계 초록 / 지금 빨강 / 남은 단계 회색. current가 STEPS 길이면 전부 완료(초록)
 */
export function BouquetSteps({ current }: { current: number }) {
  return (
    <View className="flex-row gap-2">
      {STEPS.map((label, i) => {
        // 클래스는 통째로 써야 Tailwind가 만듦
        const look =
          i < current
            ? { bar: 'bg-sage', text: 'text-sage' }
            : i === current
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
  );
}
