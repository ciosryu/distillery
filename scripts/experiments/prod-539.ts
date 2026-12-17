// [결정 #539 실험 · 브랜치 전용 — 머지 안 함] 자동 납품 묶음 예비 측정 래퍼(PROD). 대상 스크립트의 P8 끼움 자리 afterMonth를 감싸
// 판마다 「2 ~ 4년 통 수」(자가 몰트 · 그레인 나무 통, 목재 24 ~ 59개월) · 36개월 안 최저 현금 · 120개월 현금을 센다. 상태 · 난수는 읽기만.
//   TARGET=x0r(기본, mgt-x0r.ts) | p8(mvp-human.ts) — 나머지 환경 변수는 대상 스크립트 그대로(R1_KEEP02 · R1_KEEP34 · R2_FILLFIRST · FLAGSHIP_RESERVE · AUTORESTOCK …)
//   npx tsx scripts/experiments/prod-539.ts <시드> <개월>  → 대상 출력 뒤에 `#B539 {…}` 판마다 한 줄 + 요약
import type { GameState } from '../../src/sim';
import { bandCask } from '../../src/sim/ageBand';

const KEY = '__P8_HOOKS';
const MONTHS = [48, 60, 84, 120, 144, 180];
type Row = { p: string; seed: number; b24: Record<number, number>; b12: Record<number, number>; minCash36: number; cash120: number | null; last: number };
const rows = new Map<string, Row>();
const count = (s: GameState, lo: number, hi: number) => s.inventory.casks.filter((c) => bandCask(c) && !c.contents.sourced && c.contents.oakMonths >= lo && c.contents.oakMonths <= hi && c.contents.volumeL >= 1).length;
function observe(s: GameState, p: { name: string }, seed: number) {
  const k = `${p.name}|${seed}`;
  const r = rows.get(k) ?? { p: p.name.split(' ')[0], seed, b24: {}, b12: {}, minCash36: Infinity, cash120: null, last: 0 };
  rows.set(k, r);
  r.last = s.month;
  if (s.month <= 36) r.minCash36 = Math.min(r.minCash36, s.finance.cash);
  if (s.month === 120) r.cash120 = s.finance.cash;
  if (MONTHS.includes(s.month)) { r.b24[s.month] = count(s, 24, 59); r.b12[s.month] = count(s, 12, 23); }
}
let cur: Record<string, unknown> | undefined;
Object.defineProperty(globalThis, KEY, {
  configurable: true,
  get: () => cur,
  set: (h: Record<string, any>) => {
    const inner = h?.afterMonth;
    cur = { ...h, afterMonth: (s: GameState, p: { name: string }, m: number, seed: number) => { observe(s, p, seed); return inner?.(s, p, m, seed); } };
  },
});
(globalThis as Record<string, unknown>)[KEY] = {}; // 대상이 끼움을 걸지 않아도(P8 그대로) 센다
process.on('exit', () => {
  const list = [...rows.values()];
  for (const r of list) console.log(`#B539 ${JSON.stringify({ ...r, minCash36: Math.round(r.minCash36 / 1e6), cash120: r.cash120 == null ? null : Math.round(r.cash120 / 1e6) })}`);
  const by = new Map<string, Row[]>();
  for (const r of list) by.set(r.p, [...(by.get(r.p) ?? []), r]);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const med = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : NaN; };
  for (const [p, rs] of by) console.log(`#B539S ${p} n=${rs.length} b24@60/84/120/144 = ${[60, 84, 120, 144].map((m) => avg(rs.map((r) => r.b24[m]).filter((x) => x != null)).toFixed(1)).join(' / ')} · b12@84 = ${avg(rs.map((r) => r.b12[84]).filter((x) => x != null)).toFixed(1)} · minCash36 med ${(med(rs.map((r) => r.minCash36)) / 1e8).toFixed(2)}억 · cash120 med ${(med(rs.map((r) => r.cash120 ?? NaN).filter(Number.isFinite)) / 1e8).toFixed(2)}억`);
});
await import(process.env.TARGET === 'p8' ? './mvp-human' : './mgt-x0r');
