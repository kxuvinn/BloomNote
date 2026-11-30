import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { getCard, getFlowers, getRecords, toAbsoluteUrl, type Flower } from '@/api';
import { BouquetArt, FlowerArt } from '@/components/flower-art';
import { Divider, FlowerRow } from '@/components/flower-tile';
import { RecordForm } from '@/components/record-form';
import { RecordInfo } from '@/components/record-info';
import { RecordMenu } from '@/components/record-menu';
import { SectionHeader } from '@/components/section-header';
import { ErrorBox, Loading } from '@/components/state-view';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useApi, useReloadOnFocus } from '@/hooks/use-api';
import { findExample, isExampleId } from '@/lib/examples';
import { formatDateLong } from '@/lib/format';

/** 내가 이 꽃다발을 기록한 내용 ("내 기록" 탭) */
type MyRecord = {
  giver: string | null;
  date: string | null;
  reason: string | null;
  memo: string | null;
};

/** 화면에 그릴 카드 내용 (실제 카드 / 시연용 카드 공통) */
type CardView = {
  title: string;
  /** 날짜 줄 오른쪽 (예: "From. 민지") */
  sub?: string;
  date: string;
  flowers: Flower[];
  message: string | null;
  photo?: string;
  /** 사진이 없을 때 그림: 'bouquet' 또는 꽃 id */
  art: string;
  example: boolean;
  /** 아직 기록 안 했으면 null */
  record: MyRecord | null;
  /** 서버에 저장된 내 기록 id (수정 · 삭제 · AI 질문 기준) */
  recordId?: string;
};

async function loadCard(token: string): Promise<CardView> {
  if (isExampleId(token)) {
    // 시연용 카드: 꽃 정보만 서버 꽃 도감에서 가져온다
    const ex = findExample(token);
    if (!ex) throw new Error('카드를 찾을 수 없어요.');
    const all = (await getFlowers()).items;
    return {
      title: ex.title,
      sub: `From. ${ex.giver}`,
      date: ex.date,
      flowers: ex.flowerIds.map((id) => all.find((f) => f.flower_id === id)).filter((f): f is Flower => !!f),
      message: ex.message ?? null,
      art: ex.art,
      example: true,
      record: { giver: ex.giver, date: ex.date, reason: ex.reason, memo: ex.memo ?? null },
    };
  }

  const [card, records] = await Promise.all([getCard(token), getRecords()]);
  // 같은 꽃다발을 기록한 게 있으면 가장 최근 것
  const mine = records.items.find((r) => r.bouquet_id === card.bouquet_id);
  return {
    title: mine?.title ?? `${card.flowers.map((f) => f.name).join(' · ') || '선물'} 꽃다발`,
    sub: mine?.giver_name ? `From. ${mine.giver_name}` : undefined,
    date: mine?.received_date ?? card.created_at,
    flowers: card.flowers,
    message: card.message,
    photo: toAbsoluteUrl(card.photo_url),
    art: 'bouquet',
    example: false,
    record: mine
      ? { giver: mine.giver_name, date: mine.received_date, reason: mine.reason, memo: mine.memo }
      : null,
    recordId: mine?.record_id,
  };
}

const TABS = ['플라워 카드', '내 기록'] as const;
type Tab = (typeof TABS)[number];

/**
 * 피그마 B-05 디지털 플라워 카드 (GET /cards/{access_token}, 또는 /cards/example-… 시연용)
 * 위 탭: [플라워 카드 | 내 기록]
 * - 내 기록: 기록했으면 꽃다발 상세(C-03)의 정보, 아직이면 기록하기 입력 폼(C-01)
 */
