import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { getAiHistory, type AiHistoryItem } from '@/lib/ai-history';
import { formatDate } from '@/lib/format';

/**
 * 마이페이지 > 나의 활동 > AI 질문 내역
 * AI에게 물어본 질문과 답변 (이 폰에 저장한 것, lib/ai-history.ts). 날짜별로 묶고, 누르면 답변 전체를 펼친다.
 */
export default function AiHistory() {
  const [items, setItems] = useState<AiHistoryItem[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      getAiHistory().then(setItems);
    }, []),
  );

  // 날짜별 그룹 (최신순으로 저장돼 있음)
  const groups: { day: string; items: AiHistoryItem[] }[] = [];
  for (const item of items ?? []) {
    const day = localDay(item.at);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }

  return (
    <Screen>
      <NavBar title="AI 질문 내역" />
      <ScrollView contentContainerClassName="gap-6 px-6 pb-8 pt-3">
        {items && !items.length ? (
          <View className="items-center gap-4 pt-16">
            <Text className="text-body text-muted">아직 AI에게 물어본 질문이 없어요</Text>
            <Button title="AI에게 물어보기" size="sm" onPress={() => router.navigate('/ai')} />
          </View>
        ) : (
          groups.map((g) => (
            <View key={g.day} className="gap-2.5">
              <Text className="px-1 text-label font-medium text-muted">{formatDate(g.day, true)}</Text>
              <View className="rounded-card border border-line bg-surface px-4">
                {g.items.map((item, i) => {
                  const expanded = open === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => setOpen(expanded ? null : item.id)}
                      className={`gap-1.5 py-4 active:opacity-60 ${i > 0 ? 'border-t border-line' : ''}`}>
                      {item.about ? <Text className="text-caption text-primary">{item.about}</Text> : null}
                      <Text className="text-body font-medium text-ink">{item.question}</Text>
                      <Text className="text-label text-muted" numberOfLines={expanded ? undefined : 2}>
                        {item.answer}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

/** ISO 시각 → 폰 시간대 기준 "YYYY-MM-DD" */
function localDay(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
