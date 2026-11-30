// 시연용 꽃다발 (피그마 C-02 나의 꽃 아카이브의 4개) — 아카이브에 항상 실제 기록 뒤에 붙어서 보인다.
// 서버에 저장된 기록이 아니다. 누르면 플라워 카드(/cards/example-…)가 열린다.
// 꽃 정보(꽃말·특징·관리법)는 서버 꽃 도감에서 그대로 가져온다.

/** 사진: 서버 사진 주소(문자열) 또는 앱에 넣은 사진(require 결과 숫자). expo-image가 둘 다 그대로 받는다 */
export type PhotoSrc = string | number;

export type ExampleBouquet = {
  id: string; // 카드 주소에 쓰는 값: /cards/{id}
  title: string;
  giver: string;
  date: string; // YYYY-MM-DD
  reason: string;
  flowerIds: string[];
  /** 그림: 꽃다발 그림이면 'bouquet', 아니면 꽃 한 송이 */
  art: 'bouquet' | string;
  /** 꽃집에서 받은 카드 메시지 */
  message?: string;
  /** 내 기록 메모 */
  memo?: string;
  /** 내가 올린 사진 (assets/images/examples, 출처는 같은 폴더 CREDITS.md). 없으면 사진 칸 없음 */
  photos?: PhotoSrc[];
};

export const EXAMPLES: ExampleBouquet[] = [
  {
    id: 'example-graduation',
    title: '졸업 축하 꽃다발',
    giver: '민지',
    date: '2026-02-14',
    reason: '졸업',
    flowerIds: ['rose', 'daisy', 'tulip'],
    art: 'bouquet',
    message: '졸업 축하해! 앞으로도 늘 응원할게.',
    memo: '졸업식 끝나고 민지가 준 꽃다발. 사진 많이 찍은 날.',
    photos: [
      require('../../assets/images/examples/graduation-1.jpg'),
      require('../../assets/images/examples/graduation-2.jpg'),
      require('../../assets/images/examples/graduation-3.jpg'),
    ],
  },
  {
    id: 'example-birthday',
    title: '생일 꽃다발',
    giver: '엄마',
    date: '2025-11-03',
    reason: '생일',
    flowerIds: ['sunflower'],
    art: 'sunflower',
    message: '우리 딸 생일 축하해.',
    memo: '아침에 식탁 위에 놓여 있던 해바라기. 엄마가 직접 골랐다고 했다.',
    photos: [
      require('../../assets/images/examples/birthday-1.jpg'),
      require('../../assets/images/examples/birthday-2.jpg'),
    ],
  },
  {
    id: 'example-thanks',
    title: '감사 꽃다발',
    giver: '팀 동료들',
    date: '2025-09-18',
    reason: '감사',
    flowerIds: ['daisy'],
    art: 'daisy',
    memo: '프로젝트 마지막 날 팀에서 같이 준 꽃.',
    photos: [require('../../assets/images/examples/thanks-1.jpg')],
  },
  {
    id: 'example-anniversary',
    title: '기념일 꽃다발',
    giver: '준호',
    date: '2025-05-21',
    reason: '기념일',
    flowerIds: ['tulip'],
    art: 'tulip',
    memo: '처음 만난 지 1년 되는 날.',
  },
];

export const isExampleId = (id: string) => id.startsWith('example-');
export const findExample = (id: string) => EXAMPLES.find((e) => e.id === id);
