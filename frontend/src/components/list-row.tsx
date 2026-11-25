import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

type Props = {
  icon?: ComponentProps<typeof Ionicons>['name'];
  title: string;
  /** 오른쪽 회색 글자 (개수 등) */
  value?: string;
  valueClassName?: string;
  onPress?: () => void;
};

/** 피그마 E-01 ListRow: [아이콘] 제목 ...... 값 [>] */
export function ListRow({ icon, title, value, valueClassName = 'text-muted', onPress }: Props) {
  return (
    <Pressable onPress={onPress} className="flex-row items-center gap-3 py-[11px] active:opacity-60">
      {icon ? <Ionicons name={icon} size={20} color="#1A1A1A" /> : null}
      <Text className="flex-1 text-body font-medium text-ink">{title}</Text>
      {value ? <Text className={`text-label font-medium ${valueClassName}`}>{value}</Text> : null}
      <Ionicons name="chevron-forward" size={18} color="#8E8E8E" />
    </Pressable>
  );
}

/** 흰 카드 틀 (테두리 + 둥근 모서리) */
export function CardBox({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <View className={`rounded-card border border-line bg-surface ${className}`}>{children}</View>;
}
