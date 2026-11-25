import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from './ui/button';

/** 불러오는 중 */
export function Loading({ className = 'py-10' }: { className?: string }) {
  return <ActivityIndicator color="#D9475C" className={className} />;
}

/** 실패했을 때: 서버가 준 한글 메시지 + 다시 시도 */
export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View className="items-center gap-3 rounded-card border border-line px-4 py-6">
      <Text className="text-center text-label text-muted">{message}</Text>
      {onRetry ? <Button title="다시 시도" size="sm" variant="outline" onPress={onRetry} /> : null}
    </View>
  );
}

/** 목록이 비었을 때 */
export function EmptyBox({ title, description }: { title: string; description?: string }) {
  return (
    <View className="items-center gap-1 rounded-card border border-line px-4 py-8">
      <Text className="text-body text-ink">{title}</Text>
      {description ? <Text className="text-center text-label text-muted">{description}</Text> : null}
    </View>
  );
}
