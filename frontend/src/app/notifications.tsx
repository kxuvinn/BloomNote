import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { NavBar } from '@/components/ui/nav-bar';
import { Screen } from '@/components/ui/screen';

type Item = {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  time: string;
  unread?: boolean;
};

// ⚠️ 백엔드에 알림 API가 아직 없어서 피그마 B-02의 예시 문구를 그대로 보여준다.
//    알림 API가 생기면 src/api/index.ts에 함수를 추가하고 useApi로 바꾸기.
const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: '오늘',
    items: [
      { icon: 'scan-outline', title: '플라워 카드 열람', body: '졸업 축하 꽃다발 · 장미, 데이지, 튤립', time: '10분 전', unread: true },
      { icon: 'grid-outline', title: '아카이브 저장 완료', body: '졸업 축하 꽃다발이 나의 꽃 아카이브에 추가됐어요', time: '1시간 전', unread: true },
    ],
  },
  {
    title: '이번 주',
    items: [
      { icon: 'heart-outline', title: '1년 전 오늘', body: '엄마에게 받은 해바라기 (2025.02.20)', time: '2일 전' },
      { icon: 'sparkles-outline', title: 'AI 답변', body: '"드라이플라워로 만들 수 있어?"에 대한 답변을 확인해 보세요', time: '3일 전' },
      { icon: 'notifications-outline', title: '공지', body: '꽃 도감에 꽃 정보가 추가됐어요', time: '5일 전' },
    ],
  },
];

/** 피그마 B-02 알림 */
export default function Notifications() {
  return (
    <Screen>
      <NavBar title="알림" />
      <ScrollView contentContainerClassName="gap-3 px-6 pb-8 pt-1">
        {SECTIONS.map((section) => (
          <View key={section.title} className="gap-3 pt-1">
            <Text className="text-label font-medium text-muted">{section.title}</Text>
            {section.items.map((item) => (
              <View
                key={item.title}
                className={`flex-row items-start gap-3 rounded-card px-4 py-3.5 ${
                  item.unread ? 'border border-line bg-surface' : 'bg-bg'
                }`}>
                <Ionicons name={item.icon} size={20} color="#1A1A1A" />
                <View className="flex-1 gap-0.5">
                  <Text className="text-body font-medium text-ink">{item.title}</Text>
                  <Text className="text-caption text-muted">{item.body}</Text>
                  <Text className="text-caption text-muted">{item.time}</Text>
                </View>
                {item.unread ? <View className="size-2 rounded-full bg-primary" /> : null}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
