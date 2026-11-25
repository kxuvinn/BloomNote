import { Pressable, Text, View } from 'react-native';

import type { Flower } from '@/api';

// 꽃 사진/일러스트가 정해지기 전까지 쓰는 임시 이모지·배경색
const LOOK: Record<string, { emoji: string; bg: string }> = {
  tulip: { emoji: '🌷', bg: 'bg-primary-soft' },
  daisy: { emoji: '🌼', bg: 'bg-cream-soft' },
  rose: { emoji: '🌹', bg: 'bg-mint-soft' },
  sunflower: { emoji: '🌻', bg: 'bg-cream-soft' },
  dandelion: { emoji: '🌾', bg: 'bg-mint-soft' },
};

type Props = {
  flower: Flower;
  onPress?: () => void;
  className?: string;
};

/** 홈 "꽃 도감"의 꽃 카드 한 칸: 그림 + 이름 + 꽃말 */
export function FlowerTile({ flower, onPress, className = '' }: Props) {
  const look = LOOK[flower.flower_id] ?? { emoji: '💐', bg: 'bg-primary-soft' };

  return (
    <Pressable onPress={onPress} className={`gap-2 active:opacity-70 ${className}`}>
      <View className={`aspect-square items-center justify-center rounded-xl ${look.bg}`}>
        <Text className="text-[40px]">{look.emoji}</Text>
      </View>
      <View>
        <Text className="text-label font-bold text-ink">{flower.name}</Text>
        <Text className="text-[11px] text-muted" numberOfLines={1}>
          {flower.meaning.replace(/,\s*/g, ' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

export function flowerEmoji(flowerId: string) {
  return LOOK[flowerId]?.emoji ?? '💐';
}
