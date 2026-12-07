import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { CameraChrome } from '@/components/camera-chrome';
import { goBack } from '@/components/ui/nav-bar';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { copyPhotoToApp } from '@/lib/copy-photo';
import { keepPhoto } from '@/lib/photo-handoff';

/**
 * 피그마 B-03 QR 없을 시 (AI 인식 카메라)
 * 꽃다발을 찍거나 갤러리에서 고르면 → B-04 인식 결과
 */
export default function Recognize() {
  const focused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const camera = useRef<CameraView>(null);
  const granted = permission?.granted;

  // 사진 주소는 파라미터로 넘기지 않는다 (Expo Go 경로의 %가 깨짐 → src/lib/photo-handoff.ts)
  // 임시 파일은 기록하기 화면까지 가는 사이에 사라질 수 있어 앱 폴더로 복사해서 쓴다 (src/lib/copy-photo.ts)
  const openResult = async (uri: string) => {
    const photo = keepPhoto(await copyPhotoToApp(uri));
    router.push({ pathname: '/recognize/result', params: { photo } });
  };

  const shoot = async () => {
    if (!camera.current || busy) return;
    setBusy(true);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.8 });
      await openResult(photo.uri);
    } catch {
      Alert.alert('사진을 찍지 못했어요', '다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const pickFromGallery = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.8 });
    if (!result.canceled) await openResult(result.assets[0].uri);
  };

  return (
    <CameraChrome
      title="AI 인식"
      onClose={goBack}
      torch={torch}
      onToggleTorch={() => granted && setTorch((t) => !t)}
      onGallery={pickFromGallery}
      onShutter={granted ? shoot : requestPermission}
      shutterDisabled={busy}>
      {granted && focused ? (
        <CameraView ref={camera} style={{ flex: 1, marginTop: 16 }} facing="back" enableTorch={torch} />
      ) : !granted ? (
        <View className="flex-1 items-center justify-center">
          <Pressable onPress={requestPermission} className="items-center gap-2 px-6 active:opacity-70">
            <Icon name="camera" size={32} color="#8E8E8E" />
            <Text className="text-center text-label text-muted">
              {permission?.canAskAgain === false ? '설정에서 카메라 권한을 허용해 주세요' : '눌러서 카메라를 켜 주세요'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </CameraChrome>
  );
}
