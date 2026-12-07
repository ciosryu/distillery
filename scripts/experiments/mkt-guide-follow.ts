// [결정 #443 · #458] 「길잡이 따라가기」 측정 (MKT · 읽기 실험 — 게임 규칙 아님 · 봇 출력과 무관)
// 물음: 판매 카드 · 한 화면 가격표의 길잡이(12개월에 다 팔 값)를 **그대로 따르기만 해도** 값을 몇 번 · 몇 달 손대야 하나.
//   [결정 #443]의 통과선은 「턴 71 ~ 90의 20달에 손댄 달 7달 이하 · `setPrice` 51번 이하」(기준선 10차 17달 · 102번 · 11차 19달 · 73번 — 옛 화면).
//   사람 판 없이는 「넣어 보고 되돌리기」와 재미를 잴 수 없다. 이 스크립트는 **꼭 필요한 손질의 아래쪽 어림**만 잰다.
// 방법: 사람 판 세이브를 N달(기본 20) 이어 돌린다(사람 행동 없음 — 생산 지시 · 자동 납품 · 자동 통입은 세이브 그대로). 달마다 진행 **전에**
//   재고가 있고 자동 가격이 꺼진 국내 제품의 길잡이를 뽑아, 지금 값과 τ 넘게 벌어졌으면 길잡이 값으로 고친다(한 달에 제품마다 한 번 · 가격표 「이 값으로」와 같은 손질).
//   - leave: 손대지 않는다(벌어진 제품-달만 센다) · follow: 고친다
//   - 진열 now: 화면 그대로(지금 재고 있는 제품끼리 수요를 나눔) · usual: 평소 진열(지금 품절이어도 최근 6개월 안에 판 제품을 진열에 있다고 봄 — `[제안 P-MKT-63]`)
//   길잡이 흔들림 = 손대지 않은 판에서 같은 제품의 길잡이가 지난달보다 τ 넘게 움직인 제품-달(값을 안 바꿔도 길잡이가 스스로 움직인 횟수)
// 쓰는 법: [DETAIL=1] npx tsx scripts/experiments/mkt-guide-follow.ts [개월=20] [세이브 경로 …]   (세이브를 안 주면 10차 70 · 11차 72 — #443이 가리킨 구간)
//   DETAIL=1이면 지금 진열 · ±15%의 제품별 값 · 판매(안 손댐 → 따라감)를 더 적는다
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../../src/store/playlog';
import { applyAction, calendar, knownState, type GameState, type Product } from '../../src/sim';
import { advanceMonth } from '../../src/sim/step';
import { bottleMargin, sellOutPrice } from '../../src/sim/market';
import { drainBounds, matchingCaskBottles, PRICE_POLICY } from '../../src/sim/pricePolicy';
import { netWorth } from '../../src/sim/progress';
import { outboundLogistics } from '../../src/sim/sites';
import { usualShelf } from '../../src/ui/unsoldCause'; // 평소 진열 — 할 일 까닭 ③과 같은 셈(#1449)

const args = process.argv.slice(2);
const N = Number(args[0] && /^\d+$/.test(args[0]) ? args.shift() : 20);
const SAVES = args.length ? args : ['docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json', 'docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json'];
const H = PRICE_POLICY.drainHorizon; // 카드 · 가격표 기본 12개월([결정 #447])
const TAUS = [0.05, 0.15, 0.3] as const;
type Shelf = 'now' | 'usual';

