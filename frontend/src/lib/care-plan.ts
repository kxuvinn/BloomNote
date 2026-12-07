// 꽃다발 맞춤 관리 일정 (1~5일차). AI 없이 꽃 조합에 따라 문구만 바꾼다.
// 꽃별 근거는 서버 꽃 도감 care_info, 일차 흐름은 RAG 문서 care/care-by-days.md 와 같다.

export type CareDay = { day: string; title: string; tips: string[] };

type FlowerLike = { flower_id: string; name: string };

// care_info 기준으로 꽃을 묶음
const SHALLOW = ['gerbera', 'daisy', 'tulip']; // 물은 얕게
const THIRSTY = ['sunflower', 'hydrangea']; // 물을 많이 먹음
const DAILY = ['rose', 'sunflower', 'freesia', 'hydrangea']; // 물 매일 갈기
const COOL = ['tulip', 'carnation', 'freesia', 'dandelion', 'babys-breath']; // 서늘한 곳

/** "거베라·데이지" 처럼 이 꽃다발에 든 꽃 이름 (없으면 '') */
const namesIn = (flowers: FlowerLike[], ids: string[]) =>
  flowers.filter((f) => ids.includes(f.flower_id)).map((f) => f.name).join('·');

/** 받침 있으면 a(은/이), 없으면 b(는/가) */
const josa = (word: string, a: string, b: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code <= 11171 && code % 28 ? a : b);
};
const eun = (w: string) => josa(w, '은', '는');

export function carePlan(flowers: FlowerLike[]): CareDay[] {
  const has = (id: string) => flowers.some((f) => f.flower_id === id);
  const shallow = namesIn(flowers, SHALLOW);
  const thirsty = namesIn(flowers, THIRSTY);
  const daily = namesIn(flowers, DAILY);
  const cool = namesIn(flowers, COOL);

  const day1 = ['포장을 풀고 줄기 끝을 사선으로 1~2cm 잘라 바로 물에 꽂아요', '물에 잠기는 잎은 떼어 주세요'];
  if (shallow) day1.push(`${eun(shallow)} 줄기가 무르기 쉬워요. 물은 5cm 정도로 얕게 담아요`);
  if (thirsty) day1.push(`${eun(thirsty)} 물을 많이 먹어요. 화병 물을 넉넉히 채워 주세요`);
  if (has('lily')) day1.push('백합 수술은 떼어 주세요. 꽃가루가 옷에 묻지 않아요');

  const day2 = [daily ? `${josa(daily, '이', '가')} 있어 물은 매일 갈아 주는 게 좋아요` : '줄어든 물높이를 확인하고 채워 주세요'];
  if (thirsty) day2.push(`${eun(thirsty)} 물이 금방 줄어요. 아침저녁으로 확인해요`);

  const day3 = ['물을 전부 갈고 줄기 끝을 다시 조금 잘라 주세요', '물이 탁하거나 냄새가 나면 바로 갈아요'];

  const day4 = [cool ? `${eun(cool)} 서늘한 곳에서 오래가요. 직사광선과 난방기 근처는 피해 주세요` : '직사광선과 난방기 근처는 피해 주세요'];
  day4.push('익은 과일 옆에 두면 꽃이 빨리 시들어요');

  const day5 = ['시든 꽃은 골라내야 남은 꽃이 오래가요', '고개를 숙인 꽃은 줄기를 다시 자르고 물을 채워 주세요'];
  if (has('babys-breath')) day5.push('안개꽃은 거꾸로 매달아 말리면 오래 간직할 수 있어요');

  return [
    { day: '1일차', title: '받은 날', tips: day1 },
    { day: '2일차', title: '물 확인', tips: day2 },
    { day: '3일차', title: '물 갈기', tips: day3 },
    { day: '4일차', title: '자리 점검', tips: day4 },
    { day: '5일차~', title: '시든 꽃 정리', tips: day5 },
  ];
}
