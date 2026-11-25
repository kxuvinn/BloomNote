import { Image, Text, View } from 'react-native';

type Props = {
  subtitle?: string;
  /** 꽃다발 그림 크기 (가로 px) */
  size?: number;
};

/** 꽃다발 그림 + "BloomNote" 글자 (시작하기·로그인 화면 공통) */
export function BrandLogo({ subtitle, size = 140 }: Props) {
  return (
    <View className="items-center">
      <Image
        source={require('@/assets/images/bouquet.png')}
        style={{ width: size, height: size * (153 / 140) }}
        resizeMode="contain"
      />
      <Text className="mt-1 text-[32px] font-bold leading-[44px] tracking-tight text-ink">BloomNote</Text>
      {subtitle ? <Text className="mt-1 text-body text-muted">{subtitle}</Text> : null}
    </View>
  );
}
