/**
 * AI 답변 출처 정리 (화면 코드와 분리한 순수 함수 → src/lib/chat-sources.test.mjs로 검사)
 *
 * 서버 출처는 두 형식을 모두 받는다.
 * - 기존: "[1] 기관 · 제목 | https://..." 문자열
 * - 현재 RAG: { title, publisher, url } 객체
 * 필드가 빠지거나 null이어도 화면이 멈추지 않게, 보여 줄 게 없는 항목은 빼고
 * 제목이 없으면 기관명 → 링크 주소의 도메인 순서로 대신 보여 준다.
 */
import type { components } from '../api/schema';

type ApiSource = components['schemas']['ChatSourceOut'];

export type ChatSource =
  | string
  | { title?: ApiSource['title'] | null; publisher?: ApiSource['publisher'] | null; url?: ApiSource['url'] | null };

export type ParsedSource = {
  /** 본문 [n]과 맞춘 번호 (빠진 항목이 있어도 번호는 그대로) */
  no: number;
  publisher: string;
  title: string;
  /** http(s) 주소만. 그 외는 열지 않는다 */
  url?: string;
};

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function safeUrl(v: unknown): string | undefined {
  const url = text(v);
  return /^https?:\/\/\S+$/i.test(url) ? url : undefined;
}

function hostOf(url: string): string {
  const m = url.match(/^https?:\/\/(?:www\.)?([^/?#:]+)/i);
  return m ? m[1] : url;
}

/** "기관 · 제목" → [기관, 제목]. 구분자가 없으면 [전체, 전체] */
function splitLabel(label: string): [string, string] {
  const [publisher, ...rest] = label.split(' · ');
  const title = rest.join(' · ').trim();
  return [publisher.trim(), title || publisher.trim()];
}

export function parseSource(source: unknown, index: number): ParsedSource | null {
  if (typeof source === 'string') {
    const raw = source.trim();
    if (!raw || raw === 'mock') return null;
    const m = raw.match(/^\[(\d+)\]\s*(.*?)(?:\s*\|\s*(https?:\/\/\S+))?$/i);
    const label = (m ? m[2] : raw).trim();
    const url = safeUrl(m?.[3]);
    if (!label && !url) return null;
    const [publisher, title] = label ? splitLabel(label) : [hostOf(url!), hostOf(url!)];
    return { no: m ? Number(m[1]) : index + 1, publisher, title, url };
  }

  if (typeof source !== 'object' || source === null) return null;
  const s = source as Record<string, unknown>;
  const title = text(s.title);
  const url = safeUrl(s.url);
  let publisher = text(s.publisher);

  if (!publisher && !title && !url) return null; // 보여 줄 게 없음
  if (!publisher && title) return { no: index + 1, ...pair(splitLabel(title)), url };
  if (!publisher) publisher = hostOf(url!);
  return { no: index + 1, publisher, title: title || publisher, url };
}

const pair = ([publisher, title]: [string, string]) => ({ publisher, title });

/** 목록 전체: 배열이 아니거나 항목이 깨져 있어도 보여 줄 수 있는 것만 남긴다 */
export function parseSources(sources: unknown): ParsedSource[] {
  if (!Array.isArray(sources)) return [];
  return sources.map(parseSource).filter((s): s is ParsedSource => s !== null);
}

/** 접힌 상태 한 줄: "농촌진흥청 농사로, RHS 외 3곳" */
export function summarizeSources(items: ParsedSource[]): string {
  const publishers = [...new Set(items.map((s) => s.publisher))];
  return publishers.length > 2
    ? `${publishers.slice(0, 2).join(', ')} 외 ${publishers.length - 2}곳`
    : publishers.join(', ');
}
