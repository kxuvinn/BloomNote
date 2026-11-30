import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { ApiError, chat, getFlower, getFlowers, getRecord } from '@/api';
import { BouquetArt, FlowerArt } from '@/components/flower-art';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { NavBar } from '@/components/ui/nav-bar';
import { FONT, Text } from '@/components/ui/text';
import { addAiTurn, newAiSessionId, type AiTurn } from '@/lib/ai-history';
import { dayCount } from '@/lib/format';

type Message =
  | { id: number; from: 'user'; text: string }
  | { id: number; from: 'bot'; text: string; heading?: string; sources?: string[]; failed?: boolean };

// 피그마 D-01 추천 질문
const SUGGESTIONS = ['드라이플라워로 만들 수 있어?', '시든 꽃잎은 어떻게 해?'];

/** 질문의 기준 (꽃다발 기록 또는 꽃 한 종류) */
type Context = {
  recordId?: string;
  flowerIds: string[];
  /** 답변 위 굵은 글자 "장미 · 데이지 · 튤립 기준" */
  flowerNames: string;
  title: string;
  /** 꽃다발이면 "장미 · 데이지 · 받은 지 3일째", 꽃 하나면 없음 */
  subtitle?: string;
  art: 'bouquet' | string;
  /** 위 기준 줄을 누르면: 꽃다발은 플라워 카드, 꽃은 꽃 상세 */
  open?: () => void;
};

type Props = {
  /** 이 꽃다발 기록 기준으로 답변 */
  recordId?: string;
  /** 이 꽃 기준으로 답변 */
  flowerId?: string;
  /** 꽃다발(여러 꽃) 기준으로 답변 — 서버 기록이 없는 시연용 카드에서 씀. cardId: 시연용 카드 주소 */
  bouquet?: { title: string; flowerIds: string[]; date?: string; cardId?: string };
  /** 왼쪽 < 버튼 (탭 화면에서는 없음) */
  showBack?: boolean;
  /** 화면이 열리면 바로 보낼 질문 (AI 탭의 질문 예시를 눌렀을 때) */
  question?: string;
  /** 질문 내역에서 다시 연 대화: 그 대화 id와 지난 질문 · 답변 (이어서 물어보면 같은 대화에 쌓인다) */
  session?: { id: string; turns: AiTurn[] };
};

