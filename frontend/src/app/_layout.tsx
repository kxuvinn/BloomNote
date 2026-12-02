import '@/global.css';

// 굵기별로 따로 가져와야 쓰는 3개만 앱에 들어간다 (패키지 전체를 가져오면 9개 전부, 약 56MB)
import { NotoSansKR_400Regular } from '@expo-google-fonts/noto-sans-kr/400Regular';
import { NotoSansKR_500Medium } from '@expo-google-fonts/noto-sans-kr/500Medium';
import { NotoSansKR_700Bold } from '@expo-google-fonts/noto-sans-kr/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';

// A-01 스플래시는 app.json의 expo-splash-screen 설정(빨간 배경 + 꽃다발)으로 대신한다
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // 피그마 글꼴 Noto Sans KR (Regular · Medium · Bold). 다 불러올 때까지 스플래시 유지
  const [loaded, error] = useFonts({ NotoSansKR_400Regular, NotoSansKR_500Medium, NotoSansKR_700Bold });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    // 키보드 높이를 매 프레임 받아서 입력칸이 키보드와 같이 움직이게 (react-native-keyboard-controller)
    <KeyboardProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#FFFFFF' },
          // iOS: 화면 어디서든 오른쪽으로 쓸면 이전 화면 (가장자리만이 아니라)
          fullScreenGestureEnabled: true,
        }}>
        {/* 탭(홈 등)은 맨 아래 화면: 쓸어도 아무 데도 안 간다 */}
        <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
      </Stack>
    </KeyboardProvider>
  );
}
