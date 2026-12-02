import { File, Paths } from 'expo-file-system';

import type { LocalPhoto } from '@/api';

// 서버(POST /bouquets)는 꽃다발 사진을 꼭 받아야 해서, 사장님이 사진 없이 QR을 만들 때는
// 1×1 투명 PNG를 대신 올린다. (사장님 사진은 플라워 카드에 보여주지 않아서 받는 사람에게는 안 보인다)
// TODO: 백엔드에서 사진을 선택으로 바꾸면 이 파일은 지워도 된다
const PNG_1X1 = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0,
  0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 96, 96, 96, 96, 0, 0, 0, 5, 0, 1, 165, 246, 69, 64, 0, 0, 0, 0, 73, 69, 78, 68,
  174, 66, 96, 130,
]);

/** 사진 대신 올릴 빈(투명 1×1) PNG 파일 */
export function blankPhoto(): LocalPhoto {
  const file = new File(Paths.cache, 'bloomnote-blank.png');
  if (!file.exists) {
    file.create();
    file.writeSync(PNG_1X1);
  }
  return { uri: file.uri, mimeType: 'image/png' };
}

