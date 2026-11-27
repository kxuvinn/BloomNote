import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

// 로그인이 없으니, 앱을 처음 켤 때 UUID를 하나 만들어 폰에 저장해 두고
// 그걸 "이 사용자"라는 표시(X-User-Id 헤더)로 계속 쓴다.
const KEY = 'bloomnote.userId';

// 시연용: .env에 EXPO_PUBLIC_DEMO_USER_ID를 넣으면 모든 기기가 같은 사용자로 동작한다
const DEMO_USER_ID = process.env.EXPO_PUBLIC_DEMO_USER_ID?.trim() || null;

let cached: string | null = null;

export async function getUserId(): Promise<string> {
  if (DEMO_USER_ID) return DEMO_USER_ID;
  if (cached) return cached;

  const saved = await AsyncStorage.getItem(KEY);
  if (saved) {
    cached = saved;
    return saved;
  }

  const created = Crypto.randomUUID();
  await AsyncStorage.setItem(KEY, created);
  cached = created;
  return created;
}

/** 테스트용: 다른 사용자처럼 처음부터 시작하고 싶을 때 */
export async function resetUserId(): Promise<void> {
  cached = null;
  await AsyncStorage.removeItem(KEY);
}
