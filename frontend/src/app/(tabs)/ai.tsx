import { Text } from 'react-native';

import { Placeholder } from '@/components/ui/placeholder';
import { Screen } from '@/components/ui/screen';

/** AI 관리 (챗봇) — UI 확정 전 */
export default function Ai() {
  return (
    <Screen scroll bottomInset={false}>
      <Text className="px-6 pt-4 text-[22px] font-bold text-ink">AI 관리</Text>
      <Placeholder
        figma="D. AI 관리 · 꽃 도감"
        todo={[
          '꽃 관리 챗봇 (POST /chat — 지금은 가짜 응답)',
          '기록별 관리법·일정 (GET /records/{id}/care, /schedule)',
          '꽃 상태 기록 (POST /records/{id}/status)',
          '선물 상황별 추천 (POST /recommendations)',
        ]}
      />
    </Screen>
  );
}
