import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './ui/icon';
import { Text } from './ui/text';

type Props = {
  title: string;
  onClose: () => void;
  torch: boolean;
  onToggleTorch: () => void;
  onGallery: () => void;
  /** 가운데 큰 버튼 */
  onShutter?: () => void;
  shutterDisabled?: boolean;
  children: ReactNode;
};

/**
 * 피그마 B-03 QR 스캔 / B-03 QR 없을 시(AI 인식) 공통 틀
 * 검은 배경 + 위 [X 제목 플래시] + 아래 [갤러리] [가운데 버튼]
 */
export function CameraChrome({ title, onClose, torch, onToggleTorch, onGallery, onShutter, shutterDisabled, children }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-dark" style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }}>
      <View className="h-8 flex-row items-center justify-between px-6">
        <Pressable hitSlop={12} onPress={onClose}>
          <Icon name="close" color="#FFFFFF" />
        </Pressable>
        <Text className="text-subtitle font-bold text-on-primary">{title}</Text>
        <Pressable hitSlop={12} onPress={onToggleTorch} className={torch ? 'opacity-100' : 'opacity-80'}>
          <Icon name="flash" color={torch ? '#D9475C' : '#FFFFFF'} />
        </Pressable>
      </View>

      <View className="flex-1">{children}</View>

      <View className="mt-6 h-[75px] flex-row items-start px-12">
        <Pressable onPress={onGallery} className="items-center gap-1.5 active:opacity-70">
          <View className="size-[52px] items-center justify-center rounded-full bg-white/10">
            <Icon name="image" color="#FFFFFF" />
          </View>
          <Text className="text-caption text-muted">갤러리</Text>
        </Pressable>
        <View className="flex-1 items-center" style={{ marginRight: 52 }}>
          <Pressable
            onPress={onShutter}
            disabled={!onShutter || shutterDisabled}
            className={`mt-[3px] size-[72px] items-center justify-center rounded-full border-4 border-primary bg-on-primary ${
              shutterDisabled ? 'opacity-50' : 'active:opacity-80'
            }`}>
            <Icon name="qr" size={28} color="#D9475C" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
