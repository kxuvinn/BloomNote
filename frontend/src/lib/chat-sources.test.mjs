// AI 답변 출처 파싱 검사: npm test (Node 22.6+ 내장 테스트, 추가 설치 없음)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSource, parseSources, summarizeSources } from './chat-sources.ts';

test('현재 문자열 형식: 번호 · 기관 · 제목 · 링크를 나눈다', () => {
  assert.deepEqual(parseSource('[2] RHS · Roses (Rosa) | https://www.rhs.org.uk/plants/roses', 0), {
    no: 2,
    publisher: 'RHS',
    title: 'Roses (Rosa)',
    url: 'https://www.rhs.org.uk/plants/roses',
  });
});

test('객체 형식: publisher가 있으면 그대로 쓴다', () => {
  assert.deepEqual(parseSource({ title: 'Roses', publisher: 'RHS', url: 'https://r.example' }, 0), {
    no: 1,
    publisher: 'RHS',
    title: 'Roses',
    url: 'https://r.example',
  });
});

test('리뷰 사례 1: title·publisher가 모두 없으면 링크 도메인으로 대신 보여 준다', () => {
  assert.deepEqual(parseSource({ url: 'https://www.rhs.org.uk/plants/roses' }, 0), {
    no: 1,
    publisher: 'rhs.org.uk',
    title: 'rhs.org.uk',
    url: 'https://www.rhs.org.uk/plants/roses',
  });
});

test('리뷰 사례 2: publisher 없이 title이 null이어도 멈추지 않는다', () => {
  assert.doesNotThrow(() => parseSource({ title: null, url: 'https://r.example/a' }, 0));
  assert.equal(parseSource({ title: null, url: 'https://r.example/a' }, 0)?.publisher, 'r.example');
});

test('보여 줄 게 없는 항목은 빼고, 번호는 본문과 맞게 유지한다', () => {
  const items = parseSources([
    { title: null },
    {},
    null,
    42,
    '',
    { title: 'RHS · Roses', url: 'https://r.example' },
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].no, 6);
  assert.equal(items[0].publisher, 'RHS');
});

test('http(s)가 아닌 주소는 열지 않는다', () => {
  assert.equal(parseSource({ title: 'X', url: 'javascript:alert(1)' }, 0)?.url, undefined);
});

test('sources가 배열이 아니면 빈 목록', () => {
  assert.deepEqual(parseSources(null), []);
  assert.deepEqual(parseSources(undefined), []);
  assert.deepEqual(parseSources('[1] RHS'), []);
});

test('접힌 한 줄 요약: 기관 2곳까지 쓰고 나머지는 "외 N곳"', () => {
  const items = parseSources(['[1] A · a', '[2] B · b', '[3] A · c', '[4] C · d', '[5] D · e']);
  assert.equal(summarizeSources(items), 'A, B 외 2곳');
});
