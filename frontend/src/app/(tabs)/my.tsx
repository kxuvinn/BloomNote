import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { API_URL, getHealth } from '@/api';
import { Button } from '@/components/ui/button';
import { Placeholder } from '@/components/ui/placeholder';
import { Screen } from '@/components/ui/screen';
import { getUserId, resetUserId } from '@/lib/user-id';

/** 마이페이지 — UI 확정 전. 개발용 정보(사용자 ID, 서버 상태)를 임시로 보여준다 */
export default function My() {
  const [userId, setUserId] = useState('');
  const [server, setServer] = useState('확인 중…');

  useEffect(() => {
    getUserId().then(setUserId);
    getHealth()
      .then((h) => setServer(h.use_mock ? '연결됨 (AI는 가짜 응답)' : '연결됨'))
      .catch((e: Error) => setServer(`연결 실패: ${e.message}`));
  }, []);

  return (
    <Screen scroll bottomInset={false}>
      <Text className="px-6 pt-4 text-[22px] font-bold text-ink">마이</Text>
      <Placeholder
        figma="E. 마이페이지"
        todo={['내 정보', '내 꽃집 등록 (POST /shops, GET /shops/me)', '꽃다발 등록 · QR 발급 (사장님)']}
      />

      {/* 개발용: UI 만들 때 지우기 */}
      <View className="mx-6 mt-6 gap-2 rounded-2xl border border-line p-5">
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

      <View className="mx-6 mt-6">
        <Button title="로그아웃" variant="outline" onPress={() => router.replace('/welcome')} />
      </View>
    </Screen>
  );
}
