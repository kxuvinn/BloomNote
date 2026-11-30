import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { getFlower } from '@/api';
import { FlowerArt, flowerBg } from '@/components/flower-art';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Chip, Pill } from '@/components/ui/chip';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';
import { splitMeaning } from '@/lib/format';

const COLOR_NAME: Record<string, string> = {
  red: '빨강',
  pink: '분홍',
  white: '흰색',
  yellow: '노랑',
  orange: '주황',
  purple: '보라',
};

/**
 * 서버의 출처 문장을 [이름, 주소] 목록으로.
 * "특징 출처: 농촌진흥청 농사로 https://... RHS https://..." → [{ name: '농촌진흥청 농사로', url }, { name: 'RHS', url }]
 */
function parseSources(source: string) {
  const body = source.replace(/^[^:]*출처\s*:\s*/, '').trim();
  const list: { name: string; url?: string }[] = [];
  let end = 0;
  for (const m of body.matchAll(/(.*?)\s*(https?:\/\/\S+)/g)) {
    // 이름 없이 주소만 있으면 도메인을 이름으로 (RN의 URL은 hostname을 지원하지 않아 직접 자름)
    const name = m[1].trim() || m[2].replace(/^https?:\/\//, '').split('/')[0];
    list.push({ name, url: m[2] });
    end = (m.index ?? 0) + m[0].length;
  }
  const rest = body.slice(end).trim();
  if (rest) list.push({ name: rest });
  return list;
}

/**
 * 피그마 D-03 꽃 상세 (GET /flowers/{id})
 * ?from=card: 플라워 카드(QR)에서 들어온 경우 → AI 버튼 없음
 */
export default function FlowerDetail() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const showAi = from !== 'card';
  const { data: flower, loading, error, reload } = useApi(() => getFlower(id), [id]);

  return (
    <Screen>
      <NavBar title="꽃 상세" right={<Icon name="heart" size={24} color="#1A1A1A" />} />
      {loading ? (
        <Loading />
      ) : error || !flower ? (
        <View className="px-6 pt-4">
          <ErrorBox message={error ?? '꽃 정보를 찾을 수 없어요.'} onRetry={reload} />
        </View>
      ) : (
        <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-3">
          <View className={`h-60 items-center justify-center rounded-2xl ${flowerBg(flower.flower_id)}`}>
            <FlowerArt flowerId={flower.flower_id} size={190} />
          </View>

          <View className="gap-2">
            <View className="flex-row items-baseline gap-2">
              <Text className="text-display font-bold text-ink">{flower.name}</Text>
              <Text className="text-body text-muted">{flower.name_en}</Text>
            </View>
            <View className="flex-row flex-wrap gap-1.5">
              {splitMeaning(flower.meaning).map((m) => (
                <Pill key={m} label={m} />
              ))}
            </View>
          </View>

          <InfoCard label="특징" text={flower.features} />

          {/* 서버의 관리법은 한 문장이라 카드 하나로 보여준다 (피그마는 물·줄기·환경 3칸) */}
          <View className="gap-3">
            <Text className="text-subtitle font-bold text-ink">관리 방법</Text>
            <View className="flex-row gap-3 rounded-card bg-surface-alt p-4">
              <Icon name="drop" size={18} color="#1A1A1A" />
              <Text className="flex-1 text-body text-ink">{flower.care_info}</Text>
            </View>
          </View>

          {Object.keys(flower.meaning_by_color ?? {}).length > 0 && (
            <View className="gap-2.5">
              <Text className="text-subtitle font-bold text-ink">색깔별 꽃말</Text>
              <View className="flex-row flex-wrap gap-2">
                {Object.entries(flower.meaning_by_color).map(([color, meaning]) => (
                  <Chip key={color} label={`${COLOR_NAME[color] ?? color} · ${meaning}`} />
                ))}
              </View>
            </View>
          )}

          {flower.source ? <Sources source={flower.source} /> : null}
        </ScrollView>
      )}
      {/* 화면 아래 고정 버튼 (회색 카드들과 헷갈리지 않게 빨간 버튼) */}
      {flower && showAi ? (
        <View className="border-t border-line bg-surface px-6 pb-2 pt-3">
          <Button
            title="AI에게 더 물어보기"
            onPress={() => router.push({ pathname: '/ai-chat', params: { flowerId: flower.flower_id } })}
          />
        </View>
      ) : null}
    </Screen>
  );
}

function InfoCard({ label, text }: { label: string; text: string }) {
  return (
    <View className="gap-2 rounded-card bg-surface-alt px-5 py-4">
      <Text className="text-label font-medium text-muted">{label}</Text>
      <Text className="text-body text-ink">{text}</Text>
    </View>
  );
}

/** 출처: 기관 이름만 한 줄씩, 누르면 원문 페이지 */
function Sources({ source }: { source: string }) {
  return (
    <View className="gap-1 border-t border-line pt-4">
      <Text className="mb-1 text-caption font-medium text-muted">출처</Text>
      {parseSources(source).map((s, i) =>
        s.url ? (
          <Pressable
            key={i}
            hitSlop={4}
            onPress={() => WebBrowser.openBrowserAsync(s.url!)}
            className="flex-row items-center gap-1 py-1 active:opacity-60">
            <Text className="text-caption text-muted underline">{s.name}</Text>
            <Icon name="chevron-right" size={12} color="#8E8E8E" />
          </Pressable>
        ) : (
          <Text key={i} className="py-1 text-caption text-muted">
            {s.name}
          </Text>
        ),
      )}
    </View>
  );
}
