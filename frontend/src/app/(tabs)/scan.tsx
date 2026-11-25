import { Text } from 'react-native';

import { Placeholder } from '@/components/ui/placeholder';
import { Screen } from '@/components/ui/screen';

/** QR 스캔 · AI 꽃 인식 — UI 확정 전 */
export default function Scan() {
  return (
    <Screen scroll bottomInset={false}>
      <Text className="px-6 pt-4 text-[22px] font-bold text-ink">QR 스캔</Text>
      <Placeholder
        figma="B. 홈 · QR · 플라워 카드"
        todo={[
          'QR 스캔 화면 (expo-camera 설치 필요)',
          '플라워 카드 보기 (GET /cards/{access_token})',
          '내 꽃다발로 기록하기 (POST /records)',
          'QR 없을 때: 사진으로 AI 꽃 인식 → 결과 확인·수정',
        ]}
      />
    </Screen>
  );
}
