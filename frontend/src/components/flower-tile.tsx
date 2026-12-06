import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { Flower } from '@/api';
import { dots } from '@/lib/format';

import { FlowerArt, flowerBg } from './flower-art';

type TileProps = {
  flower: Flower;
  onPress?: () => void;
  className?: string;
};

/** 피그마 B-01 홈 "꽃 도감"의 한 칸 (SeasonFlower): 그림 + 이름 + 꽃말 */
export function FlowerTile({ flower, onPress, className = '' }: TileProps) {
  return (
    <Pressable onPress={onPress} className={`gap-0.5 active:opacity-70 ${className}`}>
      <View className={`mb-2.5 h-[124px] items-center justify-center overflow-hidden rounded-2xl border border-line ${flowerBg(flower.flower_id)}`}>
        <FlowerArt flowerId={flower.flower_id} size={92} fill />
      </View>
      <Text className="text-body font-bold text-ink">{flower.name}</Text>
      <Text className="text-caption text-muted" numberOfLines={1}>
        {dots(flower.meaning)}
      </Text>
    </Pressable>
  );
}

type RowProps = {
  flower: Flower;
  /** 꽃말 아래 설명 (기본: 특징) */
  description?: string;
  onPress?: () => void;
};

/** 피그마 D-02 · B-05 의 꽃 한 줄: [그림] 이름 꽃말 / 설명  [>] */
export function FlowerRow({ flower, description, onPress }: RowProps) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} className="flex-row items-center gap-3.5 active:opacity-70">
      <View className={`size-14 items-center justify-center overflow-hidden rounded-card border border-line ${flowerBg(flower.flower_id)}`}>
        <FlowerArt flowerId={flower.flower_id} size={46} fill zoom={1.7} />
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text className="text-subtitle font-bold text-ink">{flower.name}</Text>
          <Text className="flex-1 text-label font-medium text-primary" numberOfLines={1}>
            {dots(flower.meaning)}
          </Text>
        </View>
        <Text className="text-caption text-muted" numberOfLines={1}>
          {description ?? flower.features}
        </Text>
      </View>
      {onPress ? <Icon name="chevron-right" size={18} color="#8E8E8E" /> : null}
    </Pressable>
  );
}

/** 카드 안 줄 사이 구분선 */
export function Divider() {
  // 회색 카드 안에서 보이도록 흰 줄
  return <View className="h-[1.5px] bg-surface" />;
}
