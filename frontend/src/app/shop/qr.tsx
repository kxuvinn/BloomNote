import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import * as Print from 'expo-print';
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

/** 뒤로 가면 꽃다발 등록 화면이 아니라 홈으로 (이미 발급한 QR을 또 만들지 않게) */
const goHome = () => router.dismissTo('/home');

/** 인쇄용 한 장: 가운데 QR + 꽃 구성 + 안내 문구 */
function printHtml(qrSrc: string, names: string) {
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html><html><head><meta charset="utf-8" />
<style>
  body { font-family: -apple-system, 'Noto Sans KR', sans-serif; text-align: center; padding-top: 48px; color: #1A1A1A; }
  img { width: 6cm; height: 6cm; }
  h1 { font-size: 20px; margin: 20px 0 6px; }
  p { font-size: 13px; color: #8E8E8E; margin: 0; }
</style></head><body>
  <img src="${esc(qrSrc)}" />
  <h1>${esc(names || '꽃다발')}</h1>
  <p>QR을 찍으면 디지털 플라워 카드가 열려요 · BloomNote</p>
</body></html>`;
}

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
    try {
      await Print.printAsync({ html: printHtml(qrSrc, names ?? '') });
    } catch {
      // 인쇄 창에서 취소해도 여기로 온다 → 따로 알리지 않음
    } finally {
      setPrinting(false);
    }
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
