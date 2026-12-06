import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';

/**
 * RAG 출처. 지금은 문자열 "[1] 기관 · 제목 | https://...",
 * 나중에 { title, url, publisher? } 객체로 바뀌어도 그대로 동작한다.
 */
export type ChatSource = string | { title: string; url?: string; publisher?: string };

type Parsed = { no?: number; publisher: string; title: string; url?: string };

function parse(source: ChatSource, index: number): Parsed {
  if (typeof source !== 'string') {
    const [publisher, ...rest] = source.publisher ? [source.publisher, source.title] : source.title.split(' · ');
    return { no: index + 1, publisher, title: rest.join(' · ') || publisher, url: source.url };
  }
  // "[1] 기관 · 제목 | https://..."
  const m = source.match(/^\s*\[(\d+)\]\s*(.*?)(?:\s*\|\s*(https?:\/\/\S+))?\s*$/);
  const body = m ? m[2] : source;
  const [publisher, ...rest] = body.split(' · ');
  return {
    no: m ? Number(m[1]) : index + 1,
    publisher: publisher.trim(),
    title: rest.join(' · ').trim() || publisher.trim(),
    url: m?.[3],
  };
}

/** 답변 아래 출처: 접힌 상태는 기관명 한 줄, 누르면 목록 (각 줄을 누르면 링크 열기) */
export function ChatSources({ sources }: { sources: ChatSource[] }) {
  const [open, setOpen] = useState(false);
  const items = sources.map(parse);
  if (!items.length) return null;

  const publishers = [...new Set(items.map((s) => s.publisher))];
  const summary =
    publishers.length > 2 ? `${publishers.slice(0, 2).join(', ')} 외 ${publishers.length - 2}곳` : publishers.join(', ');

  return (
    <View className="gap-1.5 border-t border-line pt-2.5">
      <Pressable
        hitSlop={6}
        onPress={() => setOpen((v) => !v)}
        className="flex-row items-center gap-1 active:opacity-60"
        accessibilityRole="button"
        accessibilityLabel={`출처 ${items.length}개 ${open ? '접기' : '펼치기'}`}>
        <Icon name="book" size={14} color="#8E8E8E" />
        <Text className="shrink text-caption text-muted" numberOfLines={1}>
          출처 · {summary}
        </Text>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron-right" size={14} color="#8E8E8E" />
        </View>
      </Pressable>

      {open
        ? items.map((s, i) => (
            <Pressable
              key={`${s.no}-${i}`}
              disabled={!s.url}
              onPress={() => s.url && Linking.openURL(s.url).catch(() => {})}
              className="flex-row gap-1.5 active:opacity-60">
              <Text className="text-caption text-muted">{s.no}</Text>
              <Text className="flex-1 text-caption text-muted" numberOfLines={1}>
                <Text className="text-caption font-medium text-ink">{s.publisher}</Text>
                {s.title !== s.publisher ? `  ${s.title}` : ''}
              </Text>
            </Pressable>
          ))
        : null}
    </View>
  );
}
