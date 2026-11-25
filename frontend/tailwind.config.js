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
        'on-primary': '#FFFFFF', // color/on-primary
        ink: '#1A1A1A', // color/ink — 기본 글자
        muted: '#8E8E8E', // color/muted — 보조 글자
        line: '#ECECEC', // color/line — 테두리
        surface: '#FFFFFF', // color/surface
        bg: '#FFFFFF', // color/bg
        // 피그마 화면에서 쓰인 연한 배경 (배너·꽃 타일)
        'primary-soft': '#FBEDEF',
        'cream-soft': '#F7F3E8',
        'mint-soft': '#EDF3EE',
      },
      // 피그마 텍스트 스타일: Label 13 / Body 15 / Subtitle·Button 16
      fontSize: {
        label: ['13px', '18px'],
        body: ['15px', '22px'],
        subtitle: ['16px', '24px'],
      },
    },
  },
  plugins: [],
};
