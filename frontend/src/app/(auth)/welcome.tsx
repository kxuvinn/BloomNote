import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { BrandLogo } from '@/components/brand-logo';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';

/** 피그마 A-02 로그인 · 시작하기 */
export default function Welcome() {
  return (
    <Screen className="px-6">
      <View className="flex-1 items-center justify-center">
        <BrandLogo subtitle="QR로 꽃 정보를 받고, 기록으로 남기세요" />
      </View>

      <View className="gap-4 pb-4">
        <Button title="회원가입" variant="outline" onPress={() => router.push('/signup')} />
        <View className="flex-row justify-center gap-1.5">
          <Text className="text-label text-muted">이미 계정이 있나요?</Text>
          <Pressable hitSlop={8} onPress={() => router.push('/login')}>
            <Text className="text-label font-bold text-primary">로그인</Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}
