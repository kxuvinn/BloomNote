import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { getRecords } from '@/api';
import { ArchiveMini } from '@/components/archive-mini';
import { CardBox, ListRow } from '@/components/list-row';
import { SectionHeader } from '@/components/section-header';
import { Icon } from '@/components/ui/icon';
import { PageTitle } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { archiveItems, type ArchiveItem } from '@/lib/archive-items';
import { findExample } from '@/lib/examples';

/** 질문 예시: 누르면 바로 그 질문으로 채팅 시작 */
const QUESTIONS = [
  '꽃다발을 더 오래 보려면 어떻게 해야 해?',
  '드라이플라워로 만들 수 있어?',
  '장미 색깔별 꽃말이 궁금해',
  '시든 꽃잎은 어떻게 해?',
];

/** 아카이브 카드를 누르면 플라워 카드 대신 그 꽃다발 기준 채팅으로 */
function askAbout(item: ArchiveItem): ArchiveItem {
  const ex = item.example ? findExample(item.key) : undefined;
  return {
    ...item,
    open: () =>
      ex
        ? router.push({
            pathname: '/ai-chat',
            params: { title: ex.title, flowerIds: ex.flowerIds.join(','), date: ex.date, card: ex.id },
          })
        : router.push({ pathname: '/ai-chat', params: { recordId: item.key } }),
  };
}

/**
 * 아래 탭 "AI 물어보기" 첫 화면 — 다른 탭과 같은 부품만 쓴다
 * 탭 제목 줄(아카이브 · 마이와 같음) · 입력칸(꽃 도감 검색칸과 같음) · 아카이브 카드(홈과 같음) · 목록(마이페이지와 같음)
 * 오른쪽 위 말풍선 → 지난 질문 내역
 */
export default function AiTab() {
  const records = useApi(() => getRecords({ sort: 'latest' }));
  useReloadOnFocus(records.reload);

  return (
    <Screen bottomInset={false}>
      <PageTitle
        title="AI 물어보기"
        right={
          <Pressable hitSlop={8} onPress={() => router.push('/ai-history')} className="active:opacity-60">
            <Icon name="chat" />
          </Pressable>
        }
      />
      <ScrollView contentContainerClassName="gap-7 px-6 pb-8 pt-1">
        <View className="gap-4">
          <Text className="text-body text-muted">꽃이 궁금할 때 무엇이든 물어보세요</Text>
          {/* 꽃 도감 검색칸과 같은 모양. 누르면 채팅 */}
          <Pressable
            onPress={() => router.push('/ai-chat')}
            className="h-[48px] flex-row items-center gap-2.5 rounded-card bg-surface-alt px-4 active:opacity-70">
            <Icon name="send" size={20} color="#8E8E8E" />
            <Text className="flex-1 text-body text-muted">꽃말, 관리법, 선물 고르기…</Text>
          </Pressable>
        </View>

        {/* 홈 "나의 꽃 아카이브"와 같은 카드 */}
        <View>
          <SectionHeader title="내 꽃다발로 물어보기" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-6"
            contentContainerClassName="gap-3 px-6">
            {archiveItems(records.data?.items).map((item) => (
              <ArchiveMini key={item.key} item={askAbout(item)} />
            ))}
          </ScrollView>
        </View>

        {/* 마이페이지 메뉴와 같은 목록 */}
        <View>
          <SectionHeader title="이런 걸 물어볼 수 있어요" />
          <CardBox outlined className="px-4 py-1.5">
            {QUESTIONS.map((q) => (
              <ListRow key={q} title={q} onPress={() => router.push({ pathname: '/ai-chat', params: { q } })} />
            ))}
          </CardBox>
        </View>
      </ScrollView>
    </Screen>
  );
}
