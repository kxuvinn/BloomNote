import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ApiError, registerShop } from '@/api';
import { Button } from '@/components/ui/button';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';

/** 피그마 E-05 내 꽃집 등록 (POST /shops) */
export default function RegisterShop() {
  const [name, setName] = useState('');
  const [bizNo, setBizNo] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const filled = name.trim() && bizNo.trim() && address.trim() && phone.trim();

  const submit = async () => {
    if (bizNo.replaceAll('-', '').length !== 10) {
      Alert.alert('사업자등록번호를 확인해 주세요', '숫자 10자리예요. (예: 000-00-00000)');
      return;
    }
    setSaving(true);
    try {
      const shop = await registerShop({ name: name.trim(), business_number: bizNo.trim(), address: address.trim(), phone: phone.trim() });
      router.replace({ pathname: '/shop/done', params: { name: shop.name } });
    } catch (e) {
      Alert.alert('등록하지 못했어요', e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.');
      setSaving(false);
    }
  };

  return (
    <Screen>
      <NavBar title="내 꽃집 등록" />
      {/* 키보드가 올라오면 입력 중인 칸이 키보드 위로 보이게 자동 스크롤 (react-native-keyboard-controller) */}
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, gap: 20, paddingHorizontal: 24, paddingBottom: 28, paddingTop: 12 }}>
        <View className="gap-1.5">
          <Text className="text-title font-bold text-ink">내 꽃집 정보</Text>
          <Text className="text-body text-muted">
            지금 계정에 사장님 모드가 추가돼요. 일반 회원 기능도 그대로 쓸 수 있어요.
          </Text>
        </View>

        <TextField label="매장명" value={name} onChangeText={setName} placeholder="블룸플라워 성수점" maxLength={100} />
        <TextField
          label="사업자등록번호"
          value={bizNo}
          onChangeText={setBizNo}
          placeholder="000-00-00000"
          keyboardType="numbers-and-punctuation"
          maxLength={12}
        />
        <TextField
          label="매장 주소"
          value={address}
          onChangeText={setAddress}
          placeholder="서울시 성동구 성수이로 00"
          maxLength={300}
          right={<Icon name="search" size={20} color="#8E8E8E" />}
        />
        <TextField
          label="매장 연락처"
          value={phone}
          onChangeText={setPhone}
          placeholder="02-000-0000"
          keyboardType="phone-pad"
          maxLength={20}
        />

        <View className="min-h-8 flex-1" />
        <Button title="사업자 인증 요청" disabled={!filled} loading={saving} onPress={submit} />
      </KeyboardAwareScrollView>
    </Screen>
  );
}
