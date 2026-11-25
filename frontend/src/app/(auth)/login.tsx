import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { BrandLogo } from '@/components/brand-logo';
import { Button } from '@/components/ui/button';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { setDisplayName } from '@/lib/profile';

/**
 * 피그마 A-03 로그인
 *
 * ⚠️ 페이크 로그인: 백엔드에 로그인 API가 없어서 화면만 있다.
 * 아이디·비밀번호는 서버로 보내지 않고, 버튼을 누르면 바로 홈으로 간다.
 * (사용자 구분은 앱이 자동으로 만든 UUID → X-User-Id 헤더로 함)
 */
export default function Login() {
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');

  const fakeLogin = async () => {
    // 마이페이지에 보여줄 이름만 폰에 저장 (아이디의 @ 앞부분)
    await setDisplayName(id.split('@')[0]);
    router.replace('/home'); // 뒤로가기로 로그인 화면에 못 돌아오게 replace
  };

  return (
    <Screen>
      <NavBar title="로그인" />
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerClassName="flex-grow px-6" keyboardShouldPersistTaps="handled">
          <View className="mt-10 mb-8">
            <BrandLogo />
          </View>

          <View className="gap-5">
            <TextField
              label="아이디"
              placeholder="jiwoo@email.com"
              value={id}
              onChangeText={setId}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <TextField
              label="비밀번호"
              placeholder="비밀번호"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              onSubmitEditing={fakeLogin}
            />
          </View>

          <View className="min-h-8 flex-1" />
          <Button title="로그인" onPress={fakeLogin} className="mb-4" />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
