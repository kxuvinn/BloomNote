import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { getMyShop } from '@/api';
import { CardBox, ListRow } from '@/components/list-row';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';

/**
 * 피그마 F-04 매장 관리 (GET /shops/me)
 * 서버에 매장 수정 API · 영업시간 · QR 라벨 설정이 아직 없어서 등록한 정보만 보여준다.
 */
export default function ManageShop() {
  const { data: shop, loading, error, reload } = useApi(() => getMyShop());

  return (
    <Screen>
      <NavBar title="매장 관리" />
      <ScrollView contentContainerClassName="gap-4 px-6 pb-7 pt-2">
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorBox message={error} onRetry={reload} />
        ) : !shop ? (
          <View className="gap-4">
            <Text className="text-body text-muted">아직 등록한 매장이 없어요.</Text>
            <Button title="내 꽃집 등록하기" onPress={() => router.replace('/shop/register')} />
          </View>
        ) : (
          <>
            <CardBox className="flex-row items-center gap-3.5 px-4 py-4">
              <Icon name="store" size={26} color="#1A1A1A" />
              <View className="flex-1 gap-0.5">
                <Text className="text-subtitle font-bold text-ink">{shop.name}</Text>
                <Text className="text-caption text-muted">{shop.address}</Text>
              </View>
              <View className="rounded-md bg-sage-soft px-2.5 py-1">
                <Text className="text-caption text-sage">사장님</Text>
              </View>
            </CardBox>

            <Field label="매장 연락처" value={shop.phone} />
            <Field label="사업자등록번호" value={formatBizNo(shop.business_number)} />

            <CardBox className="px-4 py-1">
              <ListRow title="QR 발급 내역" onPress={() => router.push('/shop/bouquets')} />
              <ListRow title="꽃다발 등록" onPress={() => router.push('/shop/new-bouquet')} />
            </CardBox>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-2">
      <Text className="text-label font-medium text-muted">{label}</Text>
      <View className="h-[52px] justify-center rounded-card border border-line bg-surface px-4">
        <Text className="text-body text-ink">{value}</Text>
      </View>
    </View>
  );
}

/** "1234567890" → "123-45-67890" */
function formatBizNo(n: string) {
  return n.length === 10 ? `${n.slice(0, 3)}-${n.slice(3, 5)}-${n.slice(5)}` : n;
}