/** 피그마 D-01 AI 채팅 (POST /chat) — "AI에게 물어보기" 화면 */
export function ChatView({ recordId, flowerId, bouquet, showBack, question, session }: Props) {
  const [context, setContext] = useState<Context | null>(null);
  // 지난 대화를 다시 열었으면 그 질문 · 답변부터 보여준다
  const [messages, setMessages] = useState<Message[]>(() =>
    (session?.turns ?? []).flatMap((t, i): Message[] => [
      { id: -2 * i - 2, from: 'user', text: t.question },
      { id: -2 * i - 1, from: 'bot', text: t.answer },
    ]),
  );
  // 이 화면에서 하는 질문들은 대화 하나로 저장 (질문 내역)
  const sessionId = useRef(session?.id ?? newAiSessionId());
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const nextId = useRef(1);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (recordId) {
          const r = await getRecord(recordId);
          const days = dayCount(r.received_date);
          const names = r.flowers.map((f) => f.name).join(' · ');
          if (alive)
            setContext({
              recordId,
              flowerIds: r.flowers.map((f) => f.flower_id),
              flowerNames: names,
              title: `${r.title} 기준으로 답변해요`,
              subtitle: [names, days && days <= 30 ? `받은 지 ${days}일째` : null].filter(Boolean).join(' · '),
              art: 'bouquet',
              // 아카이브에서 여는 내 꽃다발 화면 = 플라워 카드
              open: () => router.push({ pathname: '/records/[id]', params: { id: recordId } }),
            });
        } else if (bouquet) {
          const all = (await getFlowers()).items;
          const names = bouquet.flowerIds
            .map((id) => all.find((f) => f.flower_id === id)?.name)
            .filter(Boolean)
            .join(' · ');
          const days = dayCount(bouquet.date);
          if (alive)
            setContext({
              flowerIds: bouquet.flowerIds,
              flowerNames: names,
              title: `${bouquet.title} 기준으로 답변해요`,
              subtitle: [names, days && days <= 30 ? `받은 지 ${days}일째` : null].filter(Boolean).join(' · '),
              art: 'bouquet',
              open: bouquet.cardId
                ? () => router.push({ pathname: '/cards/[token]', params: { token: bouquet.cardId! } })
                : undefined,
            });
        } else if (flowerId) {
          const f = await getFlower(flowerId);
          if (alive)
            setContext({
              flowerIds: [f.flower_id],
              flowerNames: f.name,
              title: `${f.name} 기준으로 답변해요`,
              art: f.flower_id,
              open: () => router.push({ pathname: '/flowers/[id]', params: { id: f.flower_id } }),
            });
        }
      } catch {
        // 기준을 못 불러와도 일반 질문은 가능
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId, flowerId, bouquet?.title]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || sending) return;
    setInput('');
    setSending(true);
    setMessages((prev) => [...prev, { id: nextId.current++, from: 'user', text: message }]);
    try {
      const res = await chat({ message, record_id: context?.recordId, flower_ids: context?.flowerIds ?? [] });
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          from: 'bot',
          text: res.answer,
          heading: context?.flowerNames ? `${context.flowerNames} 기준` : undefined,
          sources: res.sources.filter((s) => s && s !== 'mock'),
        },
      ]);
      // 마이페이지 "AI 질문 내역"에 남긴다 (답변을 받은 질문만)
      addAiTurn(
        sessionId.current,
        {
          about: context?.flowerNames ? `${context.flowerNames} 기준` : undefined,
          // 다시 열 때 같은 기준으로 (/ai-chat 주소 값)
          params: {
            recordId,
            flowerId,
            title: bouquet?.title,
            flowerIds: bouquet?.flowerIds.join(','),
            date: bouquet?.date,
            card: bouquet?.cardId,
          },
        },
        { question: message, answer: res.answer },
      ).catch(() => {});
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          from: 'bot',
          failed: true,
          text: e instanceof ApiError ? e.message : '답변을 불러오지 못했어요. 다시 물어봐 주세요.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const asked = useRef(false);
  const needsContext = !!(recordId || flowerId || bouquet);
  useEffect(() => {
    if (!question || asked.current || (needsContext && !context)) return;
    asked.current = true;
    send(question);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question, context]);

  // 피그마 D-01 첫 인사 (탭 / 꽃다발 기준)
  const greeting =
    recordId || flowerId || bouquet ? '등록된 꽃다발 기준으로 답해요. 궁금한 걸 물어보세요.' : '궁금한 걸 물어보세요.';

  return (
    <>
      <NavBar title="AI에게 물어보기" hideBack={!showBack} />
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {context ? (
          <Pressable
            disabled={!context.open}
            onPress={context.open}
            className="mx-6 mb-2 mt-2 flex-row items-center gap-2 rounded-card bg-surface-alt px-3 py-2.5 active:opacity-70">
            {context.art === 'bouquet' ? <BouquetArt width={28} /> : <FlowerArt flowerId={context.art} size={30} />}
            <View className="flex-1">
              <Text className="text-label font-medium text-ink" numberOfLines={1}>
                {context.title}
              </Text>
              {context.subtitle ? (
                <Text className="text-caption text-muted" numberOfLines={1}>
                  {context.subtitle}
                </Text>
              ) : null}
            </View>
            {context.open ? <Icon name="chevron-right" size={18} color="#8E8E8E" /> : null}
          </Pressable>
        ) : null}

        <ScrollView
          ref={scroll}
          className="flex-1"
          contentContainerClassName="gap-3.5 px-6 py-2"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
          <BotBubble text={greeting} />
          {messages.map((m) =>
            m.from === 'user' ? (
              <View key={m.id} className="items-end pl-[60px]">
                <View className="rounded-[18px] rounded-tr bg-primary px-3.5 py-3">
                  <Text className="text-body text-on-primary">{m.text}</Text>
                </View>
              </View>
            ) : (
              <BotBubble key={m.id} {...m} />
            ),
          )}
          {sending ? <ActivityIndicator color="#D9475C" size="small" className="self-start pl-6" /> : null}
        </ScrollView>

        {/* 추천 질문 */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="max-h-[50px] grow-0"
          contentContainerClassName="gap-2 px-6 py-2">
          {SUGGESTIONS.map((s) => (
            <Chip key={s} label={s} onPress={() => send(s)} />
          ))}
        </ScrollView>

        {/* 입력줄 */}
        <View className="flex-row items-center gap-2.5 border-t border-line bg-surface px-4 py-3">
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="꽃 관리에 대해 물어보세요"
            placeholderTextColor="#8E8E8E"
            className="h-[46px] flex-1 rounded-card bg-bg px-4 text-body text-ink"
            style={{ fontFamily: FONT.regular }}
            returnKeyType="send"
            onSubmitEditing={() => send(input)}
            maxLength={1000}
          />
          <Pressable
            onPress={() => send(input)}
            disabled={!input.trim() || sending}
            className={`size-11 items-center justify-center rounded-full bg-primary ${
              !input.trim() || sending ? 'opacity-40' : 'active:opacity-80'
            }`}>
            <Icon name="send" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </>
  );
}

function BotBubble({
  text,
  heading,
  sources,
  failed,
}: {
  text: string;
  heading?: string;
  sources?: string[];
  failed?: boolean;
}) {
  return (
    <View className="flex-row items-start gap-2 pr-7">
      <Icon name="sparkle" size={16} />
      <View className="flex-1 gap-2.5 rounded-[18px] rounded-tl bg-surface-alt px-3.5 py-3">
        {heading ? <Text className="text-body font-medium text-ink">{heading}</Text> : null}
        <Text className={`text-body ${failed ? 'text-muted' : 'text-ink'}`}>{text}</Text>
        {sources?.length ? (
          <View className="flex-row flex-wrap gap-1.5">
            {sources.map((s) => (
              <View key={s} className="flex-row items-center gap-1 rounded-[10px] bg-surface-alt py-1 pl-2 pr-2.5">
                <Icon name="book" size={14} color="#8E8E8E" />
                <Text className="text-caption text-muted">{s}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}
