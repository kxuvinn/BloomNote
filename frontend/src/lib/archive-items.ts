import { router } from 'expo-router';

import { toAbsoluteUrl, type FlowerRecord } from '@/api';

import type { ExampleBouquet, PhotoSrc } from './examples';

/** 아카이브 카드 한 칸 (실제 기록 / 예시 공통) */
export type ArchiveItem = {
  key: string;
  title: string;
  giver: string | null;
  date: string; // YYYY-MM-DD
  /** 그림: 'bouquet' 또는 꽃 id */
  art: string;
  photo?: PhotoSrc;
  example: boolean;
  open: () => void;
};

/** 실제 기록 → 누르면 꽃다발 상세(C-03) */
export function fromRecord(r: FlowerRecord): ArchiveItem {
  const ids = r.flowers.map((f) => f.flower_id);
  return {
    key: r.record_id,
    title: r.title,
    giver: r.giver_name,
    date: (r.received_date ?? r.created_at).slice(0, 10),
    art: ids.length === 1 ? ids[0] : 'bouquet',
    photo: toAbsoluteUrl(r.images[0]?.image_url),
    example: false,
    open: () => router.push({ pathname: '/records/[id]', params: { id: r.record_id } }),
  };
}

/** 예시 → 누르면 예시 플라워 카드(B-05) */
export function fromExample(e: ExampleBouquet): ArchiveItem {
  return {
    key: e.id,
    title: e.title,
    giver: e.giver,
    date: e.date,
    art: e.art,
    photo: e.photos?.[0],
    example: true,
    open: () => router.push({ pathname: '/cards/[token]', params: { token: e.id } }),
  };
}

/**
 * 내 기록(최신순) 뒤에 시연용 꽃다발이 이어진다 — 새로 기록해도 시연용은 남아 있음
 * examples: useExamples() (⋯ 메뉴로 삭제한 시연용은 빠져 있음)
 */
export function archiveItems(records: FlowerRecord[] | undefined, examples: ExampleBouquet[]): ArchiveItem[] {
  return [...(records ?? []).map(fromRecord), ...examples.map(fromExample)];
}
