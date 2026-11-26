import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';

type Props = {
  icon?: IconName;
  title: string;
  /** 오른쪽 회색 글자 (개수 등) */
  value?: string;
  valueClassName?: string;
  /** 없으면 눌리지 않는 줄 (모양은 같음) */
  onPress?: () => void;
};

/** 피그마 E-01 ListRow: [아이콘] 제목 ...... 값 [>] */
export function ListRow({ icon, title, value, valueClassName = 'text-muted', onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className={`flex-row items-center gap-3 py-4 ${onPress ? 'active:opacity-60' : ''}`}>
      {icon ? <Icon name={icon} size={22} color="#1A1A1A" /> : null}
      <Text className="flex-1 text-subtitle font-medium text-ink">{title}</Text>
      {value ? <Text className={`text-label font-medium ${valueClassName}`}>{value}</Text> : null}
      <Icon name="chevron-right" size={18} color="#8E8E8E" />
    </Pressable>
  );
}

type CardBoxProps = {
  children: ReactNode;
  /** true: 흰 바탕 + 테두리 (피그마 마이페이지 카드) / 기본: 따뜻한 회색 바탕 */
  outlined?: boolean;
  className?: string;
};

/** 카드 틀 */
export function CardBox({ children, outlined, className = '' }: CardBoxProps) {
  const look = outlined ? 'border border-line bg-surface' : 'bg-surface-alt';
  return <View className={`rounded-card ${look} ${className}`}>{children}</View>;
}
