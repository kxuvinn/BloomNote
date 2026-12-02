import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  LayoutAnimation,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
// RN 기본 KeyboardAvoidingView는 키보드가 다 올라온 뒤에 입력칸이 따라와서 어색함 → 매 프레임 같이 움직이는 버전
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import { ApiError, chat, getFlower, getFlowers, getRecord } from '@/api';
import { BouquetArt, FlowerArt } from '@/components/flower-art';
import { Icon } from '@/components/ui/icon';
import { NavBar, PageTitle } from '@/components/ui/nav-bar';
import { FONT, Text } from '@/components/ui/text';
import { addAiTurn, newAiSessionId, type AiTurn } from '@/lib/ai-history';
import { dayCount } from '@/lib/format';

type Message =
  | { id: number; from: 'user'; text: string }
  | { id: number; from: 'bot'; text: string; heading?: string; sources?: string[]; failed?: boolean };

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
  /**
   * 아래 탭 "AI 물어보기"로 쓸 때: 탭 제목 줄(제목 누르면 첫 화면, 오른쪽 ＋ 새 대화 · 말풍선 질문 내역),
   * 대화가 비어 있으면 가운데에 그림 · 안내, 입력칸은 아래(탭 바로 위). 보내면 그 자리에서 대화가 시작된다 (다른 화면으로 안 넘어감)
   */
  tab?: boolean;
};

/** 피그마 D-01 AI 채팅 (POST /chat) — "AI에게 물어보기" 화면 */
export function ChatView({ recordId, flowerId, bouquet, showBack, question, session, tab }: Props) {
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
    // 탭 첫 화면에서 처음 보낼 때: 가운데 안내가 사라지고 대화로 바뀌는 걸 부드럽게
    if (tab && !messages.length) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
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

  // 새 대화 (탭에서 ＋ 또는 제목): 화면을 처음 상태로, 다음 질문부터 새 대화로 저장
  const restart = () => {
    Keyboard.dismiss();
    if (!messages.length && !input) return; // 이미 첫 화면
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMessages([]);
    setInput('');
    sessionId.current = newAiSessionId();
  };

  const inputBar = (
    <InputBar value={input} onChange={setInput} onSend={() => send(input)} disabled={!input.trim() || sending} />
  );

  // 탭 첫 화면: 대화가 비어 있으면 가운데에 그림 · 안내 (입력칸은 대화 중과 같이 아래)
  const landing = tab && messages.length === 0 && !sending;

  return (
    <>
      {tab ? (
        <PageTitle
          title="AI 물어보기"
          onPressTitle={restart}
          right={
            <View className="flex-row items-center gap-4">
              {messages.length ? (
                <Pressable hitSlop={8} onPress={restart} className="active:opacity-60">
                  <Icon name="plus" />
                </Pressable>
              ) : null}
              <Pressable hitSlop={8} onPress={() => router.push('/ai-history')} className="active:opacity-60">
                <Icon name="chat" />
              </Pressable>
            </View>
          }
        />
      ) : (
        <NavBar title="AI에게 물어보기" hideBack={!showBack} />
      )}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {landing ? (
          // 빈 곳을 누르면 키보드를 내린다
          <Pressable onPress={Keyboard.dismiss} accessible={false} className="flex-1 items-center justify-center gap-6 px-6">
            <BouquetArt width={110} />
            <View className="items-center gap-1.5">
              <Text className="text-title font-bold text-ink">꽃이 궁금할 때 물어보세요</Text>
              <Text className="text-body text-muted">꽃말, 관리법, 선물 고르기까지 답해 드려요</Text>
            </View>
          </Pressable>
        ) : (
          <>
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
              // 대화 영역을 누르면(기본 동작 keyboardShouldPersistTaps="never") 또는 끌면 키보드를 내린다
              keyboardDismissMode="on-drag"
              onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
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
          </>
        )}
        {/* 입력줄: 첫 화면 · 대화 중 모두 아래 (탭 화면이면 하단 탭 바로 위) */}
        <View className="border-t border-line bg-surface px-4 py-3">{inputBar}</View>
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
      {/* 글자 길이만큼만 (긴 글은 화면 폭에서 줄바꿈) */}
      <View className="shrink gap-2.5 rounded-[18px] rounded-tl bg-surface-alt px-3.5 py-3">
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

/** 질문 입력칸 (꽃 도감 검색칸과 같은 회색 칸 + 빨간 보내기) — 탭 첫 화면 가운데 · 대화 중 아래에 같이 씀 */
function InputBar({
  value,
  onChange,
  onSend,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  disabled: boolean;
}) {
  return (
    <View className="h-[52px] flex-row items-center gap-2.5 rounded-card bg-surface-alt pl-4 pr-1.5">
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="궁금한 걸 물어보세요"
        placeholderTextColor="#8E8E8E"
        className="h-full flex-1 text-body text-ink"
        style={{ fontFamily: FONT.regular }}
        returnKeyType="send"
        onSubmitEditing={onSend}
        maxLength={1000}
      />
      <Pressable
        onPress={onSend}
        disabled={disabled}
        className={`size-10 items-center justify-center rounded-[10px] bg-primary ${disabled ? 'opacity-40' : 'active:opacity-80'}`}>
        <Icon name="send" size={18} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}
