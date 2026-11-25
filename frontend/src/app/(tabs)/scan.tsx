import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack } from '@/components/ui/nav-bar';
import { tokenFromQr } from '@/lib/format';

const FRAME = 260;

/**
 * 피그마 B-03 QR 스캔
 * 꽃다발 QR을 찍으면 → /cards/{access_token} 플라워 카드로 이동
 */
export default function Scan() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused(); // 다른 탭에 있을 때는 카메라 끄기
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const handled = useRef(false); // 한 번 찍히면 여러 번 이동하지 않게

  const openCard = (data: string) => {
    if (handled.current) return;
    const token = tokenFromQr(data);
    if (!token) {
      handled.current = true;
      Alert.alert('BloomNote QR이 아니에요', '꽃다발에 붙어 있는 QR코드를 찍어 주세요.', [
        { text: '확인', onPress: () => (handled.current = false) },
      ]);
      return;
    }
    handled.current = true;
    router.push({ pathname: '/cards/[token]', params: { token } });
    // 카드 화면에서 돌아오면 다시 찍을 수 있게
    setTimeout(() => (handled.current = false), 1500);
  };

  const pickFromGallery = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
    if (result.canceled) return;
    try {
      const found = await scanFromURLAsync(result.assets[0].uri, ['qr']);
      if (found[0]) openCard(found[0].data);
      else Alert.alert('QR코드를 찾지 못했어요', 'QR이 잘 보이는 사진을 골라 주세요.');
    } catch {
      Alert.alert('QR코드를 읽지 못했어요', '다른 사진으로 다시 시도해 주세요.');
    }
  };

  const granted = permission?.granted;

  return (
    <View className="flex-1 bg-dark" style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }}>
      {/* 상단: 닫기 · 제목 · 플래시 */}
      <View className="h-8 flex-row items-center justify-between px-6">
        <Pressable hitSlop={12} onPress={goBack}>
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </Pressable>
        <Text className="text-subtitle font-bold text-on-primary">QR 스캔</Text>
        <Pressable hitSlop={12} onPress={() => setTorch((t) => !t)} disabled={!granted}>
          <Ionicons name={torch ? 'flash' : 'flash-outline'} size={24} color="#FFFFFF" />
        </Pressable>
      </View>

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
              <Ionicons name="camera-outline" size={32} color="#8E8E8E" />
              <Text className="text-center text-label text-muted">
                {permission?.canAskAgain === false
                  ? '설정에서 카메라 권한을 허용해 주세요'
                  : '눌러서 카메라 권한을 허용해 주세요'}
              </Text>
            </Pressable>
          ) : null}
          <Corners />
          {/* 빨간 스캔 줄 */}
          <View
            className="absolute left-6 right-6 h-[3px] rounded-sm bg-primary"
            style={{ top: 150, boxShadow: '0px 0px 14px 2px rgba(201,87,110,0.8)' }}
          />
        </View>
      </View>

      {/* 안내 문구 */}
      <View className="mt-9 gap-2 px-6">
        <Text className="text-center text-title font-bold text-on-primary">
          꽃다발에 부착된 QR코드를{'\n'}프레임 안에 맞춰주세요
        </Text>
        <Text className="text-center text-body text-muted">스캔하면 디지털 플라워 카드가 열려요</Text>
      </View>

      <View className="flex-1" />

      {/* QR 없을 때: 사진으로 AI 꽃 인식 */}
      <Pressable
        onPress={() => router.push('/recognize')}
        className="flex-row items-center gap-2 self-center rounded-card bg-white/10 px-5 py-3.5 active:opacity-70">
        <Ionicons name="sparkles-outline" size={20} color="#FFFFFF" />
        <Text className="text-body font-medium text-on-primary">QR이 없나요? 사진으로 꽃 인식하기</Text>
      </Pressable>

      {/* 하단: 갤러리 · 스캔 버튼 */}
      <View className="mt-6 h-[75px] flex-row items-start px-12">
        <Pressable onPress={pickFromGallery} className="items-center gap-1.5 active:opacity-70">
          <View className="size-[52px] items-center justify-center rounded-full bg-white/10">
            <Ionicons name="image-outline" size={24} color="#FFFFFF" />
          </View>
          <Text className="text-caption text-muted">갤러리</Text>
        </Pressable>
        <View className="flex-1 items-center" style={{ marginRight: 52 }}>
          <Pressable
            onPress={granted ? undefined : requestPermission}
            className="mt-[3px] size-[72px] items-center justify-center rounded-full border-4 border-primary bg-on-primary">
            <Ionicons name="scan-outline" size={28} color="#D9475C" />
          </Pressable>
        </View>
      </View>
    </View>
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
