import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { EXAMPLES, type ExampleBouquet } from './examples';

// 시연용 꽃다발(서버 기록이 아님)을 수정 · 삭제한 내용. 이 폰에만 저장한다.
const KEY = 'bloomnote.examples';

/** 수정할 수 있는 칸 (기록 수정 폼과 같은 칸) */
export type ExampleEdit = Pick<ExampleBouquet, 'title' | 'giver' | 'date' | 'reason' | 'memo'>;

type Saved = { hidden: string[]; edits: Record<string, ExampleEdit> };

let state: Saved = { hidden: [], edits: {} };
let loaded: Promise<void> | null = null;
let shown: ExampleBouquet[] = EXAMPLES;
const listeners = new Set<() => void>();

function apply() {
  shown = EXAMPLES.filter((e) => !state.hidden.includes(e.id)).map((e) => ({ ...e, ...state.edits[e.id] }));
  listeners.forEach((l) => l());
}

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = { hidden: [], edits: {}, ...JSON.parse(raw) };
    })
    .catch(() => {})
    .then(apply);
  return loaded;
}

async function save(next: Saved) {
  await load();
  state = next;
  apply();
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}

/** 보여줄 시연용 꽃다발 (삭제한 건 빠지고, 수정한 내용이 반영됨) */
export async function getExamples() {
  await load();
  return shown;
}

export async function getExample(id: string) {
  return (await getExamples()).find((e) => e.id === id) ?? null;
}

/** 화면에서: 수정 · 삭제하면 바로 다시 그려진다 */
export function useExamples() {
  useEffect(() => {
    load();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => shown,
  );
}

export const editExample = (id: string, edit: ExampleEdit) =>
  save({ ...state, edits: { ...state.edits, [id]: edit } });

export const deleteExample = (id: string) => save({ ...state, hidden: [...new Set([...state.hidden, id])] });

/** 시연용 꽃다발을 모두 지운다 (마이페이지 "기록 · 질문 내역 모두 지우기") */
export const deleteAllExamples = () => save({ hidden: EXAMPLES.map((e) => e.id), edits: {} });
