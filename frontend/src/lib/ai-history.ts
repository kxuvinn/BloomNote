import AsyncStorage from '@react-native-async-storage/async-storage';

// "AI 질문 내역". 서버에 질문 내역을 불러오는 API가 없어서 이 폰에만 저장한다 (최근 대화 50개).
// 채팅 화면을 한 번 열 때마다 대화 하나. 내역에서 누르면 그 대화를 다시 열어 이어서 물어볼 수 있다.
const KEY = 'bloomnote.aiHistory';
const MAX = 50;

/** 질문 하나 + 답변 하나 */
export type AiTurn = { question: string; answer: string };

/** 어떤 기준으로 물었는지: /ai-chat 주소 값 그대로 (다시 열 때 같은 기준으로) */
export type AiChatParams = {
  recordId?: string;
  flowerId?: string;
  title?: string;
  flowerIds?: string;
  date?: string;
  card?: string;
};

export type AiSession = {
  id: string;
  /** 마지막으로 질문한 시각 (ISO) */
  at: string;
  /** "장미 · 데이지 기준" 같은 기준 표시, 일반 질문이면 없음 */
  about?: string;
  params: AiChatParams;
  turns: AiTurn[];
};

/** 예전 형식(질문 하나씩 저장)도 대화 하나짜리로 바꿔서 읽는다 */
type OldItem = { id: string; question: string; answer: string; at: string; about?: string };

export async function getAiSessions(): Promise<AiSession[]> {
  try {
    const raw: (AiSession | OldItem)[] = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
    return raw.map((x) =>
      'turns' in x
        ? x
        : { id: x.id, at: x.at, about: x.about, params: {}, turns: [{ question: x.question, answer: x.answer }] },
    );
  } catch {
    return [];
  }
}

export async function getAiSession(id: string): Promise<AiSession | null> {
  return (await getAiSessions()).find((s) => s.id === id) ?? null;
}

/** 지금까지 한 질문 수 (마이페이지 숫자) */
export async function countAiQuestions(): Promise<number> {
  return (await getAiSessions()).reduce((n, s) => n + s.turns.length, 0);
}

/** 대화에 질문 · 답변 하나를 더하고 맨 앞으로 (처음이면 새 대화) */
export async function addAiTurn(
  sessionId: string,
  base: { about?: string; params: AiChatParams },
  turn: AiTurn,
): Promise<void> {
  const all = await getAiSessions();
  const old = all.find((s) => s.id === sessionId);
  const next: AiSession = {
    id: sessionId,
    at: new Date().toISOString(),
    about: base.about ?? old?.about,
    params: old?.params ?? base.params,
    turns: [...(old?.turns ?? []), turn],
  };
  await AsyncStorage.setItem(KEY, JSON.stringify([next, ...all.filter((s) => s.id !== sessionId)].slice(0, MAX)));
}

/** 새 대화 id */
export const newAiSessionId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** 질문 내역 모두 지우기 (마이페이지 "기록 · 질문 내역 모두 지우기") */
export const clearAiHistory = () => AsyncStorage.removeItem(KEY);
