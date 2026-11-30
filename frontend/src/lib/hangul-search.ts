// 한글 초성 검색: "ㅁ", "ㅁㄷㄹ", "민ㄷ", "미"(입력 중인 "민") 모두 "민들레"에 맞게 한다

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const SYLLABLE_START = 0xac00; // '가'
const SYLLABLE_END = 0xd7a3; // '힣'

function syllable(ch: string) {
  const code = ch.charCodeAt(0) - SYLLABLE_START;
  if (code < 0 || code > SYLLABLE_END - SYLLABLE_START) return null;
  return { cho: Math.floor(code / 588), jung: Math.floor((code % 588) / 28), jong: code % 28 };
}

/** 검색어 한 글자(q)가 이름 한 글자(t)에 맞는지. last: 검색어의 마지막 글자(아직 입력 중일 수 있음) */
function charMatches(q: string, t: string, last: boolean) {
  if (q === t) return true;
  const choIndex = CHO.indexOf(q);
  const ts = syllable(t);
  if (choIndex >= 0) return ts?.cho === choIndex; // 초성만 입력
  const qs = syllable(q);
  // 입력 중인 마지막 글자: "미"를 치는 중이면 "민"도 맞게 (받침만 아직 안 친 상태)
  return !!(last && qs && ts && qs.jong === 0 && qs.cho === ts.cho && qs.jung === ts.jung);
}

/** text 안 어딘가에 query가 (초성 포함) 연속으로 들어 있으면 true */
export function hangulIncludes(text: string, query: string) {
  const q = query.replace(/\s+/g, '');
  const t = text.replace(/\s+/g, '');
  if (!q) return true;
  for (let start = 0; start + q.length <= t.length; start++) {
    let ok = true;
    for (let i = 0; i < q.length && ok; i++) ok = charMatches(q[i], t[start + i], i === q.length - 1);
    if (ok) return true;
  }
  return false;
}
