import { RIVAL_NOISE, RIVALS, type RivalDef } from './content/rivalBoard';
import { rngFor } from './rng';
import type { GameState } from './types';

// 업계 순위 ([결정 #468] · P-REV-5, 파트 META — 검토 세션 초안 #1342 `abdc47c`에서 옮김) — 가상의 국내 크래프트 증류소와 「최근 12개월 매출」을 견준다.
// 순수 조회만 한다: 상태를 바꾸지 않고, 세이브 필드도 없다. 경쟁사 매출은 (시드, 달)에서만 정해진다 → 같은 판은 늘 같은 순위.
// 시장 몫(rivals.ts rivalShare)은 0 그대로다 — 이 표는 수요에 닿지 않는다.

type BoardState = Pick<GameState, 'month' | 'seed' | 'startYear' | 'scenario' | 'history' | 'distilleryName'>;

/** 업계 순위를 보이는 판인가 — 시나리오(캠페인) 판만. 샌드박스는 지역 · 입지가 달라 국내 순위가 맞지 않는다 */
export const rivalBoardOn = (s: Pick<GameState, 'scenario'>): boolean => !!s.scenario;

/** 기준점 사이를 직선으로 이은 최근 12개월 매출(억 원) */
function curveAt(points: [number, number][], month: number): number {
  if (month <= points[0]![0]) return points[0]![1];
  for (let i = 1; i < points.length; i++) {
    const [m1, v1] = points[i]!;
    if (month <= m1) {
      const [m0, v0] = points[i - 1]!;
      return v0 + ((v1 - v0) * (month - m0)) / (m1 - m0);
    }
  }
  return points[points.length - 1]![1];
}

/** 경쟁 증류소의 최근 12개월 매출(원) — 빠졌으면 null */
export function rivalRevenue12(s: Pick<GameState, 'seed'>, r: RivalDef, month: number): number | null {
  if (r.leavesAt != null && month >= r.leavesAt) return null;
  const base = curveAt(r.revenue, month);
  if (base <= 0) return 0;
  const game = 1 + RIVAL_NOISE.perGame * (2 * rngFor(s.seed, 0, `rival:${r.id}`).next() - 1);
  const year = 1 + RIVAL_NOISE.perYear * (2 * rngFor(s.seed, Math.floor(month / 12) * 12, `rival:${r.id}:year`).next() - 1);
  return Math.round(base * game * year * 1e6) * 100; // 억 → 원(백 원 단위)
}

/** 내 증류소의 최근 12개월 매출(원)과 센 개월 수 — 중반 목표 revenue_8과 같은 셈(결산 revenue 합) */
export function playerRevenue12(s: Pick<GameState, 'history'>, monthsAgo = 0): { revenue: number; months: number } {
  const reps = s.history.reports;
  const end = reps.length - monthsAgo;
  const win = reps.slice(Math.max(0, end - 12), Math.max(0, end));
  return { revenue: win.reduce((t, r) => t + r.revenue, 0), months: win.length };
}

export interface BoardRow {
  id: string;
  nameKo: string;
  place: string;
  foundedYear: number;
  revenue12: number;
  isPlayer: boolean;
  rank: number;
  /** 지금까지 나온 소식 가운데 마지막 */
  latestNews?: { month: number; text: string };
}

/** 이 달의 업계 순위 — 매출 큰 순. 같으면 내 증류소가 아래 */
export function rivalBoard(s: BoardState, month: number = s.month): BoardRow[] {
  const me = playerRevenue12(s, s.month - month);
  const rows: Omit<BoardRow, 'rank'>[] = [
    { id: 'player', nameKo: s.distilleryName || '우리 증류소', place: '경기 · 우리', foundedYear: s.startYear, revenue12: me.revenue, isPlayer: true },
  ];
  for (const r of RIVALS) {
    const rev = rivalRevenue12(s, r, month);
    if (rev == null) continue;
    const seen = r.news.filter((n) => n.month <= month);
    rows.push({ id: r.id, nameKo: r.nameKo, place: r.place, foundedYear: s.startYear + r.foundedOffsetYears, revenue12: rev, isPlayer: false, latestNews: seen.at(-1) });
  }
  rows.sort((a, b) => b.revenue12 - a.revenue12 || Number(a.isPlayer) - Number(b.isPlayer));
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** 내 순위 — 지금과 12개월 전(12개월 전 기록이 없으면 null) */
export function playerRank(s: BoardState): { now: number; total: number; yearAgo: number | null } {
  const now = rivalBoard(s);
  const yearAgo = s.history.reports.length >= 24 ? rivalBoard(s, s.month - 12).find((r) => r.isPlayer)!.rank : null;
  return { now: now.find((r) => r.isPlayer)!.rank, total: now.length, yearAgo };
}

/** 순위에서 빠진 증류소와 그 마지막 소식 — 빠진 차례대로 */
export function departedRivals(s: Pick<GameState, 'month'>): { nameKo: string; month: number; text: string }[] {
  return RIVALS.filter((r) => r.leavesAt != null && r.leavesAt <= s.month)
    .map((r) => ({ nameKo: r.nameKo, ...r.news.filter((n) => n.month <= s.month).at(-1)! }))
    .sort((a, b) => a.month - b.month);
}

/** 최근 업계 소식 — 새것부터 n개(빠진 증류소의 마지막 소식도 넣는다) */
export function rivalNews(s: Pick<GameState, 'month'>, n = 3): { month: number; nameKo: string; text: string }[] {
  return RIVALS.flatMap((r) => r.news.filter((x) => x.month <= s.month).map((x) => ({ month: x.month, nameKo: r.nameKo, text: x.text })))
    .sort((a, b) => b.month - a.month || a.nameKo.localeCompare(b.nameKo))
    .slice(0, n);
}
