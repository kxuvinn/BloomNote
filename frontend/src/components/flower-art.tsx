import { Image } from 'expo-image';
import { View } from 'react-native';

// 꽃 사진: 흰 배경에 한 송이 (Figma AI로 생성, 640px jpg). 꽃이 늘면 같은 조건으로 만들어 여기에 추가
const PHOTOS = {
  'babys-breath': require('@/assets/images/flowers/photos/babys-breath.jpg'),
  carnation: require('@/assets/images/flowers/photos/carnation.jpg'),
  chrysanthemum: require('@/assets/images/flowers/photos/chrysanthemum.jpg'),
  daisy: require('@/assets/images/flowers/photos/daisy.jpg'),
  dandelion: require('@/assets/images/flowers/photos/dandelion.jpg'),
  freesia: require('@/assets/images/flowers/photos/freesia.jpg'),
  gerbera: require('@/assets/images/flowers/photos/gerbera.jpg'),
  hydrangea: require('@/assets/images/flowers/photos/hydrangea.jpg'),
  lily: require('@/assets/images/flowers/photos/lily.jpg'),
  rose: require('@/assets/images/flowers/photos/rose.jpg'),
  sunflower: require('@/assets/images/flowers/photos/sunflower.jpg'),
  tulip: require('@/assets/images/flowers/photos/tulip.jpg'),
} as const;

// 피그마 🧩 Components > Flower Illustrations 의 SVG 원본 (홈 로고 · 프로필 같은 아이콘 자리에만)
const ICONS = {
  rose: require('@/assets/images/flowers/rose.svg'),
  tulip: require('@/assets/images/flowers/tulip.svg'),
  daisy: require('@/assets/images/flowers/daisy.svg'),
  sunflower: require('@/assets/images/flowers/sunflower.svg'),
  dandelion: require('@/assets/images/flowers/dandelion.svg'),
  // 아래는 피그마에 없어 같은 틀(80x80, 줄기·잎 공통)로 직접 그린 아이콘
  'babys-breath': require('@/assets/images/flowers/babys-breath.svg'),
  carnation: require('@/assets/images/flowers/carnation.svg'),
  chrysanthemum: require('@/assets/images/flowers/chrysanthemum.svg'),
  freesia: require('@/assets/images/flowers/freesia.svg'),
  gerbera: require('@/assets/images/flowers/gerbera.svg'),
  hydrangea: require('@/assets/images/flowers/hydrangea.svg'),
  lily: require('@/assets/images/flowers/lily.svg'),
} as const;

const BOUQUET = require('@/assets/images/bouquet.svg');
/** 꽃다발 그림 원본 비율 (220 × 240) */
const BOUQUET_RATIO = 240 / 220;

const photoOf = (flowerId?: string) => (flowerId ? PHOTOS[flowerId as keyof typeof PHOTOS] : undefined);
const iconOf = (flowerId?: string) => (flowerId ? ICONS[flowerId as keyof typeof ICONS] : undefined);

/** 그림 칸 배경: 꽃 사진은 흰 배경 사진이라 흰색, 꽃다발 그림은 연분홍 */
export function flowerBg(flowerId?: string) {
  return photoOf(flowerId) ? 'bg-surface' : 'bg-primary-soft';
}

/** 아이콘 칸 배경: 꽃마다 정해진 연한 색 (피그마 D-02 기준), 꽃다발 · 그 밖의 꽃은 연분홍 */
const ICON_BG: Record<string, string> = {
  rose: 'bg-primary-soft',
  tulip: 'bg-sage-soft',
  daisy: 'bg-gold-soft',
  sunflower: 'bg-gold-soft',
  dandelion: 'bg-surface-alt',
  'babys-breath': 'bg-sage-soft',
  carnation: 'bg-primary-soft',
  chrysanthemum: 'bg-gold-soft',
  freesia: 'bg-gold-soft',
  gerbera: 'bg-primary-soft',
  hydrangea: 'bg-sage-soft',
  lily: 'bg-sage-soft',
};
export function iconBg(flowerId?: string) {
  if (flowerId && ICON_BG[flowerId]) return ICON_BG[flowerId];
  // 아이콘이 없는 꽃은 흰 배경 사진으로 대신하니 칸도 흰색
  return photoOf(flowerId) && !iconOf(flowerId) ? 'bg-surface' : 'bg-primary-soft';
}

type ArtProps = {
  flowerId?: string;
  /** 사진 한 변 길이 (fill이면 무시) */
  size: number;
  /** 감싼 칸을 꽉 채운다 (칸이 가로로 길면 꽃이 있는 위쪽을 남기고 자름). 감싼 칸에 overflow-hidden 필요 */
  fill?: boolean;
  /** fill일 때 꽃 쪽(사진 위쪽)을 확대 (작은 목록 칸에서 꽃이 너무 작아 보이지 않게). 예: 1.6 */
  zoom?: number;
  /** 사진 대신 피그마 아이콘 (홈 로고 · 프로필 · 사진 없는 꽃다발 썸네일). 아이콘이 없는 꽃은 사진으로 대신한다 */
  icon?: boolean;
};

/** 꽃 한 송이 사진. 모르는 꽃이면 꽃다발 그림으로 대신한다 */
export function FlowerArt({ flowerId, size, fill, zoom = 1, icon }: ArtProps) {
  const iconSource = icon ? iconOf(flowerId) : undefined;
  if (iconSource) return <Image source={iconSource} style={{ width: size, height: size }} contentFit="contain" />;
  const source = photoOf(flowerId);
  if (!source) return <BouquetArt width={size * 0.9} />;
  if (fill) {
    // 확대: 가로는 가운데, 세로는 꽃(사진의 위 1/4쯤)이 칸 가운데 오도록
    const pct = (n: number) => `${n * 100}%` as const;
    return (
      <Image
        source={source}
        style={{
          position: 'absolute',
          width: pct(zoom),
          height: pct(zoom),
          left: pct((1 - zoom) / 2),
          top: zoom > 1 ? pct(0.5 - zoom * 0.32) : 0,
        }}
        contentFit="cover"
        contentPosition="top"
      />
    );
  }
  return <Image source={source} style={{ width: size, height: size, borderRadius: size * 0.2 }} contentFit="cover" />;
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

/** 사진을 안 올린 꽃다발 썸네일: 꽃이 한 종이면 그 꽃 아이콘(없으면 꽃 사진), 여러 종이면 꽃다발 그림 */
export function FlowerBox({ flowerId, size, art, bouquet, className = '' }: BoxProps) {
  return (
    <View
      className={`items-center justify-center overflow-hidden rounded-card ${iconBg(bouquet ? undefined : flowerId)} ${className}`}
      style={{ width: size, height: size }}>
      {bouquet ? <BouquetArt width={art} /> : <FlowerArt flowerId={flowerId} size={art} icon fill />}
    </View>
  );
}
