// [결정 #443 · #458] 「길잡이 따라가기」 측정 (MKT · 읽기 실험 — 게임 규칙 아님 · 봇 출력과 무관)
// 물음: 판매 카드 · 한 화면 가격표의 길잡이(12개월에 다 팔 값)를 **그대로 따르기만 해도** 값을 몇 번 · 몇 달 손대야 하나.
//   [결정 #443]의 통과선은 [결정 #474]로 「길잡이를 ±15%로 따를 때 20달에 `setPrice` 51번 이하」 하나다(「손댄 달 7달 이하」는 뺐다 — 손댄 달은 참고로 센다).
//   기준선(옛 화면): 10차 17달 · 102번 · 11차 19달 · 73번.
//   사람 판 없이는 「넣어 보고 되돌리기」와 재미를 잴 수 없다. 이 스크립트는 **꼭 필요한 손질의 아래쪽 어림**만 잰다.
// 방법: 사람 판 세이브를 N달(기본 20) 이어 돌린다(사람 행동 없음 — 생산 지시 · 자동 납품 · 자동 통입은 세이브 그대로). 달마다 진행 **전에**
//   재고가 있고 자동 가격이 꺼진 국내 제품의 길잡이를 뽑아, 지금 값과 τ 넘게 벌어졌으면 길잡이 값으로 고친다(한 달에 제품마다 한 번 · 가격표 「이 값으로」와 같은 손질).
//   - leave: 손대지 않는다(벌어진 제품-달만 센다) · follow: 고친다
//   - 진열 now: 화면 그대로(지금 재고 있는 제품끼리 수요를 나눔) · usual: 평소 진열(지금 품절이어도 최근 6개월 안에 판 제품을 진열에 있다고 봄 — `[제안 P-MKT-63]`)
//   길잡이 흔들림 = 손대지 않은 판에서 같은 제품의 길잡이가 지난달보다 τ 넘게 움직인 제품-달(값을 안 바꿔도 길잡이가 스스로 움직인 횟수)
// 쓰는 법: [DETAIL=1] npx tsx scripts/experiments/mkt-guide-follow.ts [개월=20] [세이브 경로 …]   (세이브를 안 주면 10차 70 · 11차 72 — #443이 가리킨 구간)
//   DETAIL=1이면 지금 진열 · ±15%의 제품별 값 · 판매(안 손댐 → 따라감)를 더 적는다
//   WHY=1이면 따라감 갈래(지금 진열)의 손질을 **폭 × 까닭**으로 나눠 적는다(±5% · ±15%) — 까닭은 지난 맞춤 뒤 달라진 것을 하나씩 되돌려 본 값(아래 `why`)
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

/**
 * 손질의 까닭 — 따라감 갈래(지금 진열)에서 값을 고친 제품-달마다 「지난 맞춤(값 = 길잡이였던 달) 뒤 무엇이 길잡이를 움직였나」를 나눈다.
 * 방법: 이번 달 길잡이 셈에서 **한 가지만** 지난 맞춤 때 값으로 되돌려 다시 뽑고, 그 차이(로그 값)를 그 까닭의 몫으로 본다(하나씩 되돌리기 — 몫의 합이 전체와 꼭 맞지는 않는다 · 남는 것은 「기타」).
 *   재고 = 이 제품의 병 수 · 원액 = 맞는 원액 + 들어올 원액(`matchingCaskBottles` — 자동 납품 제품만) · 계절 = 달력 달(12개월 길잡이는 한 해를 다 더하므로 0이어야 맞다)
 *   다른 제품 값 = 진열의 다른 제품 출고가(따라감 갈래에서는 **내가 고친 값**이 대부분 — 한 제품을 고치면 같은 범주의 다른 길잡이가 움직인다)
 *   다른 제품 재고 = 다른 제품이 품절로 빠지거나 다시 들어옴(지금 진열은 재고 있는 제품끼리 수요를 나눈다)
 *   수요 = 브랜드 · 인지도 · 시장 · 경쟁 등 제품 밖의 상태 · 제품 = 이 제품의 품질 · 표기(보충으로 바뀜) · 기타 = 값 범위(바닥 · 천장) · 까닭끼리의 겹침
 * 첫 손질(세이브의 사람 값 ↔ 길잡이)은 길잡이가 움직인 것이 아니라서 따로 센다. 한 손질의 까닭 = 몫이 가장 큰 것 하나(어림)
 */
