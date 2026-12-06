import { useState } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { enterHome } from '@/lib/go-home';

/**
 * 회원가입 (페이크)
 * 피그마에 회원가입 화면이 아직 없어서 로그인 화면 스타일로 임시 구성.
 * 입력값은 서버로 보내지 않고, 가입 버튼을 누르면 바로 홈으로 간다.
 */
export default function Signup() {
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');

  return (
    <Screen>
      <NavBar title="회원가입" />
      {/* 키보드가 올라오면 입력 중인 칸이 키보드 위로 보이게 자동 스크롤 (react-native-keyboard-controller) */}
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24 }}>
        <Text className="mt-6 mb-8 text-[24px] font-bold leading-[34px] text-ink">
          반가워요!{'\n'}BloomNote를 시작해 볼까요?
        </Text>

        <View className="gap-5">
          <TextField label="이름" placeholder="김지우" value={name} onChangeText={setName} />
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
            placeholder="8자 이상"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
        </View>

        <View className="min-h-8 flex-1" />
        <Button
          title="가입하기"
          onPress={() => {
            enterHome(); // 뒤로가기 · 쓸어 넘기기로 회원가입 화면에 못 돌아오게
          }}
          className="mb-4"
        />
      </KeyboardAwareScrollView>
    </Screen>
  );
}
