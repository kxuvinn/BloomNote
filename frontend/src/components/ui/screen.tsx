import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  /** 내용이 길면 true → 스크롤 가능 */
  scroll?: boolean;
  /** 아래 탭바가 있는 화면이면 false (탭바가 아래 여백을 알아서 챙김) */
  bottomInset?: boolean;
  className?: string;
};

/** 모든 화면의 바깥 틀: 흰 배경 + 노치/상태바 피해서 여백 */
export function Screen({ children, scroll, bottomInset = true, className = '' }: Props) {
  const insets = useSafeAreaInsets();
  const padding = { paddingTop: insets.top, paddingBottom: bottomInset ? insets.bottom : 0 };

  if (scroll) {
    return (
      <ScrollView
        className="flex-1 bg-bg"
        contentContainerStyle={padding}
        contentContainerClassName={className}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    );
  }
  return (
    <View className={`flex-1 bg-bg ${className}`} style={padding}>
      {children}
    </View>
  );
}
