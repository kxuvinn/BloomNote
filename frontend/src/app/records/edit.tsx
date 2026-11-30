import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { getRecord } from '@/api';
import { RecordForm } from '@/components/record-form';
import { ErrorBox, Loading } from '@/components/state-view';
import { goBack, NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';

/** 기록 수정 (플라워 카드 · 꽃다발 상세의 ⋯ 메뉴 → 수정하기). 입력 폼은 C-01과 같다 */
export default function EditRecord() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: record, loading, error, reload } = useApi(() => getRecord(id), [id]);

  return (
    <Screen>
      <NavBar title="기록 수정" />
      {loading ? (
        <Loading />
      ) : error || !record ? (
        <View className="px-6 pt-4">
          <ErrorBox message={error ?? '기록을 찾을 수 없어요.'} onRetry={reload} />
        </View>
      ) : (
        <RecordForm record={record} onSaved={goBack} />
      )}
    </Screen>
  );
}
