import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { toAbsoluteUrl, type Card, type Flower, type FlowerRecord } from '@/api';
import { BouquetArt } from '@/components/flower-art';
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
import type { PhotoSrc } from '@/lib/examples';
import { formatDateLong } from '@/lib/format';

/** 내가 이 꽃다발을 기록한 내용 ("내 기록" 탭) */
export type MyRecord = {
  giver: string | null;
  date: string | null;
  reason: string | null;
  memo: string | null;
  /** 내가 올린 사진 */
  photos: PhotoSrc[];
};

/** 화면에 그릴 카드 내용 (QR 카드 / 아카이브의 내 기록 / 시연용 카드 공통) */
export type CardView = {
  title: string;
  /** 날짜 줄 오른쪽 (예: "From. 민지") */
  sub?: string;
  date: string;
  flowers: Flower[];
  /** 카드 사진들 (옆으로 넘겨 봄): 내가 올린 사진만. 사장님 사진은 AI 꽃 인식용이라 보여주지 않는다. 없으면 사진 칸 없음 */
  photos: PhotoSrc[];
  example: boolean;
  /** 시연용 카드 주소 (/cards/example-…), AI 채팅에서 이 카드로 돌아올 때 씀 */
  exampleId?: string;
  /** 아직 기록 안 했으면 null */
  record: MyRecord | null;
  /** 서버에 저장된 내 기록 id (수정 · 삭제 · AI 질문 기준) */
  recordId?: string;
};

/** 서버 카드(QR) · 내 기록을 화면용 카드로. 둘 중 하나는 있어야 한다 */
export function toCardView({ card, record }: { card?: Card | null; record?: FlowerRecord | null }): CardView {
  const flowers = record?.flowers ?? card?.flowers ?? [];
  const photos = (record?.images ?? []).map((i) => toAbsoluteUrl(i.image_url)!);
  return {
    title: record?.title ?? `${flowers.map((f) => f.name).join(' · ') || '선물'} 꽃다발`,
    sub: record?.giver_name ? `From. ${record.giver_name}` : undefined,
    date: record?.received_date ?? card?.created_at ?? record?.created_at ?? '',
    flowers,
    photos,
    example: false,
    record: record
      ? {
          giver: record.giver_name,
          date: record.received_date,
          reason: record.reason,
          memo: record.memo,
          photos,
        }
      : null,
    recordId: record?.record_id,
  };
}

const TABS = ['플라워 카드', '내 기록'] as const;
type Tab = (typeof TABS)[number];

type Props = {
  card: CardView | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  /** QR access_token: 아직 기록 전이면 "내 기록" 탭에서 이 카드로 기록을 만든다 */
  token?: string;
  /** ⋯ 메뉴에서 기록을 삭제한 뒤 */
  onDeleted: () => void;
  /** 처음 열 탭 (QR로 열면 "내 기록") */
  initialTab?: Tab;
};

/**
 * 피그마 B-05 디지털 플라워 카드 화면 (QR 카드 · 아카이브에서 연 내 기록 · 시연용 카드)
 * 위 탭: [플라워 카드 | 내 기록]
 * - 내 기록: 기록했으면 기록 내용, 아직이면 기록하기 입력 폼(C-01)
 * - 기록이 있으면: 오른쪽 위 ⋯(수정 · 삭제), 아래 "AI에게 물어보기"
 */
export function FlowerCardScreen({ card, loading, error, reload, token, onDeleted, initialTab = '플라워 카드' }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab);

  // AI 질문 기준: 내 기록이 있으면 그 기록, 시연용 카드는 이 꽃다발의 꽃들
  const askAi = () => {
    if (!card) return;
    if (card.recordId) {
      router.push({
        pathname: '/ai-chat',
        params: { recordId: card.recordId },
      });
    } else {
      router.push({
        pathname: '/ai-chat',
        params: {
          title: card.title,
          flowerIds: card.flowers.map((f) => f.flower_id).join(','),
          date: (card.record?.date ?? card.date).slice(0, 10),
          card: card.exampleId,
        },
      });
    }
  };

  return (
    <Screen>
      <NavBar
        title="플라워 카드"
        right={
          card?.recordId ? (
            <RecordMenu recordId={card.recordId} onDeleted={onDeleted} />
          ) : card?.exampleId ? (
            // 시연용 카드도 수정 · 삭제 (이 폰에만 저장)
            <RecordMenu exampleId={card.exampleId} onDeleted={onDeleted} />
          ) : null
        }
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
            <CardTab card={card} onWrite={() => setTab('내 기록')} />
          ) : card.record ? (
            <RecordTab card={card} record={card.record} />
          ) : token ? (
            // 아직 기록 안 한 꽃다발: 바로 입력 폼. 저장하면 아카이브 탭으로 (새 기록이 맨 앞에 보임)
            <RecordForm token={token} onSaved={() => router.dismissTo('/archive')} />
          ) : null}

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

