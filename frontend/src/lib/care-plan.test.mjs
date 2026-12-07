// 꽃다발 맞춤 관리 일정 검사: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { carePlan } from './care-plan.ts';

const f = (flower_id, name) => ({ flower_id, name });

test('거베라 · 국화 · 안개꽃: 꽃 조합에 맞는 문구와 조사', () => {
  const plan = carePlan([f('gerbera', '거베라'), f('chrysanthemum', '국화'), f('babys-breath', '안개꽃')]);
  assert.equal(plan.length, 5);
  const all = plan.flatMap((d) => d.tips).join('\n');
  assert.match(all, /거베라는 줄기가 무르기 쉬워요/);
  assert.match(all, /안개꽃은 서늘한 곳/);
  assert.match(all, /안개꽃은 거꾸로 매달아/);
  assert.doesNotMatch(all, /백합/);
});

test('받침에 맞춰 은/는, 이/가를 붙인다', () => {
  const all = carePlan([f('hydrangea', '수국'), f('rose', '장미')]).flatMap((d) => d.tips).join('\n');
  assert.match(all, /수국은 물을 많이 먹어요/);
  assert.match(all, /수국·장미가 있어 물은 매일/); // 꽃다발에 든 순서대로, 마지막 이름(장미) 받침 기준
});

test('꽃 정보가 없어도 기본 일정은 나온다', () => {
  const plan = carePlan([]);
  assert.equal(plan.length, 5);
  plan.forEach((d) => assert.ok(d.tips.length >= 1));
});
