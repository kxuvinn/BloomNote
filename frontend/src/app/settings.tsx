import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { API_URL, getHealth } from '@/api';
import { Button } from '@/components/ui/button';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { getUserId, resetUserId } from '@/lib/user-id';

/**
 * 설정 — 피그마 화면 없음. 개발용 정보(서버 상태, 사용자 ID)와 로그아웃만 둔다.
 */
export default function Settings() {
  const [userId, setUserId] = useState('');
  const [server, setServer] = useState('확인 중…');

  useEffect(() => {
    getUserId().then(setUserId);
    getHealth()
      .then((h) => setServer(h.use_mock ? '연결됨 (AI는 가짜 응답)' : '연결됨'))
      .catch((e: Error) => setServer(`연결 실패: ${e.message}`));
  }, []);

  return (
    <Screen>
      <NavBar title="설정" />
      <ScrollView contentContainerClassName="gap-6 px-6 pb-8 pt-3">
        <View className="gap-2 rounded-card border border-line p-5">
          <Text className="text-label font-bold text-muted">개발용 정보</Text>
          <Text className="text-label text-ink">서버: {server}</Text>
          <Text className="text-label text-ink" selectable>
            주소: {API_URL}
          </Text>
          <Text className="text-label text-ink" selectable>
            X-User-Id: {userId}
          </Text>
          <Button
            title="새 사용자로 시작 (ID 초기화)"
            variant="outline"
            size="sm"
            className="mt-2 self-start"
            onPress={async () => {
              await resetUserId();
              setUserId(await getUserId());
            }}
          />
        </View>

        <Button title="로그아웃" variant="outline" onPress={() => router.replace('/welcome')} />
      </ScrollView>
    </Screen>
  );
}
