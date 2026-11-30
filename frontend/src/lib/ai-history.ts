import AsyncStorage from '@react-native-async-storage/async-storage';

// 마이페이지 "AI 질문 내역". 서버에 질문 내역을 불러오는 API가 없어서 이 폰에만 저장한다 (최근 100개).
const KEY = 'bloomnote.aiHistory';
const MAX = 100;

export type AiHistoryItem = {
  id: string;
  question: string;
  answer: string;
  /** 질문한 시각 (ISO) */
  at: string;
  /** 어떤 꽃다발 · 꽃 기준이었는지 (예: "장미 · 데이지 기준"), 일반 질문이면 없음 */
  about?: string;
};

export async function getAiHistory(): Promise<AiHistoryItem[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
  } catch {
    return [];
  }
}

/** 답변을 받은 질문 하나를 맨 앞에 저장 */
export async function addAiHistory(item: Omit<AiHistoryItem, 'id' | 'at'>): Promise<void> {
  const at = new Date().toISOString();
  const next = [{ ...item, id: `${Date.now()}`, at }, ...(await getAiHistory())].slice(0, MAX);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}
