import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { getBouquets, getMyShop, getRecords } from '@/api';
import { FlowerArt } from '@/components/flower-art';
import { CardBox, ListRow } from '@/components/list-row';
import { PageTitle } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { countAiQuestions } from '@/lib/ai-history';
import { archiveItems } from '@/lib/archive-items';
import { useExamples } from '@/lib/example-store';
import { getDisplayName } from '@/lib/profile';
import { resetMyData } from '@/lib/reset-data';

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

  const examples = useExamples();
  const [name, setName] = useState('');
  const [aiCount, setAiCount] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      getDisplayName().then(setName);
      countAiQuestions().then(setAiCount);
    }, []),
  );

  // 기록 · 질문 내역 모두 지우기 (확인 창을 한 번 띄운다)
  const reset = () =>
    Alert.alert('기록을 모두 지울까요?', '꽃다발 기록과 AI 질문 내역이 모두 삭제돼요. 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '모두 지우기',
        style: 'destructive',
        onPress: async () => {
          try {
            await resetMyData();
            records.reload();
            countAiQuestions().then(setAiCount);
            Alert.alert('모두 지웠어요');
          } catch {
            Alert.alert('지우지 못했어요', '잠시 후 다시 시도해 주세요.');
          }
        },
      },
    ]);

  // 아카이브 화면과 같은 개수 (기록이 없으면 시연용 꽃다발 개수)
  const recordCount = records.data ? String(archiveItems(records.data.items, examples).length) : '-';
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

        <Group title="나의 활동">
          <ListRow icon="grid" title="나의 꽃 아카이브" value={recordCount} onPress={() => router.push('/archive')} />
          <ListRow
            icon="chat"
            title="AI 질문 내역"
            value={aiCount ? String(aiCount) : undefined}
            onPress={() => router.push('/ai-history')}
          />
        </Group>

        {/* 사장님만: 내 꽃집 메뉴를 따로 묶는다 */}
        {shop.data ? (
          <Group title="내 꽃집">
            <ListRow
              icon="qr"
              title="QR 발급 내역"
              value={issuedCount !== undefined ? String(issuedCount) : undefined}
              onPress={() => router.push('/shop/bouquets')}
            />
            <ListRow icon="store" title="매장 관리" onPress={() => router.push('/shop/manage')} />
          </Group>
        ) : null}

        <Group title="설정 · 지원">
          {/* 아직 화면이 없어서 눌리지 않게 둠 */}
          <ListRow icon="bell" title="설정" />
          <ListRow icon="chat" title="고객센터" />
          <ListRow icon="close" title="기록 · 질문 내역 모두 지우기" onPress={reset} />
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
