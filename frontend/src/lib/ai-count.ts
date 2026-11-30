import AsyncStorage from '@react-native-async-storage/async-storage';

// 마이페이지 "AI 질문" 숫자. 서버에 질문 수를 세는 API가 없어서 폰에만 저장한다.
const KEY = 'bloomnote.aiQuestionCount';

export async function getAiQuestionCount(): Promise<number> {
  return Number((await AsyncStorage.getItem(KEY)) ?? 0) || 0;
}

export async function addAiQuestion(): Promise<void> {
  await AsyncStorage.setItem(KEY, String((await getAiQuestionCount()) + 1));
}
