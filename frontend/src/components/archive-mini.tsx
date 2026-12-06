import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { BouquetArt, FlowerArt, iconBg } from '@/components/flower-art';
import { Text } from '@/components/ui/text';
import type { ArchiveItem } from '@/lib/archive-items';
import { formatDate } from '@/lib/format';

/** 아카이브 한 칸 (피그마 ArchiveMini를 크게): 사진(없으면 그림) + 제목 + From + 날짜. 홈 · AI 탭이 같이 씀 */
export function ArchiveMini({ item }: { item: ArchiveItem }) {
  const bouquet = item.art === 'bouquet';
  return (
    <Pressable className="w-[160px] overflow-hidden rounded-2xl bg-surface-alt active:opacity-70" onPress={item.open}>
      <View className={`h-[128px] items-center justify-center overflow-hidden ${iconBg(bouquet ? undefined : item.art)}`}>
        {item.photo ? (
          <Image source={item.photo} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : bouquet ? (
          <BouquetArt width={96} />
        ) : (
          <FlowerArt flowerId={item.art} size={96} icon fill />
        )}
      </View>
      <View className="gap-0.5 px-3.5 pb-3.5 pt-3">
        <Text className="text-body font-bold text-ink" numberOfLines={1}>
          {item.title}
        </Text>
        {item.giver ? <Text className="text-caption text-muted">From. {item.giver}</Text> : null}
        <Text className="text-caption text-muted">{formatDate(item.date)}</Text>
      </View>
    </Pressable>
  );
}
