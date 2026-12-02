import { useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { BrandLogo } from '@/components/brand-logo';
import { Button } from '@/components/ui/button';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { enterHome } from '@/lib/go-home';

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

  const fakeLogin = () => {
    enterHome(); // 뒤로가기 · 쓸어 넘기기로 로그인 화면에 못 돌아오게
  };

  return (
    <Screen>
      <NavBar title="로그인" />
      {/* 키보드가 올라오면 입력 중인 칸이 키보드 위로 보이게 자동 스크롤 (react-native-keyboard-controller) */}
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24 }}>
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
      </KeyboardAwareScrollView>
    </Screen>
  );
}
