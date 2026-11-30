import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { getRecords, toAbsoluteUrl } from '@/api';
import { BouquetArt, FlowerArt, flowerBg } from '@/components/flower-art';
import { SectionHeader } from '@/components/section-header';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { EXAMPLES, type PhotoSrc } from '@/lib/examples';

/** 질문 예시: 누르면 바로 그 질문으로 채팅 시작 */
const QUESTIONS = [
  '꽃다발을 더 오래 보려면 어떻게 해야 해?',
  '드라이플라워로 만들 수 있어?',
  '장미 색깔별 꽃말이 궁금해',
  '시든 꽃잎은 어떻게 해?',
];

/** 내 꽃다발 한 칸: 실제 기록이면 recordId, 시연용이면 꽃 목록으로 질문 기준을 넘긴다 */
type Pick = { key: string; title: string; photo?: PhotoSrc; art: string; open: () => void };

/**
 * 아래 탭 "AI 물어보기" 첫 화면: 큰 제목 + 입력칸 · 꽃다발 사진 · 질문 목록, 오른쪽 위 ≡ → 질문 내역
 * 바로 채팅창을 띄우지 않고: 자유 질문 · 내 꽃다발 고르기 · 질문 예시 → 채팅(/ai-chat)
 */
export default function AiTab() {
  const records = useApi(() => getRecords({ sort: 'latest' }));
  useReloadOnFocus(records.reload);

  const picks: Pick[] = [
    ...(records.data?.items ?? []).map((r) => ({
      key: r.record_id,
      title: r.title,
      photo: toAbsoluteUrl(r.images[0]?.image_url),
      art: r.flowers.length === 1 ? r.flowers[0].flower_id : 'bouquet',
      open: () => router.push({ pathname: '/ai-chat', params: { recordId: r.record_id } }),
    })),
    ...EXAMPLES.map((e) => ({
      key: e.id,
      title: e.title,
      photo: e.photos?.[0],
      art: e.art,
      open: () =>
        router.push({
          pathname: '/ai-chat',
          params: { title: e.title, flowerIds: e.flowerIds.join(','), date: e.date, card: e.id },
        }),
    })),
  ];

  return (
    <Screen bottomInset={false}>
      {/* 맨 위: 오른쪽에 메뉴(≡) → 지난 질문 내역 */}
      <View className="h-12 flex-row items-center justify-end px-6">
        <Pressable
          hitSlop={12}
          onPress={() => router.push('/ai-history')}
          className="h-6 w-6 items-center justify-center gap-[5px] active:opacity-60">
          {[0, 1, 2].map((i) => (
            <View key={i} className="h-[2px] w-5 rounded-full bg-ink" />
          ))}
        </Pressable>
      </View>
      <ScrollView contentContainerClassName="gap-9 px-6 pb-8 pt-1">
        {/* 큰 제목 + 안내 + 질문 입력칸 (누르면 채팅) */}
        <View className="gap-5">
          <View className="gap-2">
            <Text className="text-[28px] font-bold leading-[38px] text-ink">
              꽃이 궁금할 때{'\n'}물어보세요
            </Text>
            <Text className="text-body text-muted">꽃말 · 관리법 · 선물 고르기까지 AI가 답해 드려요</Text>
          </View>
          <Pressable
            onPress={() => router.push('/ai-chat')}
            className="h-[52px] flex-row items-center rounded-full border border-line bg-surface pl-5 pr-1.5 active:opacity-70">
            <Text className="flex-1 text-body text-muted">궁금한 걸 물어보세요</Text>
            <View className="size-10 items-center justify-center rounded-full bg-primary">
              <Icon name="send" size={18} color="#FFFFFF" />
            </View>
          </Pressable>
        </View>

        {/* 내 꽃다발 기준으로: 사진 + 제목만 */}
        <View>
          <SectionHeader title="내 꽃다발로 물어보기" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="-mx-6"
            contentContainerClassName="gap-3 px-6">
            {picks.map((p) => (
              <BouquetPick key={p.key} pick={p} />
            ))}
          </ScrollView>
        </View>

        {/* 질문 예시: 글자 목록 (구분선만) */}
        <View>
          <SectionHeader title="이런 걸 물어볼 수 있어요" />
          <View>
            {QUESTIONS.map((q, i) => (
              <Pressable
                key={q}
                onPress={() => router.push({ pathname: '/ai-chat', params: { q } })}
                className={`flex-row items-center py-4 active:opacity-60 ${i > 0 ? 'border-t border-line' : ''}`}>
                <Text className="flex-1 text-body text-ink">{q}</Text>
                <Icon name="chevron-right" size={16} color="#C4C4C4" />
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

/** 꽃다발 한 칸: 사진(없으면 연한 바탕 + 꽃 그림) + 제목 */
function BouquetPick({ pick }: { pick: Pick }) {
  const bouquet = pick.art === 'bouquet';
  return (
    <Pressable onPress={pick.open} className="w-[120px] gap-2 active:opacity-70">
      <View
        className={`size-[120px] items-center justify-center overflow-hidden rounded-2xl ${flowerBg(bouquet ? undefined : pick.art)}`}>
        {pick.photo ? (
          <Image source={pick.photo} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : bouquet ? (
          <BouquetArt width={84} />
        ) : (
          <FlowerArt flowerId={pick.art} size={84} />
        )}
      </View>
      <Text className="text-label font-medium text-ink" numberOfLines={1}>
        {pick.title}
      </Text>
    </Pressable>
  );
}