const CAUSES = ['첫 맞춤', '재고', '원액', '계절', '다른 제품 값', '다른 제품 재고', '수요', '제품', '기타'] as const;
const BINS = ['5% 미만', '5 ~ 15%', '15 ~ 30%', '30% 넘음'] as const;
type Cause = (typeof CAUSES)[number];
interface Touch { month: number; name: string; from: number; to: number; cause: Cause; at: 'cap' | 'floor' | null }
function why(s0: GameState, tau: number): { touches: Touch[]; monthsTouched: number } {
  let s = s0;
  const touches: Touch[] = [];
  let monthsTouched = 0;
  const aligned = new Map<string, { ks: GameState; moy: number; stock: number; match: number }>();
  for (let m = 0; m < N; m++) {
    let touched = 0;
    for (const id of s.commerce.products.map((p) => p.id)) {
      const p = s.commerce.products.find((x) => x.id === id)!;
      if (p.dutyFreeOnly || p.autoPrice || p.stockBottles <= 0 || p.price <= 0) continue;
      const ks = knownState(s);
      const kp = ks.commerce.products.find((x) => x.id === id) ?? p;
      const b = drainBounds(ks, kp);
      if (!b) continue;
      const moy = calendar(s).monthOfYear;
      const match = p.autoRestock ? matchingCaskBottles(s, p, H) : 0;
      const supply = p.stockBottles + match;
      const full = sellOutPrice(ks, id, moy, H, supply, b.lo, b.hi);
      if (!full || !(Math.abs(full.price / p.price - 1) > tau)) continue;
      const a = aligned.get(id);
      let cause: Cause = '첫 맞춤';
      if (a) {
        const g = (k: GameState, mo: number, sup: number) => sellOutPrice(k, id, mo, H, sup, b.lo, b.hi)?.price ?? full.price;
        const total = Math.log(full.price / p.price);
        const part = (v: number) => Math.log(full.price / v);
        const then = new Map(a.ks.commerce.products.map((x) => [x.id, x] as const));
        const withProducts = (f: (x: Product) => Product): GameState => ({ ...ks, commerce: { ...ks.commerce, products: ks.commerce.products.map(f) } });
        const parts: [Cause, number][] = [
          ['재고', part(g(ks, moy, a.stock + match))],
          ['원액', part(g(ks, moy, p.stockBottles + a.match))],
          ['계절', part(g(ks, a.moy, supply))],
          ['다른 제품 값', part(g(withProducts((x) => (x.id === id || !then.has(x.id) ? x : { ...x, price: then.get(x.id)!.price })), moy, supply))],
          ['다른 제품 재고', part(g(withProducts((x) => (x.id === id || !then.has(x.id) ? x : { ...x, stockBottles: then.get(x.id)!.stockBottles })), moy, supply))],
          ['수요', part(g({ ...a.ks, commerce: { ...a.ks.commerce, products: ks.commerce.products } }, moy, supply))],
          ['제품', part(g(withProducts((x) => (x.id === id && then.has(id) ? { ...then.get(id)!, price: x.price, stockBottles: x.stockBottles } : x)), moy, supply))],
        ];
        parts.push(['기타', total - parts.reduce((t, [, v]) => t + v, 0)]);
        cause = parts.reduce((best, x) => (Math.abs(x[1]) > Math.abs(best[1]) ? x : best))[0];
      }
      touches.push({ month: s.month, name: p.name, from: p.price, to: full.price, cause, at: full.at });
      s = applyAction(s, { type: 'setPrice', productId: id, price: full.price }).state;
      aligned.set(id, { ks: knownState(s), moy, stock: p.stockBottles, match });
      touched++;
    }
    if (touched > 0) monthsTouched++;
    s = advanceMonth(s);
    if (s.status !== 'running') break;
  }
  return { touches, monthsTouched };
}
/** 같은 달 안에서 되풀이 — 달을 넘기지 않고 「모든 제품을 길잡이로 고친다」를 되풀이하면 몇 바퀴 만에 길잡이가 더 말을 안 하나(바퀴마다 고친 수). 한 제품을 고치면 같은 범주의 다른 길잡이가 움직이는 정도를 시간 흐름 없이 본다 */
function cascade(s0: GameState, tau: number): number[] {
  let s = s0;
  const passes: number[] = [];
  for (let k = 0; k < 12; k++) {
    let n = 0;
    for (const id of s.commerce.products.map((p) => p.id)) {
      const p = s.commerce.products.find((x) => x.id === id)!;
      if (p.autoPrice) continue;
      const g = guide(s, p, 'now');
      if (g != null && Math.abs(g / p.price - 1) > tau) { s = applyAction(s, { type: 'setPrice', productId: id, price: g }).state; n++; }
    }
    passes.push(n);
    if (n === 0) break;
  }
  return passes;
}
/** 한 달 안에서 끝까지 맞춤 — 따라감 갈래인데, 달마다 「모두 길잡이로」를 길잡이가 더 말하지 않을 때까지 되풀이한다(제품-달마다 한 번으로 센다). 「한 번에 모두 맞춤」 단추가 있다면의 어림 */
function followSettled(s0: GameState, tau: number): { sets: number; months: number; netWorth: number; ended: number | null } {
  let s = s0, sets = 0, months = 0;
  for (let m = 0; m < N; m++) {
    const changed = new Set<string>();
    for (let k = 0; k < 12; k++) {
      let n = 0;
      for (const id of s.commerce.products.map((p) => p.id)) {
        const p = s.commerce.products.find((x) => x.id === id)!;
        if (p.autoPrice) continue;
        const g = guide(s, p, 'now');
        if (g != null && Math.abs(g / p.price - 1) > tau) { s = applyAction(s, { type: 'setPrice', productId: id, price: g }).state; changed.add(id); n++; }
      }
      if (n === 0) break;
    }
    sets += changed.size;
    if (changed.size > 0) months++;
    s = advanceMonth(s);
    if (s.status !== 'running') return { sets, months, netWorth: netWorth(s), ended: s.month };
  }
  return { sets, months, netWorth: netWorth(s), ended: null };
}
const binOf = (x: Touch): number => { const d = Math.abs(x.to / x.from - 1); return d < 0.05 ? 0 : d <= 0.15 ? 1 : d <= 0.3 ? 2 : 3; };

