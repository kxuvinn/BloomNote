import { Image } from 'expo-image';
import { View } from 'react-native';

// 피그마 🧩 Components > Flower Illustrations 의 SVG 원본
const ART = {
  rose: require('@/assets/images/flowers/rose.svg'),
  tulip: require('@/assets/images/flowers/tulip.svg'),
  daisy: require('@/assets/images/flowers/daisy.svg'),
  sunflower: require('@/assets/images/flowers/sunflower.svg'),
  dandelion: require('@/assets/images/flowers/dandelion.svg'),
} as const;

const BOUQUET = require('@/assets/images/bouquet.svg');
/** 꽃다발 그림 원본 비율 (220 × 240) */
const BOUQUET_RATIO = 240 / 220;

/** 꽃마다 정해진 연한 배경색 (피그마 D-02 꽃 도감 기준) */
const BG: Record<string, string> = {
  rose: 'bg-primary-soft',
  tulip: 'bg-sage-soft',
  daisy: 'bg-gold-soft',
  sunflower: 'bg-gold-soft',
  dandelion: 'bg-surface-alt',
};

export function flowerBg(flowerId?: string) {
  return (flowerId && BG[flowerId]) || 'bg-primary-soft';
}

/** 꽃 한 송이 그림. 모르는 꽃이면 꽃다발 그림으로 대신한다 */
export function FlowerArt({ flowerId, size }: { flowerId?: string; size: number }) {
  const source = flowerId ? ART[flowerId as keyof typeof ART] : undefined;
  if (!source) return <BouquetArt width={size * 0.9} />;
  return <Image source={source} style={{ width: size, height: size }} contentFit="contain" />;
}

/** 꽃다발 그림 (가로 길이만 주면 세로는 비율대로) */
export function BouquetArt({ width }: { width: number }) {
  return <Image source={BOUQUET} style={{ width, height: width * BOUQUET_RATIO }} contentFit="contain" />;
}

type BoxProps = {
  flowerId?: string;
  /** 박스 크기 */
  size: number;
  /** 그림 크기 */
  art: number;
  /** 꽃다발 그림을 쓸지 */
  bouquet?: boolean;
  className?: string;
};

/** 연한 배경 박스 + 가운데 꽃 그림 (목록·썸네일 공통) */
export function FlowerBox({ flowerId, size, art, bouquet, className = '' }: BoxProps) {
  return (
    <View
      className={`items-center justify-center overflow-hidden rounded-card ${flowerBg(bouquet ? undefined : flowerId)} ${className}`}
      style={{ width: size, height: size }}>
      {bouquet ? <BouquetArt width={art} /> : <FlowerArt flowerId={flowerId} size={art} />}
    </View>
  );
}
