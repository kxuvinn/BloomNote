import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { getAiSessions, type AiSession } from '@/lib/ai-history';
import { formatDate } from '@/lib/format';

/**
 * AI 질문 내역 (마이페이지 > 나의 활동, AI 탭 오른쪽 위 ≡)
 * 대화 하나가 한 줄: 첫 질문 · 마지막 답변 미리보기. 누르면 그 대화를 다시 열어 이어서 물어볼 수 있다.
 * 이 폰에 저장한 것 (lib/ai-history.ts). 내역이 없으면 가운데에 안내 문구만.
 */
export default function AiHistory() {
  const [sessions, setSessions] = useState<AiSession[] | null>(null);

  // 대화를 이어서 하고 돌아오면 최신 순서로
  useFocusEffect(
    useCallback(() => {
      getAiSessions().then(setSessions);
    }, []),
  );

  // 날짜별 그룹 (최신순으로 저장돼 있음)
  const groups: { day: string; items: AiSession[] }[] = [];
  for (const s of sessions ?? []) {
    const day = localDay(s.at);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(s);
    else groups.push({ day, items: [s] });
  }

  return (
    <Screen>
      <NavBar title="AI 질문 내역" />
      {sessions && !sessions.length ? (
        // 내역이 없으면 화면 한가운데 문구만
        <View className="flex-1 items-center justify-center pb-16">
          <Text className="text-body text-muted">아직 AI에게 물어본 질문이 없어요</Text>
        </View>
      ) : (
        <ScrollView contentContainerClassName="gap-6 px-6 pb-8 pt-3">
          {groups.map((g) => (
            <View key={g.day} className="gap-2.5">
              <Text className="px-1 text-label font-medium text-muted">{formatDate(g.day, true)}</Text>
              <View className="rounded-card border border-line bg-surface px-4">
                {g.items.map((s, i) => (
                  <Pressable
                    key={s.id}
                    onPress={() => router.push({ pathname: '/ai-chat', params: { session: s.id } })}
                    className={`flex-row items-center gap-3 py-4 active:opacity-60 ${i > 0 ? 'border-t border-line' : ''}`}>
                    <View className="flex-1 gap-1">
                      {s.about ? <Text className="text-caption text-primary">{s.about}</Text> : null}
                      <Text className="text-body font-medium text-ink" numberOfLines={1}>
                        {s.turns[0]?.question}
                      </Text>
                      <Text className="text-label text-muted" numberOfLines={2}>
                        {s.turns.at(-1)?.answer}
                      </Text>
                      {s.turns.length > 1 ? (
                        <Text className="text-caption text-muted">질문 {s.turns.length}개</Text>
                      ) : null}
                    </View>
                    <Icon name="chevron-right" size={16} color="#C4C4C4" />
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}

/** ISO 시각 → 폰 시간대 기준 "YYYY-MM-DD" */
function localDay(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
