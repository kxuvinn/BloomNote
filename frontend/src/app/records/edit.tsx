import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { getRecord } from '@/api';
import { RecordForm } from '@/components/record-form';
import { ErrorBox, Loading } from '@/components/state-view';
import { goBack, NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';
import { getExample } from '@/lib/example-store';

/**
 * 기록 수정 (플라워 카드 · 꽃다발 상세의 ⋯ 메뉴 → 수정하기). 입력 폼은 C-01과 같다
 * - id: 서버에 저장된 내 기록 / example: 시연용 꽃다발 (이 폰에만 저장)
 */
export default function EditRecord() {
  const { id, example } = useLocalSearchParams<{ id?: string; example?: string }>();
  const { data, loading, error, reload } = useApi(
    async () => (example ? { example: await getExample(example) } : { record: await getRecord(id!) }),
    [id, example],
  );

  return (
    <Screen>
      <NavBar title="기록 수정" />
      {loading ? (
        <Loading />
      ) : data?.record ? (
        <RecordForm record={data.record} onSaved={goBack} />
      ) : data?.example ? (
        <RecordForm example={data.example} onSaved={goBack} />
      ) : (
        <View className="px-6 pt-4">
          <ErrorBox message={error ?? '기록을 찾을 수 없어요.'} onRetry={reload} />
        </View>
      )}
    </Screen>
  );
}
