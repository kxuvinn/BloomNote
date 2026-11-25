import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

type IconName = ComponentProps<typeof Ionicons>['name'];

function icon(name: IconName) {
  // eslint-disable-next-line react/display-name
  return ({ color }: { color: ColorValue }) => <Ionicons name={name} size={22} color={color as string} />;
}

/** 아래 탭 5개: 피그마 홈 화면 하단바 (홈 · 아카이브 · 스캔 · AI 관리 · 마이) */
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#1A1A1A',
        tabBarInactiveTintColor: '#B5B5B5',
        tabBarLabelStyle: { fontSize: 11 },
        tabBarStyle: { borderTopColor: '#ECECEC' },
      }}>
      <Tabs.Screen name="home" options={{ title: '홈', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="archive" options={{ title: '아카이브', tabBarIcon: icon('grid-outline') }} />
      <Tabs.Screen name="scan" options={{ title: '스캔', tabBarIcon: icon('scan-outline') }} />
      <Tabs.Screen name="ai" options={{ title: 'AI 관리', tabBarIcon: icon('chatbubble-ellipses-outline') }} />
      <Tabs.Screen name="my" options={{ title: '마이', tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
