import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

type IconName = ComponentProps<typeof Ionicons>['name'];

function icon(name: IconName) {
  // eslint-disable-next-line react/display-name
  return ({ color }: { color: ColorValue }) => <Ionicons name={name} size={24} color={color as string} />;
}

/** 아래 탭 5개: 피그마 🧩 TabBar (홈 · 아카이브 · 스캔 · AI 관리 · 마이) */
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#1A1A1A', // color/ink
        tabBarInactiveTintColor: '#8E8E8E', // color/muted
        tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: '500' },
        tabBarStyle: { borderTopColor: '#ECECEC', backgroundColor: '#FFFFFF' },
      }}>
      <Tabs.Screen name="home" options={{ title: '홈', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="archive" options={{ title: '아카이브', tabBarIcon: icon('grid-outline') }} />
      {/* B-03 QR 스캔은 탭바 없이 전체 화면 */}
      <Tabs.Screen
        name="scan"
        options={{ title: '스캔', tabBarIcon: icon('scan-outline'), tabBarStyle: { display: 'none' } }}
      />
      <Tabs.Screen name="ai" options={{ title: 'AI 관리', tabBarIcon: icon('chatbubble-ellipses-outline') }} />
      <Tabs.Screen name="my" options={{ title: '마이', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
