import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';

/** 피그마 E-06 사장님 모드 추가 완료 */
export default function ShopDone() {
  const { name } = useLocalSearchParams<{ name?: string }>();

  return (
    <Screen>
      <View className="flex-1 px-6 pb-7 pt-12">
      <Ionicons name="checkmark" size={32} color="#2F7752" />
      <Text className="mt-4 text-display font-bold text-ink">사장님 모드가{'\n'}추가됐어요</Text>
      <Text className="mt-2 text-body text-muted">{name ? `${name} · ` : ''}매장 등록 완료</Text>

      <View className="mt-8">
        <ModeRow
          icon="person-outline"
          title="일반 모드"
          badge="그대로 사용"
          description="QR 스캔 · 꽃 기록 · AI 관리 · 꽃 도감"
          border
        />
        <ModeRow icon="storefront-outline" title="사장님 모드" badge="새로 추가" isNew description="꽃다발 등록 · QR 발급 · 매장 관리" />
      </View>
      <Text className="mt-4 text-caption text-muted">사장님 메뉴는 홈과 마이페이지에서 바로 쓸 수 있어요.</Text>

      <View className="flex-1" />
      <Button title="홈으로" onPress={() => router.replace('/home')} />
      </View>
    </Screen>
  );
}

function ModeRow({
  icon,
  title,
  badge,
  description,
  isNew,
  border,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  badge: string;
  description: string;
  isNew?: boolean;
  border?: boolean;
}) {
  return (
    <View className={`flex-row items-start gap-3.5 py-[18px] ${border ? 'border-b border-line' : ''}`}>
      <Ionicons name={icon} size={22} color="#1A1A1A" />
      <View className="flex-1 gap-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-subtitle font-bold text-ink">{title}</Text>
          <View className={`rounded-md px-1.5 py-0.5 ${isNew ? 'bg-primary-soft' : 'bg-surface-alt'}`}>
            <Text className={`text-caption ${isNew ? 'text-primary' : 'text-muted'}`}>{badge}</Text>
          </View>
        </View>
        <Text className="text-body text-muted">{description}</Text>
      </View>
    </View>
  );
}
