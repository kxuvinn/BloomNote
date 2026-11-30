import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, Switch, View } from 'react-native';

import { getMyShop, type Shop } from '@/api';
import { CardBox } from '@/components/list-row';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useApi } from '@/hooks/use-api';
import {
  DEFAULT_SETTINGS,
  LABEL_SIZES,
  loadShopSettings,
  saveShopSettings,
  type ShopSettings,
} from '@/lib/shop-settings';

/** 서버 매장 정보 + 이 폰에 저장한 설정 */
async function load() {
  const [shop, settings] = await Promise.all([getMyShop(), loadShopSettings()]);
  return { shop, settings };
}

/**
 * 피그마 F-04 매장 관리 (GET /shops/me)
 * 연락처 · 영업 시간 · QR 라벨 설정을 고칠 수 있다.
 * 서버에 매장 수정 API가 없어서 고친 값은 이 폰에만 저장한다 (lib/shop-settings.ts). 매장명 · 주소 · 사업자번호는 보기만.
 */
export default function ManageShop() {
  const { data, loading, error, reload } = useApi(load);

  return (
    <Screen>
      <NavBar title="매장 관리" />
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <View className="px-6 pt-2">
          <ErrorBox message={error ?? '매장 정보를 불러오지 못했어요.'} onRetry={reload} />
        </View>
      ) : !data.shop ? (
        <View className="gap-4 px-6 pt-2">
          <Text className="text-body text-muted">아직 등록한 매장이 없어요.</Text>
          <Button title="내 꽃집 등록하기" onPress={() => router.replace('/shop/register')} />
        </View>
      ) : (
        <ShopForm shop={data.shop} saved={data.settings} />
      )}
    </Screen>
  );
}

function ShopForm({ shop, saved }: { shop: Shop; saved: ShopSettings }) {
  const initial: ShopSettings = { ...DEFAULT_SETTINGS, ...saved, phone: saved.phone ?? shop.phone };
  const [base, setBase] = useState(initial); // 마지막으로 저장한 값 (바뀐 게 있는지 비교용)
  const [form, setForm] = useState(initial);
  const [keyboard, setKeyboard] = useState(false);
  const set = <K extends keyof ShopSettings>(key: K, value: ShopSettings[K]) => setForm((f) => ({ ...f, [key]: value }));

  const changed = JSON.stringify(form) !== JSON.stringify(base);

  // 키보드가 올라와 있는 동안은 아래 저장 버튼을 숨긴다
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const save = async () => {
    const next = { ...form, phone: form.phone?.trim() || shop.phone, hours: form.hours.trim() };
    await saveShopSettings(next);
    setBase(next);
    setForm(next);
    Keyboard.dismiss();
    Alert.alert('저장했어요', 'QR 라벨을 인쇄할 때 새 설정이 적용돼요.');
  };

  return (
    <KeyboardAvoidingView className="flex-1" behavior="padding">
      <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-2" keyboardShouldPersistTaps="handled">
        {/* 매장 카드: 매장명 · 주소 (서버 값) */}
        <CardBox outlined className="flex-row items-center gap-3.5 px-4 py-4">
          <Icon name="store" size={26} color="#1A1A1A" />
          <View className="flex-1 gap-0.5">
            <Text className="text-subtitle font-bold text-ink">{shop.name}</Text>
            <Text className="text-caption text-muted">{shop.address}</Text>
          </View>
          <View className="rounded-md bg-sage-soft px-2.5 py-1">
            <Text className="text-caption text-sage">영업중</Text>
          </View>
        </CardBox>

        <TextField
          label="매장 연락처"
          value={form.phone ?? ''}
          onChangeText={(v) => set('phone', v)}
          placeholder="02-000-0000"
          keyboardType="phone-pad"
          maxLength={20}
        />
        <TextField
          label="영업 시간"
          value={form.hours}
          onChangeText={(v) => set('hours', v)}
          placeholder="10:00 – 20:00"
          maxLength={40}
        />

        {/* QR 라벨 설정 */}
        <View className="gap-2">
          <Text className="text-label font-medium text-muted">QR 라벨 설정</Text>
          <CardBox outlined className="px-4">
            <View className="flex-row items-center justify-between py-3.5">
              <Text className="text-body font-medium text-ink">라벨 크기</Text>
              <View className="flex-row gap-1.5">
                {LABEL_SIZES.map((size) => {
                  const on = form.labelSize === size;
                  return (
                    <Pressable
                      key={size}
                      onPress={() => set('labelSize', size)}
                      className={`h-[34px] items-center justify-center rounded-[10px] px-3.5 ${on ? 'bg-ink' : 'bg-surface-alt'}`}>
                      <Text className={`text-label font-medium ${on ? 'text-on-primary' : 'text-ink'}`}>{size}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View className="h-px bg-line" />
            <View className="flex-row items-center justify-between py-3">
              <Text className="text-body font-medium text-ink">라벨에 매장명 표시</Text>
              <Switch
                value={form.showShopName}
                onValueChange={(v) => set('showShopName', v)}
                trackColor={{ true: '#D9475C', false: '#ECECEC' }}
                thumbColor="#FFFFFF"
                ios_backgroundColor="#ECECEC"
              />
            </View>
          </CardBox>
        </View>

        {/* 사업자 정보 (보기만) */}
        <CardBox outlined className="px-4">
          <View className="flex-row items-center py-4">
            <Text className="flex-1 text-body font-medium text-ink">사업자 정보</Text>
            <Text className="text-label font-medium text-sage">확인 완료 · {formatBizNo(shop.business_number)}</Text>
          </View>
        </CardBox>
      </ScrollView>

      {keyboard ? null : (
        <View className="border-t border-line bg-surface px-6 pb-2 pt-3">
          <Button title="저장하기" disabled={!changed} onPress={save} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** "1234567890" → "123-45-67890" */
function formatBizNo(n: string) {
  return n.length === 10 ? `${n.slice(0, 3)}-${n.slice(3, 5)}-${n.slice(5)}` : n;
}
