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
  /** 필수 입력: 라벨 옆에 빨간 * */
  required?: boolean;
  /** 여러 줄 칸의 최소 높이 (메모처럼 길게 쓰는 칸) */
  minHeight?: number;
};

/** 입력칸 위 작은 제목. 필수면 빨간 * (입력칸이 아닌 칸 — 날짜 · 칩 — 에서도 씀) */
export function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <Text className="text-label font-medium text-muted">
      {label}
      {required ? <Text className="text-label font-medium text-primary"> *</Text> : null}
    </Text>
  );
}

/** 피그마 입력칸: 위에 라벨, 포커스되면 테두리가 빨간색 */
export function TextField({ label, right, counter, required, minHeight, multiline, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <View className="gap-2">
      {label ? <FieldLabel label={label} required={required} /> : null}
      <View
        className={`rounded-card border bg-surface pl-4 pr-3.5 ${focused ? 'border-primary' : 'border-line'} ${
          multiline ? 'py-3.5' : 'h-[52px] flex-row items-center'
        }`}>
        <TextInput
          placeholderTextColor="#8E8E8E"
          multiline={multiline}
          // 한 줄 칸에는 줄 높이(lineHeight)를 주지 않는다: 안드로이드 TextInput은 줄 높이가 있으면
          // 글자·안내 문구가 위로 밀려 윗부분이 잘린다. 대신 칸 높이를 채우고 세로 가운데 정렬
          className={`text-ink ${multiline ? 'text-body min-h-[22px]' : 'flex-1'}`}
          style={{
            fontFamily: FONT.regular,
            ...(multiline
              ? { textAlignVertical: 'top' as const, minHeight }
              : {
                  fontSize: 15,
                  letterSpacing: -0.3,
                  alignSelf: 'stretch' as const,
                  paddingVertical: 0,
                  textAlignVertical: 'center' as const,
                  includeFontPadding: false,
                }),
          }}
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
