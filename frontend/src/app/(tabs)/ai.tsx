import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { getRecords } from '@/api';
import { ArchiveMini } from '@/components/archive-mini';
import { SectionHeader } from '@/components/section-header';
import { Icon } from '@/components/ui/icon';
import { PageTitle } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { archiveItems, type ArchiveItem } from '@/lib/archive-items';
import { findExample } from '@/lib/examples';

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
 * 탭 제목 줄(아카이브 · 마이와 같음) · 입력칸(꽃 도감 검색칸과 같음) · 아카이브 카드(홈과 같음)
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
      </ScrollView>
    </Screen>
  );
}
