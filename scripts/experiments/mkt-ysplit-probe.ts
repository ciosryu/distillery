// [결정 #502] youngSplit 'h' 대 'future' — 정책 D 공급 셈(H 12)이 판마다 얼마나 갈리나 (MKT · BAL #1742 §3-3 반론 대조 · 관측만)
// 봇: mgt-x0r(→ P8)를 끈 판(기본 'h')으로 돌리고 결산 직후 위스키 진열 제품마다 두 셈을 견준다 — 판 결과(#G)는 끈 판과 바이트 같다
//   DIFF=hard XR=1 P8_POLICY=D ONLY=X0 TIER=standard XR_BREAKDOWN=log npx tsx scripts/experiments/mkt-ysplit-probe.ts 20 180
// 사람 판: SAVES=<세이브 …> npx tsx scripts/experiments/mkt-ysplit-probe.ts  (세이브 시점 한 번)
import { readFileSync } from 'node:fs';
import { isWhiskyCategory } from '../../src/sim/blending';
import { matchingCaskBottles, PRICE_POLICY } from '../../src/sim/pricePolicy';
import { parsePlayFile } from '../../src/store/playlog';
import type { GameState } from '../../src/sim';

const set = (v: 'h' | 'future') => { (PRICE_POLICY as { youngSplit: string }).youngSplit = v; };
const W = 12;
type Acc = { pm: number; diff: number; prods: number; months: number; hSum: number; fSum: number; ratios: number[] };
const blank = (): Acc => ({ pm: 0, diff: 0, prods: 0, months: 0, hSum: 0, fSum: 0, ratios: [] });
function observe(s: GameState, a: Acc) {
  const shown = s.commerce.products.filter((p) => isWhiskyCategory(p.category) && !p.dutyFreeOnly && p.stockBottles > 0);
  a.months++; a.prods += shown.length;
  for (const p of shown) {
    const was = PRICE_POLICY.youngSplit; // 견준 뒤 이전 값으로 되돌린다(BAL #1744 대조)
    set('h'); const h = matchingCaskBottles(s, p, PRICE_POLICY.drainHorizon);
    set('future'); const f = matchingCaskBottles(s, p, PRICE_POLICY.drainHorizon);
    set(was);
    a.pm++; a.hSum += h; a.fSum += f;
    if (h !== f) { a.diff++; if (h > 0) a.ratios.push(f / h); }
  }
}
const line = (k: string, a: Acc) => {
  const r = [...a.ratios].sort((x, y) => x - y);
  const q = (t: number) => (r.length ? r[Math.min(r.length - 1, Math.floor(t * r.length))].toFixed(2) : '—');
  return `${k} | 위스키 진열 ${(a.prods / Math.max(1, a.months)).toFixed(2)}개 | 갈린 제품·월 ${a.diff}/${a.pm} (${((100 * a.diff) / Math.max(1, a.pm)).toFixed(0)}%) | 공급 합 future÷h ${(a.fSum / Math.max(1, a.hSum)).toFixed(3)} | 갈린 것의 비 p10 ${q(0.1)} · 중앙 ${q(0.5)} · p90 ${q(0.9)}`;
};

if (process.env.SAVES) {
  for (const f of process.env.SAVES.split(/\s+/).filter(Boolean)) {
    const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(r.error);
    const a = blank(); observe(r.save, a); console.log(line(f.replace(/^.*playtest\//, ''), a));
  }
} else {
  // 끈 판에서만 잰다 — 켠 판(YOUNG_SPLIT=future)이면 판 쪽 셈과 관측의 뜻이 섞인다
  if (process.env.YOUNG_SPLIT && process.env.YOUNG_SPLIT !== 'h') throw new Error('mkt-ysplit-probe는 끈 판(YOUNG_SPLIT 없음)에서만 돌린다');
  const KEY = '__P8_HOOKS';
  const UNTIL = Number(process.env.UNTIL ?? 72);
  const acc: Acc[] = [];
  type Hooks = { afterMonth?: (s: GameState, p: unknown, m: number, seed: number) => void } & Record<string, unknown>;
  let held: Hooks | undefined;
  Object.defineProperty(globalThis, KEY, { configurable: true, get: () => held, set: (h: Hooks) => {
    const orig = h.afterMonth;
    held = { ...h, afterMonth: (s, p, m, seed) => { orig?.(s, p, m, seed); if (m >= 1 && m < UNTIL) observe(s, (acc[Math.floor(m / W)] ??= blank())); } };
  } });
  process.on('exit', () => console.error(`[MKT-YSPLIT] 시드 ${process.argv[2] ?? 10}\n${acc.map((a, i) => a && line(`${String(i * W).padStart(3)}~${String(i * W + W - 1).padStart(3)}개월`, a)).filter(Boolean).join('\n')}`));
  await import('./mgt-x0r');
}
