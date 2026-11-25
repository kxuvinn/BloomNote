import { ActivityIndicator, Pressable, Text } from 'react-native';

type Props = {
  title: string;
  onPress?: () => void;
  /**
   * 피그마 🧩 Button
   * primary: 빨간 꽉 찬 버튼 / secondary: 회색 버튼 / outline: 흰 바탕 테두리 버튼
   */
  variant?: 'primary' | 'secondary' | 'outline';
  /** sm: 작은 알약 버튼 */
  size?: 'md' | 'sm';
  disabled?: boolean;
  loading?: boolean;
  className?: string;
};

const BOX = {
  primary: 'bg-primary',
  secondary: 'bg-surface-alt',
  outline: 'border border-line bg-surface',
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  loading,
  className = '',
}: Props) {
  const isPrimary = variant === 'primary';
  const box = size === 'md' ? 'h-[54px] rounded-xl px-5' : 'h-8 rounded-full px-3';
  const text = size === 'md' ? 'text-subtitle font-bold' : 'text-label font-bold';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={`items-center justify-center active:opacity-80 ${box} ${BOX[variant]} ${
        disabled ? 'opacity-40' : ''
      } ${className}`}>
      {loading ? (
        <ActivityIndicator color={isPrimary ? '#fff' : '#D9475C'} />
      ) : (
        <Text className={`${text} ${isPrimary ? 'text-on-primary' : 'text-ink'}`}>{title}</Text>
      )}
    </Pressable>
  );
}
