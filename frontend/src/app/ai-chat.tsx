import { useLocalSearchParams } from 'expo-router';

import { ChatView } from '@/components/chat-view';
import { Screen } from '@/components/ui/screen';

/**
 * 피그마 D-01 AI 채팅 — "AI에게 물어보기" 버튼, AI 탭에서 열림 (하단 메뉴 없음)
 *   /ai-chat               → 기준 없이 일반 질문
 *   ...&q=질문             → 열리자마자 그 질문을 보냄
 *   /ai-chat?recordId=...  → 그 꽃다발 기준
 *   /ai-chat?flowerId=...  → 그 꽃 기준
 *   /ai-chat?title=...&flowerIds=rose,daisy&date=YYYY-MM-DD&card=example-… → 그 꽃다발 기준 (시연용 카드)
 */
export default function AiChat() {
  const { recordId, flowerId, title, flowerIds, date, card, q } = useLocalSearchParams<{
    recordId?: string;
    flowerId?: string;
    title?: string;
    flowerIds?: string;
    date?: string;
    card?: string;
    q?: string;
  }>();
  const bouquet = title && flowerIds ? { title, flowerIds: flowerIds.split(','), date, cardId: card } : undefined;
  return (
    <Screen>
      <ChatView recordId={recordId} flowerId={flowerId} bouquet={bouquet} question={q} showBack />
    </Screen>
  );
}
