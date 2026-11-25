import { NavBar } from '@/components/ui/nav-bar';
import { Placeholder } from '@/components/ui/placeholder';
import { Screen } from '@/components/ui/screen';

/**
 * 피그마 B-04 AI 꽃 인식 결과 — 아직 못 만듦
 * POST /vision/predict는 { image_url }(서버에 올라간 사진 주소)를 받는데,
 * 일반 사용자가 사진을 올릴 API가 없어서 백엔드와 먼저 정해야 한다.
 */
export default function Recognize() {
  return (
    <Screen>
      <NavBar title="AI 인식" />
      <Placeholder
        figma="B. 홈 · QR · 플라워 카드 > B-04 AI 꽃 인식 결과"
        todo={[
          '백엔드: 수령자가 사진을 올릴 API 필요 (vision/predict는 image_url만 받음)',
          '사진 선택 → AI 인식 → 꽃 이름 · 일치도 · 꽃말 · 특징 · 관리',
          '일치도 0.6 미만이면 후보 중 직접 고르기',
        ]}
      />
    </Screen>
  );
}
