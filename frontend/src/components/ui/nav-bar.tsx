import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

type Props = {
  title?: string;
  /** 왼쪽 < 버튼 숨기기 */
  hideBack?: boolean;
  /** 오른쪽 아이콘 자리 (알림, 하트 등) */
  right?: ReactNode;
};

/** 화면 위쪽 바: [<]  제목  [오른쪽] */
export function NavBar({ title, hideBack, right }: Props) {
  return (
    <View className="h-12 flex-row items-center justify-between px-6">
      <View className="w-6">
        {!hideBack && (
          <Pressable hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
            <Ionicons name="chevron-back" size={24} color="#1A1A1A" />
          </Pressable>
        )}
      </View>
      <Text className="text-subtitle font-bold text-ink">{title}</Text>
      <View className="w-6 items-end">{right}</View>
    </View>
  );
}
