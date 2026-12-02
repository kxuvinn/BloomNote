import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';

type Props = {
  title?: string;
  /** 왼쪽 < 버튼 숨기기 */
  hideBack?: boolean;
  /** < 버튼 눌렀을 때 (기본: 뒤로 가기, 없으면 홈) */
  onBack?: () => void;
  /** 오른쪽 아이콘 자리 (알림, 하트 등) */
  right?: ReactNode;
};

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
}

/** 화면 위쪽 바: [<]  제목  [오른쪽] */
export function NavBar({ title, hideBack, onBack = goBack, right }: Props) {
  return (
    <View className="h-12 flex-row items-center justify-between px-6">
      <View className="w-6">
        {!hideBack && (
          <Pressable hitSlop={12} onPress={onBack}>
            <Icon name="chevron-left" size={24} color="#1A1A1A" />
          </Pressable>
        )}
      </View>
      <Text className="text-subtitle font-bold text-ink">{title}</Text>
      <View className="w-6 items-end">{right}</View>
    </View>
  );
}

/** 탭 화면 제목 줄: 큰 제목 + 오른쪽 아이콘 (피그마 C-02 · E-01) */
export function PageTitle({ title, right, onPressTitle }: { title: string; right?: ReactNode; onPressTitle?: () => void }) {
  const text = <Text className="text-title font-bold text-ink">{title}</Text>;
  return (
    <View className="flex-row items-center justify-between px-6 pb-2 pt-3">
      {onPressTitle ? (
        <Pressable hitSlop={8} onPress={onPressTitle} className="active:opacity-60">
          {text}
        </Pressable>
      ) : (
        text
      )}
      {right}
    </View>
  );
}
