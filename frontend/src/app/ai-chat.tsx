import { useLocalSearchParams } from 'expo-router';

import { ChatView } from '@/components/chat-view';
import { Loading } from '@/components/state-view';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { useApi } from '@/hooks/use-api';
import { getAiSession, type AiChatParams } from '@/lib/ai-history';

/**
 * 피그마 D-01 AI 채팅 — "AI에게 물어보기" 버튼, AI 탭에서 열림 (하단 메뉴 없음)
 *   /ai-chat               → 기준 없이 일반 질문
 *   /ai-chat?recordId=...  → 그 꽃다발 기준
 *   /ai-chat?flowerId=...  → 그 꽃 기준
 *   /ai-chat?title=...&flowerIds=rose,daisy&date=YYYY-MM-DD&card=example-… → 그 꽃다발 기준 (시연용 카드)
 *   ...&q=질문             → 열리자마자 그 질문을 보냄
 *   /ai-chat?session=...   → 질문 내역에서 연 지난 대화 (같은 기준으로, 이어서 물어볼 수 있음)
 */
export default function AiChat() {
  const { session, q, ...params } = useLocalSearchParams<AiChatParams & { session?: string; q?: string }>();
  const past = useApi(async () => (session ? getAiSession(session) : null), [session]);

  if (session && past.loading) {
    return (
      <Screen>
        <NavBar title="AI에게 물어보기" />
        <Loading />
      </Screen>
    );
  }

  // 지난 대화면 그 대화의 기준, 아니면 주소의 기준
  const p: AiChatParams = past.data?.params ?? params;
  const bouquet =
    p.title && p.flowerIds
      ? { title: p.title, flowerIds: p.flowerIds.split(','), date: p.date, cardId: p.card }
      : undefined;

  return (
    <Screen>
      <ChatView
        recordId={p.recordId}
        flowerId={p.flowerId}
        bouquet={bouquet}
        question={q}
        session={past.data ? { id: past.data.id, turns: past.data.turns } : undefined}
        showBack
      />
    </Screen>
  );
}
