import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
};

/** 피그마 🧩 Chip: 회색(기본) / 검정(선택) 선택 칩 */
export function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className={`rounded-lg px-3.5 py-2 active:opacity-70 ${selected ? 'bg-ink' : 'bg-surface-alt'}`}>
      <Text className={`text-label font-medium ${selected ? 'text-on-primary' : 'text-ink'}`}>{label}</Text>
    </Pressable>
  );
}

const PILL = {
  primary: { box: 'bg-primary-soft', text: 'text-primary' },
  'primary-on-white': { box: 'bg-surface', text: 'text-primary' },
  sage: { box: 'bg-surface', text: 'text-sage' },
  muted: { box: 'bg-surface-alt', text: 'text-muted' },
};

type PillProps = {
  label: string;
  tone?: keyof typeof PILL;
  /** caption: 12px 작은 글자 */
  small?: boolean;
  className?: string;
};

/** 피그마 Pill: 꽃말·태그처럼 누를 수 없는 작은 라벨 */
export function Pill({ label, tone = 'primary', small, className = '' }: PillProps) {
  const t = PILL[tone];
  return (
    <View className={`self-start rounded-md px-2.5 py-1 ${t.box} ${className}`}>
      <Text className={`${small ? 'text-caption' : 'text-label font-medium'} ${t.text}`}>{label}</Text>
    </View>
  );
}
