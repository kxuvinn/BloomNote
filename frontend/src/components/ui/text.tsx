import { Text as RNText, type TextProps } from 'react-native';

/** 피그마 글꼴 Noto Sans KR — 루트 _layout.tsx에서 불러온다 */
export const FONT = {
  regular: 'NotoSansKR_400Regular',
  medium: 'NotoSansKR_500Medium',
  bold: 'NotoSansKR_700Bold',
} as const;

/** className의 굵기 클래스 → 글꼴 파일 */
export function fontFor(className = '') {
  if (/\bfont-(semibold|bold|extrabold|black)\b/.test(className)) return FONT.bold;
  if (/\bfont-medium\b/.test(className)) return FONT.medium;
  return FONT.regular;
}

/**
 * 모든 글자는 react-native의 Text 대신 이걸 쓴다.
 * 안드로이드는 fontWeight만으로는 직접 넣은 글꼴을 굵게 못 바꿔서,
 * font-medium / font-bold 클래스를 보고 굵기별 글꼴 파일을 골라 준다.
 */
export function Text({ className, style, ...rest }: TextProps) {
  return <RNText className={className} style={[{ fontFamily: fontFor(className), fontWeight: 'normal' }, style]} {...rest} />;
}
