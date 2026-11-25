// 화면에 보여줄 글자 모양을 맞추는 작은 도우미들

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];

/** "2026-02-14" → Date (시간대 영향 없이 그 날짜 그대로) */
function parseDate(ymd: string) {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "2026-02-14" → "2026.02.14" (weekday면 "2026.02.14 (토)") */
export function formatDate(ymd: string | null | undefined, weekday = false) {
  if (!ymd) return '';
  const text = ymd.slice(0, 10).replaceAll('-', '.');
  return weekday ? `${text} (${WEEKDAY[parseDate(ymd).getDay()]})` : text;
}

/** "2026-02-14..." → "2026년 2월 14일" */
export function formatDateLong(iso: string | null | undefined) {
  if (!iso) return '';
  const d = parseDate(iso);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 오늘 날짜 "YYYY-MM-DD" */
export function today() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 받은 날부터 오늘까지 며칠째인지 (받은 날 = 1일째) */
export function dayCount(ymd: string | null | undefined) {
  if (!ymd) return null;
  const ms = new Date(today()).getTime() - new Date(ymd.slice(0, 10)).getTime();
  return Math.max(1, Math.floor(ms / 86_400_000) + 1);
}

/** 꽃말 "사랑, 애정" → "사랑 · 애정" */
export function dots(text: string) {
  return text.split(/\s*,\s*/).filter(Boolean).join(' · ');
}

/** 꽃말 "사랑, 애정" → ["사랑", "애정"] */
export function splitMeaning(text: string) {
  return text.split(/\s*,\s*/).filter(Boolean);
}

/**
 * QR 안의 주소에서 카드 토큰을 꺼낸다.
 * 서버가 주는 주소는 ".../cards/{access_token}" 모양. 토큰만 들어 있어도 그대로 쓴다.
 */
export function tokenFromQr(data: string) {
  const text = data.trim();
  const match = text.match(/\/cards\/([^/?#\s]+)/);
  if (match) return match[1];
  return /^[\w-]{10,}$/.test(text) ? text : null;
}
