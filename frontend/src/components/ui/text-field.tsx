import type { ReactNode } from 'react';
import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { FONT, Text } from '@/components/ui/text';

type Props = TextInputProps & {
  /** 위에 작은 제목 (없으면 칸만) */
  label?: string;
  /** 입력칸 오른쪽 아이콘 (달력, 사람 등) */
  right?: ReactNode;
  /** 입력칸 아래 오른쪽 작은 글자 (예: 42/300) */
  counter?: string;
};

/** 피그마 입력칸: 위에 라벨, 포커스되면 테두리가 빨간색 */
export function TextField({ label, right, counter, multiline, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <View className="gap-2">
      {label ? <Text className="text-label font-medium text-muted">{label}</Text> : null}
      <View
        className={`rounded-card border bg-surface pl-4 pr-3.5 ${focused ? 'border-primary' : 'border-line'} ${
          multiline ? 'py-3.5' : 'h-[52px] flex-row items-center'
        }`}>
        <TextInput
          placeholderTextColor="#8E8E8E"
          multiline={multiline}
          className={`text-body text-ink ${multiline ? 'min-h-[22px]' : 'flex-1'}`}
          style={{ fontFamily: FONT.regular, ...(multiline ? { textAlignVertical: 'top' as const } : null) }}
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
        {right}
        {counter ? <Text className="mt-1 text-right text-caption text-muted">{counter}</Text> : null}
      </View>
    </View>
  );
}