/** 길잡이 — 판매 카드 「12개월에 다 팔 값」과 같은 셈(공급 = 자동 납품이면 병 + 맞는 원액, 아니면 병만 · 범위 [이익 나는 바닥, 기준가 × 4]). 카드가 숨기는 ±5% · 손 병입 「내릴 값」 거름은 하지 않는다 */
function guide(s: GameState, p: Product, shelf: Shelf): number | null {
  if (p.dutyFreeOnly || p.stockBottles <= 0 || p.price <= 0) return null;
  const ks = knownState(s);
  const kp = ks.commerce.products.find((x) => x.id === p.id) ?? p;
  const b = drainBounds(ks, kp);
  if (!b) return null;
  const supply = p.stockBottles + (p.autoRestock ? matchingCaskBottles(s, p, H) : 0);
  return sellOutPrice(shelf === 'usual' ? usualShelf(ks) : ks, p.id, calendar(s).monthOfYear, H, supply, b.lo, b.hi)?.price ?? null;
}

interface Run { /** 판이 끝난 달(파산 등) — 끝까지 돌았으면 null */ ended: number | null; /** 달마다 끝 순자산(판이 도는 동안) */ nw: number[]; setPrice: number; monthsTouched: number; gaps: number; stocked: number; churn: number; churnPairs: number; bottles: number; revenue: number; contribution: number; cash: number; netWorth: number; stock: number; by: Map<string, { name: string; first: number; last: number; bottles: number; revenue: number; sets: number }> }

function run(s0: GameState, mode: 'leave' | 'follow', shelf: Shelf, tau: number): Run {
  let s = s0;
  const out: Run = { ended: null, nw: [], setPrice: 0, monthsTouched: 0, gaps: 0, stocked: 0, churn: 0, churnPairs: 0, bottles: 0, revenue: 0, contribution: 0, cash: 0, netWorth: 0, stock: 0, by: new Map() };
  for (const p of s.commerce.products) if (!p.dutyFreeOnly) out.by.set(p.id, { name: p.name, first: p.price, last: p.price, bottles: 0, revenue: 0, sets: 0 });
  const lastGuide = new Map<string, number>();
  for (let m = 0; m < N; m++) {
    let touched = 0;
    for (const id of s.commerce.products.map((p) => p.id)) {
      const p = s.commerce.products.find((x) => x.id === id)!;
      if (p.dutyFreeOnly || p.autoPrice || p.stockBottles <= 0) { lastGuide.delete(id); continue; }
      const g = guide(s, p, shelf);
      if (g == null) { lastGuide.delete(id); continue; }
      out.stocked++;
      const prev = lastGuide.get(id);
      if (prev != null) { out.churnPairs++; if (Math.abs(g / prev - 1) > tau) out.churn++; }
      lastGuide.set(id, g);
      if (Math.abs(g / p.price - 1) > tau) {
        out.gaps++;
        if (mode === 'follow') { s = applyAction(s, { type: 'setPrice', productId: id, price: g }).state; touched++; const e = out.by.get(id); if (e) e.sets++; }
      }
    }
    out.setPrice += touched;
    if (touched > 0) out.monthsTouched++;
    s = advanceMonth(s);
    // 판이 끝나면(파산) 거기서 멈춘다 — 끝 현금 · 순자산은 끝난 달의 값이라 두 갈래를 그대로 견주면 안 된다(7차 62: 두 갈래 모두 파산)
    if (s.status !== 'running') { out.ended = s.month; break; }
    out.nw.push(netWorth(s));
    const rep = s.history.reports.at(-1)!;
    const logistics = outboundLogistics(s);
    for (const x of rep.sales) {
      const p = s.commerce.products.find((y) => y.id === x.productId);
      if (!p || x.bottles <= 0) continue;
      out.bottles += x.bottles; out.revenue += x.revenue;
      const e = out.by.get(p.id); if (e) { e.bottles += x.bottles; e.revenue += x.revenue; }
      out.contribution += x.revenue - x.bottles * (p.price - bottleMargin(p, logistics).perBottle);
    }
  }
  for (const p of s.commerce.products) { const e = out.by.get(p.id); if (e) e.last = p.price; }
  out.cash = s.finance.cash; out.netWorth = netWorth(s);
  out.stock = s.commerce.products.reduce((t, p) => t + (p.dutyFreeOnly ? 0 : p.stockBottles), 0);
  return out;
}

