/** @type {import('tailwindcss').Config} */
module.exports = {
  // NativeWind 클래스를 쓰는 파일 위치
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      // 피그마 BloomNote 변수(color/*)를 그대로 옮긴 값
      colors: {
        primary: '#D9475C', // color/primary
        'primary-soft': '#FBEFF0', // color/primary-soft — 연분홍 배경
        'on-primary': '#FFFFFF', // color/on-primary
        ink: '#1A1A1A', // color/ink — 기본 글자
        muted: '#8E8E8E', // color/muted — 보조 글자
        line: '#ECECEC', // color/line — 테두리
        surface: '#FFFFFF', // color/surface
        'surface-alt': '#F4F3F1', // color/surface-alt — 회색 칩·보조 버튼
        bg: '#FFFFFF', // color/bg
        dark: '#141414', // color/dark — QR 스캔 화면 배경
        sage: '#2F7752', // color/sage — 초록 강조 글자
        'sage-soft': '#EEF4F0', // color/sage-soft — 연초록 배경
        'gold-soft': '#F9F4EA', // color/gold-soft — 연노랑 배경
      },
      // 피그마 텍스트 스타일 (Noto Sans KR, 자간 -2%)
      // 굵기는 font-medium(500) / font-bold(700) — components/ui/text.tsx가 글꼴 파일로 바꿔 줌
      fontSize: {
        tab: ['11px', { lineHeight: '14px', letterSpacing: '-0.22px' }], // Tab
        caption: ['12px', { lineHeight: '17px', letterSpacing: '-0.24px' }], // Caption
        label: ['13px', { lineHeight: '18px', letterSpacing: '-0.26px' }], // Label
        body: ['15px', { lineHeight: '22px', letterSpacing: '-0.3px' }], // Body · Body Medium
        subtitle: ['16px', { lineHeight: '24px', letterSpacing: '-0.32px' }], // Subtitle · Button
        title: ['20px', { lineHeight: '28px', letterSpacing: '-0.4px' }], // Title
        display: ['24px', { lineHeight: '32px', letterSpacing: '-0.48px' }], // Display
      },
      borderRadius: {
        card: '14px', // 피그마 카드·입력칸 공통 모서리
      },
    },
  },
  plugins: [],
};
