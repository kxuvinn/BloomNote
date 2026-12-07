import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { getFlowers } from '@/api';
import { RecordForm } from '@/components/record-form';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi } from '@/hooks/use-api';
import { takePhoto } from '@/lib/photo-handoff';

/**
 * 피그마 C-01 기록하기 — QR 없이 (B-04 AI 인식 결과의 '이 꽃다발로 기록하기' → 여기)
 * 고른 꽃으로 POST /records/direct. 인식에 쓴 사진은 사진 칸에 미리 들어가 있다(빼도 됨)
 * 저장하면 아카이브 탭으로 (새 기록이 맨 앞에 보임)
 */
export default function RecordWithoutQr() {
  const { flowers, photo } = useLocalSearchParams<{ flowers?: string; photo?: string }>();
  const flowerIds = (flowers ?? '').split(',').filter(Boolean);
  const uri = takePhoto(photo); // 앱을 새로 불러왔으면 없음 → 사진 없이 기록 (직접 추가 가능)
  const all = useApi(() => getFlowers());
  const names = flowerIds.map((id) => all.data?.items.find((f) => f.flower_id === id)?.name ?? id).join(' · ');

  return (
    <Screen>
      <NavBar title="기록하기" />
      {flowerIds.length ? (
        <>
          <View className="mx-6 mt-3 flex-row items-center gap-2 rounded-card bg-surface-alt px-4 py-3">
            <Text className="text-label text-muted">기록할 꽃</Text>
            <Text className="flex-1 text-body font-medium text-ink" numberOfLines={1}>
              {all.loading ? '…' : names}
            </Text>
          </View>
          <RecordForm
            flowerIds={flowerIds}
            photo={uri ? { uri } : undefined}
            onSaved={() => router.dismissTo('/archive')}
          />
        </>
      ) : (
        <Text className="px-6 pt-6 text-body text-muted">기록할 꽃을 찾을 수 없어요. 다시 골라 주세요.</Text>
      )}
    </Screen>
  );
}
