import { ActivityIndicator, View } from 'react-native';

import { Text } from '@/components/ui/text';

import { BouquetArt } from './flower-art';
import { Button } from './ui/button';

/** 불러오는 중 */
export function Loading({ className = 'py-10' }: { className?: string }) {
  return <ActivityIndicator color="#D9475C" className={className} />;
}

/** 실패했을 때: 서버가 준 한글 메시지 + 다시 시도 */
export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View className="items-center gap-3 rounded-card bg-surface-alt px-4 py-6">
      <Text className="text-center text-label text-muted">{message}</Text>
      {onRetry ? <Button title="다시 시도" size="sm" variant="outline" onPress={onRetry} /> : null}
    </View>
  );
}

type EmptyProps = {
  title: string;
  description?: string;
  /** 아래 버튼 (예: QR 스캔하기) */
  action?: { title: string; onPress: () => void };
};

/** 목록이 비었을 때: 꽃다발 그림 + 문구 (+ 버튼) */
export function EmptyBox({ title, description, action }: EmptyProps) {
  return (
    <View className="items-center gap-1.5 rounded-card bg-primary-soft px-6 pb-6 pt-5">
      <BouquetArt width={72} />
      <Text className="mt-2 text-subtitle font-bold text-ink">{title}</Text>
      {description ? <Text className="text-center text-label text-muted">{description}</Text> : null}
      {action ? <Button title={action.title} size="sm" className="mt-3" onPress={action.onPress} /> : null}
    </View>
  );
}
