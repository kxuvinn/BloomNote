import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { ApiError, chat, getFlower, getRecord } from '@/api';
import { BouquetArt, FlowerArt } from '@/components/flower-art';
import { Chip } from '@/components/ui/chip';
import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';
import { addAiQuestion } from '@/lib/ai-count';
import { dayCount } from '@/lib/format';

type Message =
  | { id: number; from: 'user'; text: string }
  | { id: number; from: 'bot'; text: string; heading?: string; sources?: string[]; failed?: boolean };

const SUGGESTIONS = ['드라이플라워로 만들 수 있어?', '시든 꽃잎은 어떻게 해?'];

/** 질문의 기준 (꽃다발 기록 또는 꽃 한 종류) */
type Context = {
  recordId?: string;
  flowerIds: string[];
  /** 답변 위 굵은 글자 "장미 · 데이지 기준" */
  flowerNames: string;
  title: string;
  subtitle: string;
  art: 'bouquet' | string;
};

/**
 * 피그마 D-01 AI 꽃 관리 챗봇 (POST /chat)
 * - 탭에서 열면 일반 질문
 * - 기록 상세에서 열면 ?recordId= → 그 꽃다발 기준으로 답변
 * - 꽃 상세에서 열면 ?flowerId= → 그 꽃 기준으로 답변
 */
export default function Ai() {
  const { recordId, flowerId } = useLocalSearchParams<{ recordId?: string; flowerId?: string }>();
  const [context, setContext] = useState<Context | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const nextId = useRef(1);

  // 기준(꽃다발·꽃)이 바뀌면 대화를 새로 시작
  useEffect(() => {
    let alive = true;
    setMessages([]);
    setContext(null);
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
              subtitle: [names, days ? `받은 지 ${days}일째` : null].filter(Boolean).join(' · '),
              art: 'bouquet',
            });
        } else if (flowerId) {
          const f = await getFlower(flowerId);
          if (alive)
            setContext({ flowerIds: [f.flower_id], flowerNames: f.name, title: `${f.name} 기준으로 답변해요`, subtitle: f.features, art: f.flower_id });
        }
      } catch {
        // 기준을 못 불러와도 일반 질문은 가능
      }
    })();
    return () => {
      alive = false;
    };
  }, [recordId, flowerId]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || sending) return;
    setInput('');
    setSending(true);
    setMessages((prev) => [...prev, { id: nextId.current++, from: 'user', text: message }]);
    addAiQuestion();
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
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          from: 'bot',
          failed: true,
          text: e instanceof ApiError ? e.message : 'AI가 답하지 못했어요. 잠시 후 다시 시도해 주세요.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const greeting = context ? '등록된 꽃다발 기준으로 답해요. 궁금한 걸 물어보세요.' : '궁금한 걸 물어보세요.';

  return (
    <Screen bottomInset={false}>
      <NavBar
        title="AI 꽃 관리"
        hideBack={!recordId && !flowerId}
        right={
          <Pressable hitSlop={8} onPress={() => router.push('/flowers')}>
            <Ionicons name="book-outline" size={24} color="#1A1A1A" />
          </Pressable>
        }
      />
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {context ? (
          <Pressable
            disabled={!context.recordId}
            onPress={() => router.push({ pathname: '/records/[id]', params: { id: context.recordId! } })}
            className="mx-6 mb-2 mt-2 flex-row items-center gap-2 rounded-card border border-line bg-surface px-3 py-2.5 active:opacity-70">
            {context.art === 'bouquet' ? <BouquetArt width={28} /> : <FlowerArt flowerId={context.art} size={30} />}
            <View className="flex-1">
              <Text className="text-label font-medium text-ink" numberOfLines={1}>
                {context.title}
              </Text>
              <Text className="text-caption text-muted" numberOfLines={1}>
                {context.subtitle}
              </Text>
            </View>
            {context.recordId ? <Ionicons name="chevron-forward" size={18} color="#8E8E8E" /> : null}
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
          {sending ? (
            <View className="flex-row items-center gap-2 pl-6">
              <ActivityIndicator color="#D9475C" size="small" />
              <Text className="text-caption text-muted">답변을 만들고 있어요 (최대 20초)</Text>
            </View>
          ) : null}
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
            <Ionicons name="paper-plane-outline" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function BotBubble({ text, heading, sources, failed }: { text: string; heading?: string; sources?: string[]; failed?: boolean }) {
  return (
    <View className="flex-row items-start gap-2 pr-7">
      <Ionicons name="sparkles-outline" size={16} color="#1A1A1A" />
      <View className="flex-1 gap-2.5 rounded-[18px] rounded-tl border border-line bg-surface px-3.5 py-3">
        {heading ? <Text className="text-body font-medium text-ink">{heading}</Text> : null}
        <Text className={`text-body ${failed ? 'text-muted' : 'text-ink'}`}>{text}</Text>
        {sources?.length ? (
          <View className="flex-row flex-wrap gap-1.5">
            {sources.map((s) => (
              <View key={s} className="flex-row items-center gap-1 rounded-[10px] bg-surface-alt py-1 pl-2 pr-2.5">
                <Ionicons name="book-outline" size={14} color="#8E8E8E" />
                <Text className="text-caption text-muted">{s}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}
