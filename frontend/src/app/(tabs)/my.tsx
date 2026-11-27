import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { getBouquets, getMyShop, getRecords } from '@/api';
import { FlowerArt } from '@/components/flower-art';
import { CardBox, ListRow } from '@/components/list-row';
import { PageTitle } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { getAiQuestionCount } from '@/lib/ai-count';
import { archiveItems } from '@/lib/archive-items';
import { getDisplayName } from '@/lib/profile';

/**
 * 피그마 E-01 마이페이지 (일반 회원) / E-02 마이페이지 (사장님)
 * 내 꽃집을 등록했으면(GET /shops/me) 사장님 메뉴가 추가된다.
 */
export default function My() {
  const records = useApi(() => getRecords());
  const shop = useApi(() => getMyShop());
  const bouquets = useApi(async () => ((await getMyShop()) ? getBouquets() : null));
  useReloadOnFocus(records.reload);
  useReloadOnFocus(shop.reload);
  useReloadOnFocus(bouquets.reload);

  const [name, setName] = useState('');
  const [aiCount, setAiCount] = useState(0);
  useFocusEffect(
    useCallback(() => {
      getDisplayName().then(setName);
      getAiQuestionCount().then(setAiCount);
    }, []),
  );

  // 아카이브 화면과 같은 개수 (기록이 없으면 시연용 꽃다발 개수)
  const recordCount = records.data ? String(archiveItems(records.data.items).length) : '-';
  const issuedCount = bouquets.data?.items.filter((b) => b.access_token).length;

  return (
    <Screen bottomInset={false}>
      <PageTitle
        title="마이페이지"
        right={
          <Pressable hitSlop={8} onPress={() => router.push('/notifications')}>
            <Icon name="bell" size={24} color="#1A1A1A" />
          </Pressable>
        }
      />
      <ScrollView contentContainerClassName="gap-7 px-6 pb-8 pt-3">
        {/* 프로필 */}
        <View className="flex-row items-center gap-3.5">
          <View className="size-[60px] items-center justify-center rounded-full bg-primary-soft">
            <FlowerArt flowerId="rose" size={46} />
          </View>
          <View className="flex-1">
            <Text className="text-subtitle font-bold text-ink">{name}</Text>
            {shop.data ? <Text className="text-caption text-muted">{shop.data.name}</Text> : null}
          </View>
          {/* 피그마처럼 글자만 둠 (프로필 수정 화면은 없음) */}
          <View className="flex-row items-center gap-0.5">
            <Text className="text-label font-medium text-muted">프로필 수정</Text>
            <Icon name="chevron-right" size={16} color="#8E8E8E" />
          </View>
        </View>

        {/* 숫자 */}
        <CardBox outlined className="flex-row items-center px-2 py-6">
          <Stat value={recordCount} label="받은 꽃다발" />
          <View className="h-8 w-px bg-line" />
          <Stat value={String(aiCount)} label="AI 질문" />
        </CardBox>

        <Group title="나의 활동">
          <ListRow icon="grid" title="나의 꽃 아카이브" value={recordCount} onPress={() => router.push('/archive')} />
          {shop.data ? (
            <>
              <ListRow
                icon="qr"
                title="QR 발급 내역"
                value={issuedCount !== undefined ? String(issuedCount) : undefined}
                onPress={() => router.push('/shop/bouquets')}
              />
              <ListRow icon="store" title="매장 관리" onPress={() => router.push('/shop/manage')} />
            </>
          ) : null}
        </Group>

        <Group title="설정 · 지원">
          {/* 아직 화면이 없어서 눌리지 않게 둠 */}
          <ListRow icon="bell" title="설정" />
          <ListRow icon="chat" title="고객센터" />
        </Group>

        {/* 일반 회원: 사장님 모드 안내 */}
        {shop.data === null ? (
          <Pressable
            onPress={() => router.push('/shop/register')}
            className="flex-row items-center gap-3 rounded-card bg-sage-soft px-4 py-[18px] active:opacity-70">
            <Icon name="store" size={18} color="#1A1A1A" />
            <View className="flex-1">
              <Text className="text-body font-medium text-ink">꽃집 사장님이신가요?</Text>
              <Text className="text-caption text-sage">내 꽃집 등록하고 QR 발급 시작하기</Text>
            </View>
            <Icon name="chevron-right" size={18} color="#2F7752" />
          </Pressable>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View className="flex-1 items-center gap-0.5">
      <Text className="text-display font-bold text-primary">{value}</Text>
      <Text className="text-caption text-muted">{label}</Text>
    </View>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2.5">
      <Text className="text-label font-medium text-muted">{title}</Text>
      <CardBox outlined className="px-4 py-1.5">
        {children}
      </CardBox>
    </View>
  );
}