export default function FlowerCard() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { data: card, loading, error, reload } = useApi(() => loadCard(token), [token]);
  const [tab, setTab] = useState<Tab>('플라워 카드');
  // 기록 수정 화면에서 돌아오면 바뀐 내용으로 (다시 불러오는 동안 화면은 그대로 둔다)
  useReloadOnFocus(reload);

  // AI 질문 기준: 내 기록이 있으면 그 기록, 시연용 카드는 이 꽃다발의 꽃들
  const askAi = () => {
    if (!card) return;
    if (card.recordId) {
      router.push({ pathname: '/ai-chat', params: { recordId: card.recordId } });
    } else {
      router.push({
        pathname: '/ai-chat',
        params: {
          title: card.title,
          flowerIds: card.flowers.map((f) => f.flower_id).join(','),
          date: (card.record?.date ?? card.date).slice(0, 10),
        },
      });
    }
  };

  return (
    <Screen>
      <NavBar
        title="플라워 카드"
        right={card?.recordId ? <RecordMenu recordId={card.recordId} onDeleted={reload} /> : null}
      />
      {loading && !card ? (
        <Loading />
      ) : error || !card ? (
        <View className="px-6 pt-4">
          <ErrorBox message={error ?? '카드를 찾을 수 없어요.'} onRetry={reload} />
        </View>
      ) : (
        <>
          <Tabs value={tab} onChange={setTab} />

          {tab === '플라워 카드' ? (
            <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-4">
              {/* 카드 */}
              <View className="items-center gap-2 rounded-card bg-primary-soft px-5 pb-7 pt-6">
                <Pill label="디지털 플라워 카드" tone="primary-on-white" className="self-center" />
                {card.photo ? (
                  <Image
                    source={{ uri: card.photo }}
                    style={{ width: 190, height: 207, borderRadius: 14 }}
                    contentFit="cover"
                  />
                ) : card.art === 'bouquet' ? (
                  <BouquetArt width={190} />
                ) : (
                  <FlowerArt flowerId={card.art} size={190} />
                )}
                <Text className="text-center text-display font-bold text-ink">{card.title}</Text>
                <Text className="text-center text-caption text-muted">
                  {[formatDateLong(card.date), card.sub].filter(Boolean).join(' · ')}
                </Text>
                {card.message ? (
                  <Text className="mt-2 text-center text-body text-ink">“{card.message}”</Text>
                ) : null}
              </View>

              {/* 이 꽃다발의 꽃 */}
              <View>
                <SectionHeader title="이 꽃다발의 꽃" right={`${card.flowers.length}종`} />
                <View className="gap-3.5 rounded-card bg-surface-alt px-5 py-4">
                  {card.flowers.map((f, i) => (
                    <Fragment key={f.flower_id}>
                      {i > 0 && <Divider />}
                      <FlowerRow
                        flower={f}
                        onPress={() =>
                          router.push({
                            pathname: '/flowers/[id]',
                            // 아직 기록 전인 QR 카드에서는 꽃 상세에도 AI 버튼을 숨긴다
                            params: card.record ? { id: f.flower_id } : { id: f.flower_id, from: 'card' },
                          })
                        }
                      />
                    </Fragment>
                  ))}
                </View>
              </View>

              {/* 관리법: 피그마의 작은 카드 3칸 모양으로, 꽃마다 한 칸 (서버 care_info) */}
              <View>
                <SectionHeader title="이 꽃다발 관리법" right="꽃다발 구성 기준" />
                <View className="flex-row flex-wrap gap-2.5">
                  {card.flowers.map((f) => (
                    <View key={f.flower_id} className="min-w-[30%] flex-1 gap-2 rounded-card bg-surface-alt p-3.5">
                      <Icon name="drop" size={18} />
                      <Text className="text-label font-medium text-ink">{f.name}</Text>
                      <Text className="text-caption text-muted">{f.care_info}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </ScrollView>
          ) : card.record ? (
            <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-4">
              <View className="gap-1.5">
                {card.record.reason ? <Pill label={card.record.reason} /> : null}
                <Text className="text-display font-bold text-ink">{card.title}</Text>
              </View>
              <RecordInfo
                giver={card.record.giver}
                date={card.record.date}
                reason={card.record.reason}
                flowerNames={card.flowers.map((f) => f.name).join(' · ')}
                memo={card.record.memo}
              />
            </ScrollView>
          ) : (
            // 아직 기록 안 한 꽃다발: 바로 입력 폼. 저장하면 아카이브 탭으로 (새 기록이 맨 앞에 보임)
            <RecordForm token={token} onSaved={() => router.dismissTo('/archive')} />
          )}

          {/* 기록한 꽃다발만 AI 버튼 (QR을 찍고 아직 기록 전이면 없음) */}
          {card.record ? (
            <View className="border-t border-line bg-surface px-6 pb-2 pt-3">
              <Button title="AI에게 물어보기" onPress={askAi} />
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/** 위쪽 탭 두 칸: 글자 + 선택된 칸 아래 굵은 밑줄 */
function Tabs({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  return (
    <View className="flex-row border-b border-line px-6">
      {TABS.map((t) => {
        const on = value === t;
        return (
          <Pressable key={t} onPress={() => onChange(t)} className="flex-1 items-center pt-2">
            <Text className={`pb-3 text-subtitle ${on ? 'font-bold text-ink' : 'font-medium text-muted'}`}>{t}</Text>
            {/* 선택 표시: 칸 전체 너비의 2px 줄 */}
            <View className={`-mb-px h-[2px] self-stretch ${on ? 'bg-ink' : 'bg-transparent'}`} />
          </Pressable>
        );
      })}
    </View>
  );
}
