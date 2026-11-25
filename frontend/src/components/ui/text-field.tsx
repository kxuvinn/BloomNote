import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

type Props = TextInputProps & { label: string };

/** 피그마 A-03의 입력칸: 위에 라벨, 포커스되면 테두리가 빨간색 */
export function TextField({ label, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <View className="gap-2">
      <Text className="text-label font-medium text-muted">{label}</Text>
      <TextInput
        placeholderTextColor="#8E8E8E"
        className={`h-[52px] rounded-xl border bg-surface px-4 text-body text-ink ${
          focused ? 'border-primary' : 'border-line'
        }`}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />
    </View>
  );
}