const eok = (v: number) => (v / 1e8).toFixed(2);
console.log(`길잡이 따라가기 — ${N}달 · 길잡이 = ${H}개월에 다 팔 값 · 통과선([결정 #474]) 20달에 setPrice ≤ 51 (손댄 달은 참고)`);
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
    const pass = b.setPrice <= 51 ? '통과' : '넘음'; // [결정 #474] — 판정은 ±15%로 따를 때만 뜻이 있다(다른 τ 줄은 참고)
    if (process.env.DETAIL && shelf === 'now' && tau === 0.15) detail.push(...[...b.by.entries()].map(([id, e]) => { const l = a.by.get(id)!; return `    ${e.name}: 값 ${e.first.toLocaleString()} → ${e.last.toLocaleString()}원(${e.sets}번) · 판매 ${l.bottles.toLocaleString()} → ${e.bottles.toLocaleString()}병 · 매출 ${eok(l.revenue)} → ${eok(e.revenue)}억`; }));
    console.log(`| ${shelf === 'now' ? '지금' : '평소'} | ±${Math.round(tau * 100)}% | ${a.gaps} / ${a.stocked} | ${a.churn} / ${a.churnPairs} | ${b.setPrice}번 · ${b.monthsTouched}달 | ${pass} | ${a.bottles.toLocaleString()} → ${b.bottles.toLocaleString()} | ${eok(a.contribution)} → ${eok(b.contribution)} | ${eok(a.cash)} → ${eok(b.cash)} | ${eok(a.netWorth)} → ${eok(b.netWorth)} | ${a.stock.toLocaleString()} → ${b.stock.toLocaleString()} |`);
  }
  if (ended.length) console.log(['  ⚠ 끝까지 못 간 갈래(끝 현금 · 순자산은 끝난 달의 값 — 「같은 달」로 견준다):', ...ended].join('\n'));
  if (detail.length) console.log(['  제품별(지금 진열 · ±15%):', ...detail].join('\n'));
  if (process.env.WHY) for (const tau of [0.05, 0.15]) {
    const w = why(s0, tau);
    const n = w.touches.length;
    console.log(`  손질의 폭 × 까닭 — 지금 진열 · ±${Math.round(tau * 100)}% · setPrice ${n}번 · 손댄 달 ${w.monthsTouched}달 (올림 ${w.touches.filter((x) => x.to > x.from).length} · 내림 ${w.touches.filter((x) => x.to < x.from).length} · 천장 ${w.touches.filter((x) => x.at === 'cap').length} · 바닥 ${w.touches.filter((x) => x.at === 'floor').length})`);
    console.log(`  | 까닭 | ${BINS.join(' | ')} | 합 |`);
    console.log(`  |---|${BINS.map(() => '---').join('|')}|---|`);
    for (const c of CAUSES) {
      const row = BINS.map((_, i) => w.touches.filter((x) => x.cause === c && binOf(x) === i).length);
      console.log(`  | ${c} | ${row.join(' | ')} | ${row.reduce((a, b) => a + b, 0)} |`);
    }
    console.log(`  | 합 | ${BINS.map((_, i) => w.touches.filter((x) => binOf(x) === i).length).join(' | ')} | ${n} |`);
    console.log(`  같은 달 안에서 되풀이(±${Math.round(tau * 100)}%) — 바퀴마다 고친 수: ${cascade(s0, tau).join(' → ')}`);
    { const f = followSettled(s0, tau); console.log(`  한 달 안에서 끝까지 맞추면(±${Math.round(tau * 100)}%) — 고친 제품-달 ${f.sets} · 손댄 달 ${f.months}달 · 끝 순자산 ${eok(f.netWorth)}억${f.ended != null ? ` (${f.ended}개월에 끝)` : ''}`); }
    if (process.env.WHY === '2') for (const x of w.touches) console.log(`    ${x.month}개월 ${x.name}: ${x.from.toLocaleString()} → ${x.to.toLocaleString()}원 (${x.to > x.from ? '+' : ''}${Math.round((x.to / x.from - 1) * 100)}%) · ${x.cause}${x.at ? ` · ${x.at === 'cap' ? '천장' : '바닥'}` : ''}`);
  }
}
