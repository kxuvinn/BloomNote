import { ChatView } from '@/components/chat-view';
import { Screen } from '@/components/ui/screen';

/** 피그마 D-01 AI 관리 탭 — 기준 없이 일반 질문 */
export default function AiTab() {
  return (
    <Screen bottomInset={false}>
      <ChatView />
    </Screen>
  );
}
