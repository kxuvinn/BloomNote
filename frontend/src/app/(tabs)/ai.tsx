import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { getRecords, toAbsoluteUrl } from '@/api';
import { FlowerBox } from '@/components/flower-art';
import { Icon } from '@/components/ui/icon';
import { PageTitle } from '@/components/ui/nav-bar';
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
 * 아래 탭 "AI 물어보기" 첫 화면
 * 바로 채팅창을 띄우지 않고: 내 꽃다발 고르기 · 질문 예시 · 자유 질문 → 채팅(/ai-chat)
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
      <PageTitle title="AI 물어보기" />
      <ScrollView contentContainerClassName="gap-7 pb-6 pt-2">
        <View className="gap-1.5 px-6">
          <Text className="text-title font-bold text-ink">꽃이 궁금할 때 물어보세요</Text>
          <Text className="text-body text-muted">꽃말, 관리법, 어울리는 선물까지 AI가 답해 드려요</Text>
        </View>

        {/* 내 꽃다발 기준으로 */}
        <View className="gap-3">
          <Text className="px-6 text-subtitle font-bold text-ink">내 꽃다발로 물어보기</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-6">
            {picks.map((p) => (
              <Pressable key={p.key} onPress={p.open} className="w-[120px] gap-2 active:opacity-70">
                {p.photo ? (
                  <Image source={p.photo} style={{ width: 120, height: 120, borderRadius: 14 }} contentFit="cover" />
                ) : (
                  <FlowerBox
                    flowerId={p.art === 'bouquet' ? undefined : p.art}
                    bouquet={p.art === 'bouquet'}
                    size={120}
                    art={92}
                  />
                )}
                <Text className="text-label font-medium text-ink" numberOfLines={1}>
                  {p.title}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* 질문 예시 */}
        <View className="gap-3 px-6">
          <Text className="text-subtitle font-bold text-ink">이런 걸 물어볼 수 있어요</Text>
          <View className="rounded-card border border-line bg-surface px-4">
            {QUESTIONS.map((q, i) => (
              <Pressable
                key={q}
                onPress={() => router.push({ pathname: '/ai-chat', params: { q } })}
                className={`flex-row items-center gap-3 py-4 active:opacity-60 ${i > 0 ? 'border-t border-line' : ''}`}>
                <Text className="flex-1 text-body text-ink">{q}</Text>
                <Icon name="chevron-right" size={16} color="#C4C4C4" />
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* 자유 질문: 입력창 모양 버튼 → 채팅 */}
      <View className="border-t border-line bg-surface px-4 py-3">
        <Pressable
          onPress={() => router.push('/ai-chat')}
          className="h-[46px] flex-row items-center gap-2.5 rounded-card bg-surface-alt pl-4 pr-1.5 active:opacity-70">
          <Text className="flex-1 text-body text-muted">궁금한 걸 자유롭게 물어보세요</Text>
          <View className="size-9 items-center justify-center rounded-full bg-primary">
            <Icon name="send" size={18} color="#FFFFFF" />
          </View>
        </Pressable>
      </View>
    </Screen>
  );
}
