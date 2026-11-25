import AsyncStorage from '@react-native-async-storage/async-storage';

// 페이크 로그인이라 서버에 사용자 이름이 없다. 마이페이지에 보여줄 이름만 폰에 저장한다.
const KEY = 'bloomnote.displayName';

export async function getDisplayName(): Promise<string> {
  return (await AsyncStorage.getItem(KEY)) || '꽃 친구';
}

export async function setDisplayName(name: string): Promise<void> {
  const trimmed = name.trim();
  if (trimmed) await AsyncStorage.setItem(KEY, trimmed);
}
