// 정책 D 판에서 자동 가격 제품의 값이 기준가 ×2(기본 자동 가격 상한 `AUTO_PRICE_FACTORS`)를 넘은 제품·달과 그 매출 (MKT · 문턱 2 물음 ⑤-나 근거)
// mgt-x0r.ts(→ P8 mvp-human.ts)를 그대로 돌리고, 결산 직후(@hook:after-month)에 관측만 얹는다 — 판 결과(#G)는 끈 판과 바이트 같다.
// 실행(BAL #1647과 같은 갈래): P8_POLICY=D XR=1 ONLY=X0 TIER=standard XR_BREAKDOWN=log npx tsx scripts/experiments/mkt-d-cap.ts 40 180
//   끝(stderr)에 [MKT-D-CAP] 한 줄: ×2 넘은 제품·달 비율 · 그 달 매출 비율 · 병 × (값 − 기준가 × 2) 합(판당) · 범주별 비율.
//   FROM=<달>이면 그 달부터만 센다(예: FROM=108 — 사람 후반 세이브의 「지난 12개월」과 창을 맞출 때). 기본 1 — P8 반복은 m = 0부터지만 0월에는 판매가 없어 0과 같다(BAL 메모).
//   기준가는 결산 뒤 `currentSuggested`라 정책 없는 판에도 몇 %의 잡음 몫이 잡힌다(대조 갈래를 같이 돌린다).
import { currentSuggested } from '../../src/sim/economics';
import type { GameState } from '../../src/sim';

const KEY = '__P8_HOOKS'; // p8Hooks.ts의 등록 자리 — mgt-x0r가 등록할 때 afterMonth를 감싼다(등록을 바꾸지 않는다)
const SEEDS = Number(process.argv[2] ?? 10);
const FROM = Number(process.env.FROM ?? 1);
const T = { pm: 0, pm2: 0, rev: 0, rev2: 0, excess: 0, byCat: {} as Record<string, [number, number]> };
type Hooks = { afterMonth?: (s: GameState, p: unknown, m: number, seed: number) => void } & Record<string, unknown>;
let held: Hooks | undefined;
Object.defineProperty(globalThis, KEY, {
  configurable: true,
  get: () => held,
  set: (h: Hooks) => {
    const orig = h.afterMonth;
    held = { ...h, afterMonth: (s, p, m, seed) => {
      orig?.(s, p, m, seed);
      if (m < FROM) return;
      const rep = s.history.reports.at(-1); if (!rep) return;
      for (const x of rep.sales) {
        if (!(x.revenue > 0) || !(x.bottles > 0)) continue;
        const pr = s.commerce.products.find((q) => q.id === x.productId); if (!pr?.autoPrice) continue;
        const sug = currentSuggested(s, pr); if (!(sug > 0)) continue;
        const f = pr.price / sug; const unit = x.revenue / x.bottles;
        T.pm++; T.rev += x.revenue;
        const c = (T.byCat[pr.category] ??= [0, 0]); c[0] += x.revenue;
        if (f > 2.0001) { T.pm2++; T.rev2 += x.revenue; T.excess += Math.max(0, unit - (unit / f) * 2) * x.bottles; c[1] += x.revenue; }
      }
    } };
  },
});
process.on('exit', () => {
  const pct = (a: number, b: number) => `${((a / Math.max(1, b)) * 100).toFixed(1)}%`;
  const cats = Object.entries(T.byCat).map(([k, v]) => `${k} ${pct(v[1], v[0])}`).join(' · ');
  console.error(`[MKT-D-CAP]${FROM > 1 ? ` ${FROM}개월부터` : ''} 자동 가격 판매 제품·달 ${T.pm} · ×2 넘음 ${T.pm2} (${pct(T.pm2, T.pm)}) | 매출 ${(T.rev / 1e8).toFixed(1)}억 · ×2 넘은 달 매출 ${(T.rev2 / 1e8).toFixed(1)}억 (${pct(T.rev2, T.rev)}) · ` +
    `병 × (값 − 기준가 × 2) ${(T.excess / 1e8).toFixed(2)}억 = 판당 ${(T.excess / SEEDS / 1e8).toFixed(3)}억 | 범주별 ×2 넘은 매출 비율: ${cats}`);
});
await import('./mgt-x0r');
