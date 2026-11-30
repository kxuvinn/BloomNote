import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { BouquetArt } from './flower-art';

type Props = {
  subtitle?: string;
  /** 꽃다발 그림 크기 (가로 px) */
  size?: number;
};

/** 꽃다발 그림 + "BloomNote" 글자 (시작하기·로그인 화면 공통) */
export function BrandLogo({ subtitle, size = 140 }: Props) {
  return (
    <View className="items-center">
      <BouquetArt width={size} />
      <Text className="mt-1 text-[32px] font-bold leading-[44px] tracking-tight text-ink">BloomNote</Text>
      {subtitle ? <Text className="mt-1 text-body text-muted">{subtitle}</Text> : null}
    </View>
  );
}
