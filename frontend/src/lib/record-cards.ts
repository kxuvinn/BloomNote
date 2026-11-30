import AsyncStorage from '@react-native-async-storage/async-storage';

// 서버 기록(RecordOut)에는 QR 카드의 access_token이 없어서, 기록을 만들 때 폰에 짝을 저장해 둔다.
// → 아카이브에서 기록을 열 때 판매자가 넣은 사진 · 메시지까지 플라워 카드로 보여줄 수 있다.
// (이 기능 전에 만든 기록이나 다른 폰에서 만든 기록은 짝이 없어서 내 기록 내용만으로 카드를 그린다)
const KEY = 'bloomnote.recordCards';

async function readAll(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
  } catch {
    return {};
  }
}

/** 기록 id → QR access_token 저장 */
export async function saveRecordCard(recordId: string, token: string) {
  const all = await readAll();
  all[recordId] = token;
  await AsyncStorage.setItem(KEY, JSON.stringify(all));
}

/** 기록 id로 QR access_token 찾기 (없으면 null) */
export async function findRecordCard(recordId: string): Promise<string | null> {
  return (await readAll())[recordId] ?? null;
}
