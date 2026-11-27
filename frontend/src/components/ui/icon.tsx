import { SvgXml } from 'react-native-svg';

import { ICONS, type IconName } from './icon-data';

export type { IconName };

type Props = {
  name: IconName;
  size?: number;
  /** 선 색 (기본: color/ink) */
  color?: string;
};

/** 피그마 🧩 Icons (선 아이콘 24px 기준, 크기·색 바꿀 수 있음) */
export function Icon({ name, size = 24, color = '#1A1A1A' }: Props) {
  return <SvgXml xml={ICONS[name]} width={size} height={size} color={color} />;
}
