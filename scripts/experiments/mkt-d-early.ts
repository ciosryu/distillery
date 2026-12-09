// 정책 D 초반 — 6개월 창마다 위스키 자동 가격 제품의 값 ÷ 기준가(매출 가중) · 판매 병 · 월말 병 재고 · 현금 (MKT · P-MKT-66 / BAL #1723 FROM 24 물음)
// mgt-x0r.ts(→ P8 mvp-human.ts)를 그대로 돌리고 결산 직후(@hook:after-month)에 관측만 얹는다 — 판 결과(#G)는 끈 판과 바이트 같다.
// 실행(BAL #1723과 같은 갈래): DIFF=hard XR=1 P8_POLICY=D ONLY=X0 TIER=standard XR_BREAKDOWN=log [P8_POLICY_FROM=24 | DRAIN_MIN=1.0] npx tsx scripts/experiments/mkt-d-early.ts 20 180
//   끝(stderr)에 [MKT-D-EARLY] 창별 줄. 살아 있는 판만 더한다(병 · 재고 · 현금은 시드 평균, 배수는 매출 가중).
import { currentSuggested } from '../../src/sim/economics';
import { isWhiskyCategory } from '../../src/sim/blending';
import type { GameState } from '../../src/sim';

const KEY = '__P8_HOOKS';
const SEEDS = Number(process.argv[2] ?? 10);
const W = 6;
const UNTIL = Number(process.env.UNTIL ?? 72);
type Acc = { rev: number; revF: number; bottles: number; stock: number; cash: number; n: number };
const acc: Acc[] = [];
type Hooks = { afterMonth?: (s: GameState, p: unknown, m: number, seed: number) => void } & Record<string, unknown>;
let held: Hooks | undefined;
Object.defineProperty(globalThis, KEY, {
  configurable: true,
  get: () => held,
  set: (h: Hooks) => {
    const orig = h.afterMonth;
    held = { ...h, afterMonth: (s, p, m, seed) => {
      orig?.(s, p, m, seed);
      if (m < 1 || m >= UNTIL) return;
      const rep = s.history.reports.at(-1); if (!rep) return;
      const a = (acc[Math.floor(m / W)] ??= { rev: 0, revF: 0, bottles: 0, stock: 0, cash: 0, n: 0 });
      for (const x of rep.sales) {
        if (!(x.revenue > 0)) continue;
        const pr = s.commerce.products.find((q) => q.id === x.productId); if (!pr || !isWhiskyCategory(pr.category)) continue;
        a.bottles += x.bottles;
        const sug = currentSuggested(s, pr); if (!(sug > 0) || !pr.autoPrice) continue;
        a.rev += x.revenue; a.revF += x.revenue * (pr.price / sug);
      }
      a.stock += s.commerce.products.filter((q) => isWhiskyCategory(q.category)).reduce((t, q) => t + q.stockBottles, 0);
      a.cash += s.finance.cash; a.n++;
    } };
  },
});
process.on('exit', () => {
  const lines = acc.map((a, i) => a && `${String(i * W).padStart(3)}~${String(i * W + W - 1).padStart(3)}개월 | 값÷기준가 ${(a.revF / Math.max(1, a.rev)).toFixed(2)} | 판매 병/판·월 ${(a.bottles / Math.max(1, a.n)).toFixed(0)} | 월말 병 재고 ${(a.stock / Math.max(1, a.n)).toFixed(0)} | 현금 ${(a.cash / Math.max(1, a.n) / 1e8).toFixed(2)}억 | 살아 있는 판·월 ${a.n}`).filter(Boolean);
  console.error(`[MKT-D-EARLY] 시드 ${SEEDS}\n${lines.join('\n')}`);
});
await import('./mgt-x0r');