const eok = (v: number) => (v / 1e8).toFixed(2);
console.log(`길잡이 따라가기 — ${N}달 · 길잡이 = ${H}개월에 다 팔 값 · 통과선([결정 #443]) 20달에 손댄 달 ≤ 7 · setPrice ≤ 51`);
for (const f of SAVES) {
  const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(`${f}: ${r.error}`);
  const s0 = r.save;
  const hand = s0.commerce.products.filter((p) => !p.dutyFreeOnly && !p.autoPrice).length, auto = s0.commerce.products.filter((p) => !p.dutyFreeOnly && p.autoPrice).length;
  console.log(`\n== ${f.split('/').slice(-2).join('/')} · ${s0.month}개월 → ${s0.month + N}개월 · 손 가격 제품 ${hand} · 자동 가격 ${auto}`);
  console.log('| 진열 | τ | 손대지 않음: 벌어진 제품-달 / 재고 있는 제품-달 | 길잡이 흔들림(지난달 대비 τ 넘게) | 따라감: setPrice · 손댄 달 | 통과선 | 국내 판매(병) 안 손댐 → 따라감 | 공헌(억) | 끝 현금(억) | 끝 순자산(억) | 끝 병 재고 |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  const detail: string[] = [];
  const ended: string[] = [];
  for (const shelf of ['now', 'usual'] as const) for (const tau of TAUS) {
    const a = run(s0, 'leave', shelf, tau), b = run(s0, 'follow', shelf, tau);
    if (a.ended != null || b.ended != null) {
      const k = Math.min(a.nw.length, b.nw.length); // 두 갈래가 모두 돌던 마지막 달
      ended.push(`    ${shelf === 'now' ? '지금' : '평소'} ±${Math.round(tau * 100)}%: 안 손댐 ${a.ended != null ? `${a.ended}개월에 끝` : '끝까지'} · 따라감 ${b.ended != null ? `${b.ended}개월에 끝` : '끝까지'}${k > 0 ? ` · 같은 달(${s0.month + k}개월) 순자산 ${eok(a.nw[k - 1]!)} → ${eok(b.nw[k - 1]!)}억` : ''}`);
    }
    const pass = b.monthsTouched <= 7 && b.setPrice <= 51 ? '둘 다 통과' : b.monthsTouched <= 7 || b.setPrice <= 51 ? '하나만' : '둘 다 넘음';
    if (process.env.DETAIL && shelf === 'now' && tau === 0.15) detail.push(...[...b.by.entries()].map(([id, e]) => { const l = a.by.get(id)!; return `    ${e.name}: 값 ${e.first.toLocaleString()} → ${e.last.toLocaleString()}원(${e.sets}번) · 판매 ${l.bottles.toLocaleString()} → ${e.bottles.toLocaleString()}병 · 매출 ${eok(l.revenue)} → ${eok(e.revenue)}억`; }));
    console.log(`| ${shelf === 'now' ? '지금' : '평소'} | ±${Math.round(tau * 100)}% | ${a.gaps} / ${a.stocked} | ${a.churn} / ${a.churnPairs} | ${b.setPrice}번 · ${b.monthsTouched}달 | ${pass} | ${a.bottles.toLocaleString()} → ${b.bottles.toLocaleString()} | ${eok(a.contribution)} → ${eok(b.contribution)} | ${eok(a.cash)} → ${eok(b.cash)} | ${eok(a.netWorth)} → ${eok(b.netWorth)} | ${a.stock.toLocaleString()} → ${b.stock.toLocaleString()} |`);
  }
  if (ended.length) console.log(['  ⚠ 끝까지 못 간 갈래(끝 현금 · 순자산은 끝난 달의 값 — 「같은 달」로 견준다):', ...ended].join('\n'));
  if (detail.length) console.log(['  제품별(지금 진열 · ±15%):', ...detail].join('\n'));
}
