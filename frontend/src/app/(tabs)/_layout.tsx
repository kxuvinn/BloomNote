import { router, Tabs, useFocusEffect, usePathname } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/icon';
import { FONT } from '@/components/ui/text';

function icon(name: IconName) {
  // eslint-disable-next-line react/display-name
  return ({ color }: { color: ColorValue }) => <Icon name={name} size={24} color={color as string} />;
}

/**
 * 아래 탭 5개: 피그마 🧩 TabBar (홈 · 아카이브 · 스캔 · AI 물어보기 · 마이)
 * 탭끼리는 아래 메뉴로만 움직인다 → 뒤로가기로 이전 탭에 돌아가지 않게 backBehavior="none"
 * 안드로이드 뒤로 가기(쓸어 넘기기): 다른 탭이면 홈으로, 홈이면 그대로 (앱이 꺼지거나 로그인 화면으로 가지 않게)
 */
export default function TabLayout() {
  const pathname = usePathname();
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (pathname !== '/home') router.navigate('/home');
        return true;
      });
      return () => sub.remove();
    }, [pathname]),
  );

  // 피그마 TabBar: 위 10 + 아이콘 24 + 4 + 글자 + 아래(홈 인디케이터 자리). 기본 49px은 Noto Sans KR 글자가 잘림
  const { bottom } = useSafeAreaInsets();

  return (
    <Tabs
      backBehavior="none"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#1A1A1A', // color/ink
        tabBarInactiveTintColor: '#8E8E8E', // color/muted
        tabBarLabelStyle: { fontSize: 11, letterSpacing: -0.22, fontFamily: FONT.medium, fontWeight: 'normal' },
        tabBarStyle: {
          borderTopColor: '#ECECEC',
          backgroundColor: '#FFFFFF',
          height: 68 + bottom,
          paddingTop: 6,
          paddingBottom: bottom + 6,
        },
      }}>
      <Tabs.Screen name="home" options={{ title: '홈', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="archive" options={{ title: '아카이브', tabBarIcon: icon('grid') }} />
      {/* B-03 QR 스캔은 탭바 없이 전체 화면 */}
      <Tabs.Screen name="scan" options={{ title: '스캔', tabBarIcon: icon('qr'), tabBarStyle: { display: 'none' } }} />
      <Tabs.Screen name="ai" options={{ title: 'AI 물어보기', tabBarIcon: icon('chat') }} />
      <Tabs.Screen name="my" options={{ title: '마이', tabBarIcon: icon('user') }} />
    </Tabs>
  );
}
