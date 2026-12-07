// 사진 임시 보관함 검사: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keepPhoto, takePhoto } from './photo-handoff.ts';

const EXPO_GO_URI =
  'file:///data/user/0/host.exp.exponent/cache/ExperienceData/%2540anonymous%252Fbloomnote-abc/Camera/1.jpg';

test('% 문자가 든 Expo Go 사진 경로를 바뀌지 않게 그대로 돌려준다', () => {
  const id = keepPhoto(EXPO_GO_URI);
  assert.match(id, /^[a-z0-9]+$/); // 파라미터로 넘기는 값에는 % 같은 문자가 없다
  assert.equal(takePhoto(id), EXPO_GO_URI);
  assert.equal(takePhoto(id), EXPO_GO_URI); // 뒤로 갔다 다시 와도 그대로
});

test('없는 번호나 잘못된 값이면 undefined (앱을 새로 불러온 경우)', () => {
  assert.equal(takePhoto('p-none'), undefined);
  assert.equal(takePhoto(undefined), undefined);
  assert.equal(takePhoto(['a', 'b']), undefined);
});

test('사진은 최근 10장까지만 보관한다', () => {
  const ids = Array.from({ length: 12 }, (_, i) => keepPhoto(`file:///p${i}.jpg`));
  assert.equal(takePhoto(ids[0]), undefined);
  assert.equal(takePhoto(ids[11]), 'file:///p11.jpg');
});
