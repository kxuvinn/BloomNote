import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { CameraChrome } from '@/components/camera-chrome';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { tokenFromQr } from '@/lib/format';

const FRAME = 260;
/** 빨간 스캔 줄이 오르내리는 범위 (프레임 안쪽 여백) */
const LINE_TOP = 24;
const LINE_BOTTOM = FRAME - 24 - 3;

/**
 * 피그마 B-03 QR 스캔
 * 꽃다발 QR을 찍으면 → /cards/{access_token} 플라워 카드로 이동
 */
export default function Scan() {
  const focused = useIsFocused(); // 다른 탭에 있을 때는 카메라 끄기
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const handled = useRef(false); // 한 번 찍히면 여러 번 이동하지 않게
  const rejected = useRef<string | null>(null); // 이미 안내한 다른 QR (계속 비추고 있어도 알림 반복 안 함)
  const granted = permission?.granted;

  // 다른 탭에 갔다 오면 같은 QR이라도 다시 안내
  useEffect(() => {
    if (focused) rejected.current = null;
  }, [focused]);

  const openCard = (data: string) => {
    if (handled.current || data === rejected.current) return;
    handled.current = true;
    const token = tokenFromQr(data);
    if (!token) {
      rejected.current = data;
      Alert.alert('BloomNote QR이 아니에요', '꽃다발에 붙어 있는 QR코드를 찍어 주세요.', [
        { text: '확인', onPress: () => (handled.current = false) },
      ]);
      return;
    }
    router.push({ pathname: '/cards/[token]', params: { token } });
    // 카드 화면에서 돌아오면 다시 찍을 수 있게
    setTimeout(() => (handled.current = false), 1500);
  };

  const pickFromGallery = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
    if (result.canceled) return;
    try {
      const found = await scanFromURLAsync(result.assets[0].uri, ['qr']);
      if (found[0]) {
        rejected.current = null; // 직접 고른 사진은 매번 결과를 알려준다
        openCard(found[0].data);
      } else {
        Alert.alert('QR코드를 찾지 못했어요', 'QR이 잘 보이는 사진을 골라 주세요.');
      }
    } catch {
      Alert.alert('QR코드를 읽지 못했어요', '다른 사진으로 다시 시도해 주세요.');
    }
  };

  return (
    <CameraChrome
      title="QR 스캔"
      onClose={() => router.navigate('/home')}
      torch={torch}
      onToggleTorch={() => granted && setTorch((t) => !t)}
      onGallery={pickFromGallery}
      onShutter={granted ? undefined : requestPermission}>
      {/* 스캔 프레임 */}
      <View className="mt-10 items-center">
        <View
          className="items-center justify-center overflow-hidden rounded-3xl bg-white/5"
          style={{ width: FRAME, height: FRAME }}>
          {granted && focused ? (
            <CameraView
              style={{ position: 'absolute', inset: 0 }}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => openCard(data)}
            />
          ) : !granted ? (
            <Pressable onPress={requestPermission} className="items-center gap-2 px-6 active:opacity-70">
              <Icon name="camera" size={32} color="#8E8E8E" />
              <Text className="text-center text-label text-muted">
                {permission?.canAskAgain === false ? '설정에서 카메라 권한을 허용해 주세요' : '눌러서 카메라를 켜 주세요'}
              </Text>
            </Pressable>
          ) : null}
          <Corners />
          <ScanLine running={focused} />
        </View>
      </View>

      <View className="mt-9 gap-2 px-6">
        <Text className="text-center text-title font-bold text-on-primary">
          꽃다발에 부착된 QR코드를{'\n'}프레임 안에 맞춰주세요
        </Text>
        <Text className="text-center text-body text-muted">스캔하면 디지털 플라워 카드가 열려요</Text>
      </View>

      <View className="flex-1" />

      {/* QR이 없을 때: 사진으로 꽃 인식 (B-03 QR 없을 시 → B-04) */}
      <Pressable
        onPress={() => router.push('/recognize/camera')}
        className="flex-row items-center gap-2 self-center rounded-card bg-white/10 px-5 py-3.5 active:opacity-70">
        <Icon name="sparkle" size={20} color="#FFFFFF" />
        <Text className="text-body font-medium text-on-primary">QR이 없나요? AI로 꽃 인식하기</Text>
      </Pressable>
    </CameraChrome>
  );
}

/** 위아래로 계속 오르내리는 빨간 스캔 줄 */
function ScanLine({ running }: { running: boolean }) {
  const y = useSharedValue(LINE_TOP);

  useEffect(() => {
    if (running) {
      y.value = LINE_TOP;
      y.value = withRepeat(withTiming(LINE_BOTTOM, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true);
    }
  }, [running, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left: 24,
          right: 24,
          height: 3,
          borderRadius: 2,
          backgroundColor: '#D9475C',
          boxShadow: '0px 0px 14px 2px rgba(201,87,110,0.8)',
        },
        style,
      ]}
    />
  );
}

/** 프레임 네 귀퉁이의 빨간 꺾쇠 */
function Corners() {
  const base = 'absolute size-[42px] border-primary';
  return (
    <>
      <View className={`${base} left-[3px] top-[3px] rounded-tl-[20px] border-l-4 border-t-4`} />
      <View className={`${base} right-[3px] top-[3px] rounded-tr-[20px] border-r-4 border-t-4`} />
      <View className={`${base} bottom-[3px] right-[3px] rounded-br-[20px] border-b-4 border-r-4`} />
      <View className={`${base} bottom-[3px] left-[3px] rounded-bl-[20px] border-b-4 border-l-4`} />
    </>
  );
}
