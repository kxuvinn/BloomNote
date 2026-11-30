import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { BouquetArt } from '@/components/flower-art';
import { Icon } from '@/components/ui/icon';
import { PageTitle } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';

/**
 * 아래 탭 "AI 물어보기" 첫 화면: 가운데에 그림 + 안내 + 입력칸 하나만 (누르면 채팅)
 * 꽃다발 기준 질문은 플라워 카드 · 꽃다발 화면의 "AI에게 물어보기"로 한다.
 * 오른쪽 위 말풍선 → 지난 질문 내역
 */
export default function AiTab() {
  return (
    <Screen bottomInset={false}>
      <PageTitle
        title="AI 물어보기"
        right={
          <Pressable hitSlop={8} onPress={() => router.push('/ai-history')} className="active:opacity-60">
            <Icon name="chat" />
          </Pressable>
        }
      />
      <View className="flex-1 items-center justify-center gap-6 px-6 pb-16">
        <BouquetArt width={110} />
        <View className="items-center gap-1.5">
          <Text className="text-title font-bold text-ink">꽃이 궁금할 때 물어보세요</Text>
          <Text className="text-body text-muted">꽃말, 관리법, 선물 고르기까지 답해 드려요</Text>
        </View>
        {/* 꽃 도감 검색칸과 같은 모양. 누르면 채팅 */}
        <Pressable
          onPress={() => router.push('/ai-chat')}
          className="h-[52px] flex-row items-center gap-2.5 self-stretch rounded-card bg-surface-alt pl-4 pr-1.5 active:opacity-70">
          <Text className="flex-1 text-body text-muted">궁금한 걸 물어보세요</Text>
          <View className="size-10 items-center justify-center rounded-[10px] bg-primary">
            <Icon name="send" size={18} color="#FFFFFF" />
          </View>
        </Pressable>
      </View>
    </Screen>
  );
}
