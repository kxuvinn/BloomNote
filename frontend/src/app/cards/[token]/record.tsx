import { router, useLocalSearchParams } from 'expo-router';

import { RecordForm } from '@/components/record-form';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';

/**
 * 피그마 C-01 기록하기 (QR 플라워 카드의 '기록 남기기' → 여기)
 * 입력 폼은 기록 수정 화면과 같다. 저장하면 아카이브 탭으로 (새 기록이 맨 앞에 보임)
 */
export default function NewRecord() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return (
    <Screen>
      <NavBar title="기록하기" />
      <RecordForm token={token} onSaved={() => router.dismissTo('/archive')} />
    </Screen>
  );
}
