import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { parseSources, summarizeSources, type ChatSource } from '@/lib/chat-sources';

export type { ChatSource };

/** 답변 아래 출처: 접힌 상태는 기관명 한 줄, 누르면 목록 (각 줄을 누르면 링크 열기) */
export function ChatSources({ sources }: { sources: ChatSource[] }) {
  const [open, setOpen] = useState(false);
  const items = parseSources(sources);
  if (!items.length) return null;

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
          출처 · {summarizeSources(items)}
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
