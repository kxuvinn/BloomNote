import { useLocalSearchParams } from 'expo-router';

import { ChatView } from '@/components/chat-view';
import { Screen } from '@/components/ui/screen';

/**
 * 피그마 D-01 AI 꽃 관리 챗봇 — 꽃다발 상세·꽃 상세의 "AI에게 물어보기"에서 열림 (하단 메뉴 없음)
 *   /ai-chat?recordId=...  → 그 꽃다발 기준
 *   /ai-chat?flowerId=...  → 그 꽃 기준
 *   /ai-chat?title=...&flowerIds=rose,daisy&date=YYYY-MM-DD → 그 꽃다발 기준 (시연용 카드)
 */
export default function AiChat() {
  const { recordId, flowerId, title, flowerIds, date } = useLocalSearchParams<{
    recordId?: string;
    flowerId?: string;
    title?: string;
    flowerIds?: string;
    date?: string;
  }>();
  const bouquet = title && flowerIds ? { title, flowerIds: flowerIds.split(','), date } : undefined;
  return (
    <Screen>
      <ChatView recordId={recordId} flowerId={flowerId} bouquet={bouquet} showBack />
    </Screen>
  );
}
