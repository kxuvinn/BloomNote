import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, BackHandler, ScrollView, View } from 'react-native';

import { toAbsoluteUrl } from '@/api';
import { BouquetSteps } from '@/components/bouquet-steps';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { printQrLabel } from '@/lib/print-qr';

/** 뒤로 가면 꽃다발 등록 화면이 아니라 홈으로 (이미 발급한 QR을 또 만들지 않게) */
const goHome = () => router.dismissTo('/home');

/**
 * 피그마 F-06 QR 발급 완료 (꽃다발 등록에서 발급하면 이 화면으로 넘어온다)
 * params: url(QR에 담긴 주소) · image(QR 이미지 경로) · names(꽃 구성)
 */
export default function ShopQr() {
  const { url, image, names } = useLocalSearchParams<{ url: string; image: string; names?: string }>();
  const qrSrc = toAbsoluteUrl(image) ?? '';
  const [printing, setPrinting] = useState(false);

  // 안드로이드 뒤로 가기 버튼도 홈으로
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        goHome();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const print = async () => {
    setPrinting(true);
    // 매장 관리의 QR 라벨 설정(크기 · 매장명 표시)을 따른다
    await printQrLabel({ qrSrc, names: names ?? '' });
    setPrinting(false);
  };

  return (
    <Screen>
      {/* iOS 밀어서 뒤로 가기 막기 (그러면 꽃다발 등록 화면이 아닌 곳으로 가야 해서) */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <NavBar title="QR 발급 완료" onBack={goHome} />
      <ScrollView contentContainerClassName="gap-6 px-6 pb-8 pt-3">
        <BouquetSteps current={3} />

        <View className="items-center gap-2 pt-2">
          <View className="size-12 items-center justify-center rounded-full bg-sage-soft">
            <Icon name="check" size={26} color="#2F7752" />
          </View>
          <Text className="mt-2 text-center text-title font-bold text-ink">QR코드가 발급되었어요</Text>
          <Text className="text-center text-body text-muted">
            {names ? `${names} 꽃다발 · ` : ''}디지털 플라워 카드 생성 완료
          </Text>
        </View>

        <View className="items-center rounded-card bg-surface-alt py-8">
          <View className="rounded-card bg-surface p-4">
            <Image source={{ uri: qrSrc }} style={{ width: 200, height: 200 }} contentFit="contain" />
          </View>
          <Text className="mt-4 text-caption text-muted">꽃다발에 붙여 주세요. 받는 분이 찍으면 카드가 열려요.</Text>
        </View>
      </ScrollView>

      {/* 화면 아래 고정 버튼 */}
      <View className="flex-row gap-2.5 border-t border-line bg-surface px-6 pb-2 pt-3">
        <Button
          title="링크 복사"
          variant="outline"
          className="flex-1"
          onPress={async () => {
            await Clipboard.setStringAsync(url);
            Alert.alert('링크를 복사했어요');
          }}
        />
        <Button title="인쇄하기" icon="printer" className="flex-[2]" loading={printing} onPress={print} />
      </View>
    </Screen>
  );
}
