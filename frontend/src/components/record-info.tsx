import { Fragment } from 'react';
import { View } from 'react-native';

import { formatDate } from '@/lib/format';

import { Divider } from './flower-tile';
import { Icon, type IconName } from './ui/icon';
import { Text } from './ui/text';

type Props = {
  giver: string | null;
  /** YYYY-MM-DD */
  date: string | null;
  reason: string | null;
  flowerNames: string;
  memo: string | null;
};

/**
 * 피그마 C-03 꽃다발 상세의 정보 카드 + 메모
 * (꽃다발 상세, 플라워 카드의 "내 기록" 탭이 같이 씀)
 */
export function RecordInfo({ giver, date, reason, flowerNames, memo }: Props) {
  const rows: [IconName, string, string | null][] = [
    ['user', '선물한 사람', giver],
    ['calendar', '받은 날짜', formatDate(date, true)],
    ['gift', '받은 이유', reason],
    ['sparkle', '꽃 구성', flowerNames],
  ];

  return (
    <>
      <View className="gap-3.5 rounded-card bg-surface-alt px-5 py-[18px]">
        {rows.map(([icon, label, value], i) => (
          <Fragment key={label}>
            {i > 0 && <Divider />}
            <View className="flex-row items-center gap-2.5">
              <Icon name={icon} size={18} color="#8E8E8E" />
              <Text className="flex-1 text-body text-muted">{label}</Text>
              <Text className="shrink text-right text-body font-medium text-ink">{value || '-'}</Text>
            </View>
          </Fragment>
        ))}
      </View>

      {memo ? (
        <View className="gap-2 rounded-card bg-surface-alt px-5 py-4">
          <Text className="text-label font-medium text-muted">메모</Text>
          <Text className="text-body leading-6 text-ink">{memo}</Text>
        </View>
      ) : null}
    </>
  );
}
