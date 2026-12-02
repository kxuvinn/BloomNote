import { ChatView } from '@/components/chat-view';
import { Screen } from '@/components/ui/screen';

/**
 * 아래 탭 "AI 물어보기": 채팅 화면 그대로 (다른 화면으로 넘어가지 않음)
 * 대화가 비어 있으면 가운데에 그림 · 안내, 입력칸은 아래(탭 바로 위). 보내면 그 자리에서 대화 시작.
 * 제목 "AI 물어보기"를 누르면 첫 화면으로, 오른쪽 위 ＋ 새 대화 · 말풍선 → 지난 질문 내역. 꽃다발 기준 질문은 플라워 카드의 "AI에게 물어보기"로.
 */
export default function AiTab() {
  return (
    <Screen bottomInset={false}>
      <ChatView tab />
    </Screen>
  );
}
