import { Text } from 'react-native';

import { Placeholder } from '@/components/ui/placeholder';
import { Screen } from '@/components/ui/screen';

/** 나의 꽃 아카이브 — UI 확정 전 */
export default function Archive() {
  return (
    <Screen scroll bottomInset={false}>
      <Text className="px-6 pt-4 text-[22px] font-bold text-ink">나의 꽃 아카이브</Text>
      <Placeholder
        figma="C. 꽃다발 기록 · 아카이브"
        todo={[
          '기록 목록 + 검색·정렬 (GET /records?q=&sort=)',
          '기록 상세 (GET /records/{id})',
          '기록 수정·삭제 (PATCH·DELETE /records/{id})',
          '사진 추가 (POST /records/{id}/images)',
        ]}
      />
    </Screen>
  );
}