/** [플라워 카드] 탭: 카드 + 이 꽃다발의 꽃 + 관리법 */
function CardTab({ card, onWrite }: { card: CardView; onWrite: () => void }) {
  return (
    <ScrollView contentContainerClassName="gap-6 px-6 pb-7 pt-5">
      {/* 디지털 플라워 카드 (이름 · 날짜): 내 기록이 있을 때만. QR을 찍고 아직 기록 전이면 이름 · 날짜가 없어서 숨김 */}
      {card.record ? (
        <View className="items-center gap-2 rounded-card bg-primary-soft px-5 pb-7 pt-6">
          <Pill label="디지털 플라워 카드" tone="primary-on-white" className="self-center" />
          <PhotoPager photos={card.photos} />
          <Text className="mt-1 text-center text-display font-bold text-ink">{card.title}</Text>
          <Text className="text-center text-caption text-muted">
            {[formatDateLong(card.date), card.sub].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ) : (
        // 아직 기록 전 (QR을 막 찍음): 이름 · 날짜 대신 꽃다발 그림 + 기록 안내
        <View className="items-center gap-2 rounded-card bg-primary-soft px-5 pb-6 pt-6">
          <Pill label="디지털 플라워 카드" tone="primary-on-white" className="self-center" />
          <View className="my-2">
            <BouquetArt width={96} />
          </View>
          <Text className="text-center text-title font-bold text-ink">꽃다발이 도착했어요</Text>
          <Text className="text-center text-label text-muted">기록을 남기면 나만의 플라워 카드가 완성돼요</Text>
          <Button title="기록 남기기" className="mt-3 self-stretch" onPress={onWrite} />
        </View>
      )}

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
  );
}

/** [내 기록] 탭: 내가 올린 사진(있을 때만) + 기록 내용 */
function RecordTab({ card, record }: { card: CardView; record: MyRecord }) {
  return (
    <ScrollView contentContainerClassName="gap-5 px-6 pb-7 pt-4">
      {record.photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2.5">
          {record.photos.map((src, i) => (
            <Image key={i} source={src} style={{ width: 120, height: 120, borderRadius: 14 }} contentFit="cover" />
          ))}
        </ScrollView>
      ) : null}
      <View className="gap-1.5">
        {record.reason ? <Pill label={record.reason} /> : null}
        <Text className="text-display font-bold text-ink">{card.title}</Text>
      </View>
      <RecordInfo
        giver={record.giver}
        date={record.date}
        reason={record.reason}
        flowerNames={card.flowers.map((f) => f.name).join(' · ')}
        memo={record.memo}
      />
    </ScrollView>
  );
}

/**
 * 카드 사진: 여러 장이면 옆으로 넘긴다 (아래 제목 · 날짜는 그대로). 아래 점으로 몇 번째인지 표시.
 */
function PhotoPager({ photos }: { photos: PhotoSrc[] }) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  if (!photos.length) return null;

  return (
    <View className="mb-1 self-stretch" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          style={{ borderRadius: 14 }}>
          {photos.map((src, i) => (
            <Image key={i} source={src} style={{ width, height: width }} contentFit="cover" />
          ))}
        </ScrollView>
      ) : null}
      {photos.length > 1 ? (
        <View className="mt-3 flex-row justify-center gap-1.5">
          {photos.map((_, i) => (
            <View key={i} className={`size-1.5 rounded-full ${i === page ? 'bg-primary' : 'bg-line'}`} />
          ))}
        </View>
      ) : null}
    </View>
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
