// 11차 판 163개월(완료) 기록 MGT 분석 (docs/playtest/11/mgt.md 「163개월」) — 읽기 전용. 원본 세이브 · 게임 규칙 불변.
//   npx tsx scripts/experiments/mgt-p163.ts <163개월 기록.json> [what=bridge|retail|bids|tour|spec|still|raise] [72개월 기록.json(bridge의 봇 갈래)] [시드 수]
// bridge — PM 물음 1: 연차별 순자산 다리(Δ순자산 = 영업 현금 + 투자 현금 + 재무 현금 + 재고 · 설비 평가 변화)와 매출 구성(소주 · 위스키 병당 값 띠 · 관광 · 원액)을
//          사람 판(163개월 결산)과 72개월 세이브에서 돌린 흉내 봇 HD(3년 · 5년 출시 + 위스키 전부 정책 D — mgt-p11.ts와 같은 갈래, 시드 평균)로 나란히 본다.
// retail — PM 물음 5: 소매 처리 역량(케이스) 대비 판매 · 넘침 · 놓친 병 — 영업 전문가(123개월) 앞뒤
// bids  — PM 물음 4: IB 통 입찰 11건의 값 대 같은 원액을 병으로 팔았을 때의 순수입 어림(그해 위스키 실현 단가)
// tour  — PM 물음 5: 관광 매출 · 방문객 — VIP 라운지(117개월 발주 · 123 가동) 앞뒤
import { readFileSync } from 'node:fs';
import { advanceMonth, applyAction, migrateSave, type GameState } from '../../src/sim';
import { netWorth } from '../../src/sim/progress';
import { liquorTaxPerBottle, regionOf } from '../../src/sim/content/regions';
import type { Action } from '../../src/sim/actions';
import type { Cask, MonthReport } from '../../src/sim/types';

const file = process.argv[2];
if (!file) throw new Error('기록 파일 경로가 필요하다');
const what = process.argv[3] ?? 'bridge';
const raw = JSON.parse(readFileSync(file, 'utf8'));
const S = migrateSave(raw.save) as GameState;
const eok = (v: number) => (v / 1e8).toFixed(2);
const yearOf = (m: number) => Math.floor(m / 12) + 1; // 결산 달 m(0부터) → 연차
const WHISKY = new Set(['whisky', 'blended_whisky', 'grain_whisky']);

type Year = { nwEnd?: number; rev: number; soju: number; wLow: number; wMid: number; wHigh: number; spirit: number; tour: number; bulk: number; exp: number; op: number; inv: number; fin: number; wBottles: number; sojuBottles: number };
const blank = (): Year => ({ rev: 0, soju: 0, wLow: 0, wMid: 0, wHigh: 0, spirit: 0, tour: 0, bulk: 0, exp: 0, op: 0, inv: 0, fin: 0, wBottles: 0, sojuBottles: 0 });
/** 결산 기록 → 연차별 묶음. 제품 범주는 지금 제품 + 접은 제품 기록에서 */
function byYear(s: GameState, reports: MonthReport[]): Map<number, Year> {
  const cat = new Map<string, string>();
  for (const p of s.commerce.products) cat.set(p.id, p.category);
  for (const p of s.commerce.productArchive ?? []) if (!cat.has(p.id)) cat.set(p.id, p.category);
  const out = new Map<number, Year>();
  for (const r of reports) {
    const y = out.get(yearOf(r.month)) ?? blank();
    out.set(yearOf(r.month), y);
    y.rev += r.revenue;
    for (const x of r.sales) {
      const c = cat.get(x.productId) ?? '?';
      if (c === 'soju_distilled') { y.soju += x.revenue; y.sojuBottles += x.bottles; }
      else if (WHISKY.has(c)) {
        y.wBottles += x.bottles;
        const unit = x.bottles ? x.revenue / x.bottles : 0;
        if (unit >= 200_000) y.wHigh += x.revenue; else if (unit >= 100_000) y.wMid += x.revenue; else y.wLow += x.revenue;
      } else y.spirit += x.revenue;
    }
    y.tour += r.tourismRevenue ?? 0;
    y.bulk += r.bulkRevenue + (r.spotBulkRevenue ?? 0);
    y.exp += Object.values(r.expenses).reduce((a, b) => a + b, 0);
    y.op += r.operatingCash ?? 0; y.inv += r.investingCash ?? 0; y.fin += r.financingCash ?? 0;
    if (r.netWorth != null) y.nwEnd = r.netWorth;
  }
  return out;
}

if (what === 'bridge') {
  const human = byYear(S, S.history.reports);
  console.log(`# 연차별 순자산 다리 — 사람(${file.split('/').at(-1)})\n`);
  console.log('| 연차 | 연말 순자산 | Δ순자산 | 영업 현금 | 투자 현금 | 재무 현금 | 재고 · 설비 평가 변화 | 제품 매출 | 소주 | 위스키 <10만 | 10 ~ 20만 | ≥20만 | 뉴메이크 등 | 관광 | 위스키 병 | 소주 병 |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  let prev: number | undefined;
  for (const [y, v] of [...human].sort((a, b) => a[0] - b[0])) {
    const d = prev != null && v.nwEnd != null ? v.nwEnd - prev : NaN;
    const stock = d - (v.op + v.inv + v.fin);
    if (prev != null) console.log(`| ${y} | ${eok(v.nwEnd ?? NaN)} | ${eok(d)} | ${eok(v.op)} | ${eok(v.inv)} | ${eok(v.fin)} | ${eok(stock)} | ${eok(v.rev)} | ${eok(v.soju)} | ${eok(v.wLow)} | ${eok(v.wMid)} | ${eok(v.wHigh)} | ${eok(v.spirit)} | ${eok(v.tour)} | ${v.wBottles.toLocaleString()} | ${v.sojuBottles.toLocaleString()} |`);
    prev = v.nwEnd;
  }
  const f72 = process.argv[4];
  const N = Number(process.argv[5] ?? 10);
  if (f72) {
    const raw72 = JSON.parse(readFileSync(f72, 'utf8'));
    const act = (s: GameState, a: Action): GameState => { const r = applyAction(s, a); if (r.error) throw new Error(`${a.type}: ${r.error}`); return r.state; };
    const parts = (s: GameState, ids: string[]) => ids.map((id) => s.inventory.casks.find((c) => c.id === id)).filter((c): c is Cask => !!c?.contents && !c.contaminationKnown).map((c) => ({ source: 'cask' as const, id: c.id, liters: c.contents!.volumeL }));
    const sum = new Map<number, Year & { n: number; nw: number }>();
    for (let k = 0; k < N; k++) {
      let s = migrateSave(structuredClone(raw72.save)) as GameState;
      s.seed = (raw72.save.seed as number) + k * 7919; // mgt-p11.ts와 같은 시드 갈래
      s = act(s, { type: 'tagCasks', caskIds: ['K60', 'K64', 'K78', 'K191', 'K277', 'K279', 'K281'], add: ['flagship_reserve'] });
      for (const [name, casks, minMonths, packagingId] of [['김포 싱글몰트 3년', ['K319', 'K320', 'K363', 'K326'], 36, 'standard'], ['김포 싱글몰트 5년', ['K10', 'K15', 'K16', 'K18', 'K19'], 60, 'premium']] as const) {
        const before = new Set(s.commerce.products.map((p) => p.id));
        s = act(s, { type: 'bottle', components: parts(s, [...casks]), options: { name, targetAbv: 0.46, bottleMl: 700, chillFilter: false, packagingId } });
        const p = s.commerce.products.find((x) => !before.has(x.id))!;
        s = act(s, { type: 'setAutoRestock', productId: p.id, months: 2, minMonths });
      }
      for (const p of s.commerce.products.filter((x) => !x.dutyFreeOnly && WHISKY.has(x.category))) s = act(s, { type: 'setPricePolicy', productId: p.id, mode: 'drain' });
      const from = s.month;
      while (s.month < 163 && s.status === 'running') s = advanceMonth(s);
      const ys = byYear(s, s.history.reports.filter((r) => r.month >= from));
      for (const [y, v] of ys) {
        const t = sum.get(y) ?? { ...blank(), n: 0, nw: 0 };
        sum.set(y, t);
        for (const key of Object.keys(blank()) as (keyof Year)[]) if (key !== 'nwEnd') (t[key] as number) += v[key] as number;
        t.nw += v.nwEnd ?? 0; t.n++;
      }
    }
    console.log(`\n# 흉내 봇 HD(72개월 세이브 · 3년 · 5년 출시 + 위스키 전부 D · ${N}시드 평균)\n`);
    console.log('| 연차 | 연말 순자산 | 제품 매출 | 소주 | 위스키 <10만 | 10 ~ 20만 | ≥20만 | 뉴메이크 등 | 관광 | 지출 | 영업 현금 | 위스키 병 | 소주 병 |');
    console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const [y, t] of [...sum].sort((a, b) => a[0] - b[0])) {
      const m = (x: number) => eok(x / t.n);
      console.log(`| ${y} | ${m(t.nw)} | ${m(t.rev)} | ${m(t.soju)} | ${m(t.wLow)} | ${m(t.wMid)} | ${m(t.wHigh)} | ${m(t.spirit)} | ${m(t.tour)} | ${m(t.exp)} | ${m(t.op)} | ${Math.round(t.wBottles / t.n).toLocaleString()} | ${Math.round(t.sojuBottles / t.n).toLocaleString()} |`);
    }
  }
}

if (what === 'retail') {
  console.log('# 소매 처리 역량(케이스/월) · 판매 · 넘침 · 놓친 병 — 연차별\n');
  console.log('| 연차 | 역량(평균) | 판매 케이스(평균) | 역량 찬 달 | 넘친 케이스 합 | 놓친 병 합 | 품절 수요 병(stockoutDemand) |');
  console.log('|---|---|---|---|---|---|---|');
  const g = new Map<number, MonthReport[]>();
  for (const r of S.history.reports) { const y = yearOf(r.month); g.set(y, [...(g.get(y) ?? []), r]); }
  for (const [y, rs] of [...g].sort((a, b) => a[0] - b[0])) {
    const cap = rs.map((r) => r.retailCapacityCases ?? 0), sold = rs.map((r) => r.retailSoldCases ?? 0);
    const full = rs.filter((r) => (r.retailCapacityCases ?? 0) > 0 && (r.retailSoldCases ?? 0) >= (r.retailCapacityCases ?? 0) - 0.5).length;
    console.log(`| ${y} | ${(cap.reduce((a, b) => a + b, 0) / rs.length).toFixed(0)} | ${(sold.reduce((a, b) => a + b, 0) / rs.length).toFixed(0)} | ${full}/${rs.length} | ${rs.reduce((a, r) => a + (r.overflowCases ?? 0), 0).toFixed(0)} | ${rs.reduce((a, r) => a + (r.lostSalesBottles ?? 0), 0).toLocaleString()} | ${rs.reduce((a, r) => a + (r.stockoutDemand ?? []).reduce((q, x) => q + x.bottles, 0), 0).toLocaleString()} |`);
  }
}

if (what === 'tour') {
  console.log('# 관광 매출 · 방문객 — 연차별(VIP 라운지 117 발주 · 123 가동)\n');
  console.log('| 연차 | 관광 매출 | 방문객 | 1인 매출 | 유지비(maintenance) 합 |');
  console.log('|---|---|---|---|---|');
  const g = new Map<number, MonthReport[]>();
  for (const r of S.history.reports) { const y = yearOf(r.month); g.set(y, [...(g.get(y) ?? []), r]); }
  for (const [y, rs] of [...g].sort((a, b) => a[0] - b[0])) {
    const t = rs.reduce((a, r) => a + (r.tourismRevenue ?? 0), 0), v = rs.reduce((a, r) => a + (r.visitors ?? 0), 0);
    console.log(`| ${y} | ${eok(t)} | ${v.toLocaleString()} | ${v ? Math.round(t / v).toLocaleString() : '—'} | ${eok(rs.reduce((a, r) => a + (r.expenses.maintenance ?? 0), 0))} |`);
  }
}

if (what === 'bids') {
  // 그해 위스키 실현 순수입 = 매출(세전 출고가 — 주세는 소비자가에 얹혀 그대로 내므로 비용이 아니다, sales.ts) − 유통비(매출 비례 몫) − 병당 원가(제품 unitCost) — LPA당 `[추정]`.
  // 주세 열은 참고(소비자가에 얹힌 몫)
  const g = new Map<number, { rev: number; tax: number; dist: number; cost: number; lpa: number }>();
  const meta = new Map<string, { category: string; abv: number; bottleMl: number; unitCost: number }>();
  for (const p of S.commerce.products) meta.set(p.id, p);
  const region = regionOf(S);
  for (const r of S.history.reports) {
    const y = yearOf(r.month); const t = g.get(y) ?? { rev: 0, tax: 0, dist: 0, cost: 0, lpa: 0 }; g.set(y, t);
    for (const x of r.sales) {
      const p = meta.get(x.productId);
      if (!p || !WHISKY.has(p.category) || !x.bottles) continue;
      t.rev += x.revenue;
      t.tax += x.bottles * liquorTaxPerBottle(region, x.revenue / x.bottles, p.bottleMl, p.abv);
      t.dist += r.revenue ? (r.expenses.distribution ?? 0) * (x.revenue / r.revenue) : 0;
      t.cost += x.bottles * p.unitCost;
      t.lpa += x.bottles * (p.bottleMl / 1000) * p.abv;
    }
  }
  console.log('# IB 통 입찰 11건 — 값 대 병으로 팔았을 때 어림(지금 진열 위스키 제품의 판매만 — 접은 제품은 원가를 몰라 뺀다)\n');
  console.log('| 연차 | 위스키 매출 | (주세 — 비용 아님) | 유통 몫 | 병당 원가 합 | 팔린 LPA | 순수입/LPA | 700ml 46% 병 환산 매출 |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const [y, t] of [...g].sort((a, b) => a[0] - b[0])) if (y >= 9 && t.lpa) console.log(`| ${y} | ${eok(t.rev)} | ${eok(t.tax)} | ${eok(t.dist)} | ${eok(t.cost)} | ${t.lpa.toFixed(0)} | ${Math.round((t.rev - t.dist - t.cost) / t.lpa).toLocaleString()} | ${Math.round(t.rev / (t.lpa / 0.322)).toLocaleString()} |`);
  const bids = S.history.reports.flatMap((r) => r.notes.filter((n) => n.startsWith('IB 입찰 제안')).map((n) => ({ m: r.month, n })));
  console.log('\n| 달 | 통 | 숙성 | 입찰가 | 지금 그 통 |');
  console.log('|---|---|---|---|---|');
  for (const b of bids) {
    const id = /통 (K\d+)/.exec(b.n)?.[1] ?? '?';
    const c = S.inventory.casks.find((x) => x.id === id);
    console.log(`| ${b.m} | ${id} | ${/숙성 ([^)]+)\)/.exec(b.n)?.[1]} | ${/를 ([\d,]+)원/.exec(b.n)?.[1]} | ${c?.contents ? `${c.contents.volumeL.toFixed(0)}L · ${(c.contents.abv * 100).toFixed(1)}% · ${(c.contents.volumeL * c.contents.abv).toFixed(1)} LPA` : '비었음(병입 · 판매)'} |`);
  }
  console.log(`\n- 지금 순자산 ${eok(netWorth(S))}억`);
}

// spec — PM 물음 5: 영업 전문가(신수아 · 123개월)의 값 — 163개월 세이브에서 그 사람을 뺀 갈래(급여도 빠짐) 대 그대로, 같은 시드 짝으로 12개월.
//        사람 손 가격은 그대로라 「같은 값에서 더 팔린 병」만 본다(값을 올려 받을 몫은 빠진다 — 아래 coverage로 따로 본다)
if (what === 'spec') {
  const { coverage } = await import('../../src/sim/market');
  const { retailCapacityCases } = await import('../../src/sim/retail');
  const N = Number(process.argv[4] ?? 10);
  const id = S.hr.staff.find((x) => x.role === 'sales' && x.hiredMonth > 0)?.id;
  if (!id) throw new Error('영업 전문가가 없다');
  const strip = (s: GameState) => { const g = structuredClone(s); g.hr.staff = g.hr.staff.filter((x) => x.id !== id); return g; };
  console.log(`# 영업 전문가 값 — ${S.month}개월 세이브 · 커버리지 ${coverage(S).toFixed(3)} → 빼면 ${coverage(strip(S)).toFixed(3)} · 소매 역량 ${retailCapacityCases(S)} → ${retailCapacityCases(strip(S))}케이스\n`);
  console.log('| 시드 | 12개월 매출 그대로 | 빼면 | 순자산 차(그대로 − 빼면) | 판매 병 그대로 | 빼면 |');
  console.log('|---|---|---|---|---|---|');
  const d: number[] = [];
  for (let k = 0; k < N; k++) {
    const run = (g: GameState) => { let s = structuredClone(g); s.seed = S.seed + k * 7919; const nw0 = netWorth(s); let rev = 0, b = 0; for (let m = 0; m < 12; m++) { s = advanceMonth(s); const r = s.history.reports.at(-1)!; rev += r.revenue; b += r.sales.reduce((q, x) => q + x.bottles, 0); } return { rev, b, dNw: netWorth(s) - nw0 }; };
    const a = run(S), z = run(strip(S));
    d.push(a.dNw - z.dNw);
    console.log(`| ${k} | ${eok(a.rev)} | ${eok(z.rev)} | ${eok(a.dNw - z.dNw)} | ${a.b.toLocaleString()} | ${z.b.toLocaleString()} |`);
  }
  console.log(`\n- 순자산 차 평균 ${eok(d.reduce((x, y) => x + y, 0) / N)}억 / 12개월`);
}

// still — [결정 #463] R1: 11차 163개월 세이브에 「사고 24달」. 레시피는 증류기에 묶여 있고(`Recipe.stillId`) 증류기 1대 = 월 20회 가동(몰트 · 그레인 2회, 소주 1회),
//         디스틸러 1명 = 20 + 공정/5회, 발효조는 배치마다 발효 일수 + 2일을 잡는다. 세이브의 지시는 8회(소주 2 · 몰트 1 + 1 · 그레인 1) = 1대의 40%
//         (가) 그대로 (나) 지시 × 2(16회 — 발효조만 모자란 만큼 산다, 증류기 그대로) (다) 증류기 1기 + 발효조 — 오기 전에는 (나)와 같고, 가동된 달 레시피를 새 증류기 것으로 베껴(`saveRecipe`) 두 대가 × 2씩(32회)
//         사람 행동은 그 밖에 없다(자동 통입 · 자동 납품 · 가격은 세이브 설정 그대로). 같은 시드 짝. 잠금(`facility:pot_onion_1000`)은 실험에서만 푼다
if (what === 'still') {
  const N = Number(process.argv[4] ?? 10);
  const MONTHS = Number(process.argv[5] ?? 24);
  const { orderPlan } = await import('../../src/sim/production');
  const act = (s: GameState, a: Action): GameState => { const r = applyAction(s, a); if (r.error) throw new Error(`${a.type}: ${r.error}`); return r.state; };
  const orders0 = S.production.orders.map((o) => ({ ...o }));
  const scale = (s: GameState, k: number) => orders0.reduce((g, o) => act(g, { type: 'setOrder', recipeId: o.recipeId, batchesPerMonth: o.batchesPerMonth * k }), s);
  const runsOf = (s: GameState, id: string) => s.production.recipes.find((r) => r.id === id)?.runs ?? 0;
  /** [지시 가동 수, 되는 가동 수, 막힌 까닭] — allReady면 주문해 둔 설비가 다 들어온 것으로 */
  const plan = (s: GameState, allReady = false) => {
    const v = allReady ? { ...s, production: { ...s.production, equipment: s.production.equipment.map((e) => ({ ...e, readyMonth: Math.min(e.readyMonth, s.month) })) } } : s;
    const rows = orderPlan(v, { steady: true });
    return { ordered: rows.reduce((a, x) => a + x.ordered * runsOf(s, x.recipeId), 0), feasible: rows.reduce((a, x) => a + x.feasible * runsOf(s, x.recipeId), 0), blockers: [...new Set(rows.flatMap((x) => (x.blocker ? [x.blocker] : [])))] };
  };
  const fermenters = (s: GameState) => { let n = 0; while (n < 12 && plan(s, true).blockers.includes('발효조 부족')) { s = act(s, { type: 'buyEquipment', catalogId: 'ferm_steel_2000' }); n++; } return { s, n }; };
  const kindOfProduct = (s: GameState, id: string) => s.commerce.products.find((x) => x.id === id)?.category ?? '?';
  const p0 = plan(S);
  console.log(`# 11차 ${S.month}개월 세이브에 「사고 ${MONTHS}달」 (${N}시드 짝) — 지금 지시 ${p0.ordered}회 가동/월(되는 것 ${p0.feasible}) · 현금 ${eok(S.finance.cash)}억\n`);
  type R = { dNw: number; rev: number; lpa: number; outSoju: number; outWhisky: number; filled: number; feasible: number; ordered: number; blockers: string; spent: number; ferms: number; cash: number };
  const run = (k: number, mode: 'asis' | 'orders' | 'still'): R => {
    let s = structuredClone(S); s.seed = S.seed + k * 7919;
    const nw0 = netWorth(s);
    let ferms = 0, stillId: string | undefined;
    if (mode !== 'asis') { s = scale(s, 2); const f = fermenters(s); s = f.s; ferms += f.n; }
    if (mode === 'still') {
      s = { ...s, scenario: { ...s.scenario!, locked: s.scenario!.locked.filter((x) => x !== 'facility:pot_onion_1000') } };
      const before = new Set(s.production.equipment.map((e) => e.id));
      s = act(s, { type: 'buyEquipment', catalogId: 'pot_onion_1000' });
      stillId = s.production.equipment.find((e) => !before.has(e.id))!.id;
    }
    let rev = 0, lpa = 0, outSoju = 0, outWhisky = 0, twinned = false;
    for (let m = 0; m < MONTHS; m++) {
      if (stillId && !twinned && s.production.equipment.find((e) => e.id === stillId)!.readyMonth <= s.month) {
        for (const o of [...s.production.orders]) {
          const r = s.production.recipes.find((x) => x.id === o.recipeId)!;
          const have = new Set(s.production.recipes.map((x) => x.id));
          const { id: _id, ...copy } = structuredClone(r);
          s = act(s, { type: 'saveRecipe', recipe: { ...copy, name: `${r.name} 2호`, stillId } });
          s = act(s, { type: 'setOrder', recipeId: s.production.recipes.find((x) => !have.has(x.id))!.id, batchesPerMonth: o.batchesPerMonth });
        }
        const f = fermenters(s); s = f.s; ferms += f.n; twinned = true;
      }
      s = advanceMonth(s);
      const r = s.history.reports.at(-1)!;
      rev += r.revenue; lpa += r.production.reduce((a, x) => a + x.lpa, 0);
      for (const x of r.stockoutDemand ?? []) { if (kindOfProduct(s, x.productId) === 'soju_distilled') outSoju += x.bottles; else outWhisky += x.bottles; }
    }
    const pe = plan(s);
    return { dNw: netWorth(s) - nw0, rev, lpa, outSoju, outWhisky, filled: s.inventory.casks.filter((c) => c.contents && !c.owner).length, feasible: pe.feasible, ordered: pe.ordered, blockers: pe.blockers.join(' · '), spent: (stillId ? 300_000_000 : 0) + ferms * 40_000_000, ferms, cash: s.finance.cash };
  };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log('| 갈래 | 산 값(증류기 3억 + 발효조 4천만씩) | 발효조 산 수 | 끝 달 가동(되는 것 / 지시) | 막힌 까닭(끝 달) | 생산 LPA 합 | 매출 합 | 순자산 변화 | 그대로 대비 | 끝 현금 | 품절 수요 병(소주 / 위스키) | 채운 통(끝 달) |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
  const base = Array.from({ length: N }, (_, k) => run(k, 'asis'));
  for (const [label, mode] of [['(가) 그대로', 'asis'], ['(나) 지시 × 2 — 증류기 그대로', 'orders'], ['(다) 증류기 1기 — 두 대가 × 2씩', 'still']] as const) {
    const rs = mode === 'asis' ? base : Array.from({ length: N }, (_, k) => run(k, mode));
    const m = (f: (r: R) => number) => mean(rs.map(f));
    console.log(`| ${label} | ${eok(m((r) => r.spent))} | ${m((r) => r.ferms).toFixed(1)} | ${m((r) => r.feasible).toFixed(0)} / ${m((r) => r.ordered).toFixed(0)} | ${[...new Set(rs.map((r) => r.blockers).filter(Boolean))].join(' / ') || '—'} | ${Math.round(m((r) => r.lpa)).toLocaleString()} | ${eok(m((r) => r.rev))} | ${eok(m((r) => r.dNw))} | ${eok(mean(rs.map((r, i) => r.dNw - base[i]!.dNw)))} | ${eok(m((r) => r.cash))} | ${Math.round(m((r) => r.outSoju)).toLocaleString()} / ${Math.round(m((r) => r.outWhisky)).toLocaleString()} | ${m((r) => r.filled).toFixed(0)} |`);
  }
}

// raise — PM 물음(2026-12-07): 「사람이 왜 생산 지시를 안 올렸나 — 올리면 무엇이 막나」. 아무 세이브에나 돈다(72 · 163 · 10차 70).
//         (가) 그대로 — 통만 모자란 만큼 산다(사람이 하던 일) (나) 지시 × 2 — 아무것도 사지 않는다(막히는 것을 본다) (다) 지시 × 2 + 막는 것을 산다(발효조 · 통 · 칸이 없으면 랙)
//         자동 통입이 꺼진 세이브(10차)는 세 갈래 모두 매달 자동 통입을 켠다(안 켜면 원액이 탱크에만 쌓여 비교가 안 된다). 그 밖의 설정 · 가격은 세이브 그대로
//         반기마다: 가동(되는 것 / 지시) · 막힌 까닭 · 탱크에 남은 위스키 원액 · 빈 통 · 숙성고 빈 칸 · 현금 · 소주 / 위스키 판매 · 품절 수요
if (what === 'raise') {
  const N = Number(process.argv[4] ?? 10);
  const MONTHS = Number(process.argv[5] ?? 24);
  const { orderPlan } = await import('../../src/sim/production');
  const { warehouseCapacity } = await import('../../src/sim/util');
  const { autoFillPreview } = await import('../../src/sim/autoFill');
  const tryAct = (s: GameState, a: Action): GameState => { const r = applyAction(s, a); return r.error ? s : r.state; };
  const runsOf = (s: GameState, id: string) => s.production.recipes.find((r) => r.id === id)?.runs ?? 0;
  const plan = (s: GameState, allReady = false) => {
    const v = allReady ? { ...s, production: { ...s.production, equipment: s.production.equipment.map((e) => ({ ...e, readyMonth: Math.min(e.readyMonth, s.month) })) } } : s;
    const rows = orderPlan(v, { steady: true });
    return { ordered: rows.reduce((a, x) => a + x.ordered * runsOf(s, x.recipeId), 0), feasible: rows.reduce((a, x) => a + x.feasible * runsOf(s, x.recipeId), 0), blockers: [...new Set(rows.flatMap((x) => (x.blocker ? [x.blocker] : [])))] };
  };
  const cat = (s: GameState, id: string) => s.commerce.products.find((x) => x.id === id)?.category;
  const tankWhisky = (s: GameState) => s.inventory.lots.filter((l) => l.kind === 'malt' || l.kind === 'grain').reduce((a, l) => a + l.volumeL * l.abv, 0);
  const emptyCasks = (s: GameState) => s.inventory.casks.filter((c) => !c.contents && !c.owner).length;
  const HALF = 6, B = Math.ceil(MONTHS / HALF);
  type Bucket = { feasible: number; ordered: number; blockers: Record<string, number>; tank: number; empty: number; free: number; cash: number; soju: number; sojuOut: number; whisky: number; whiskyOut: number; rev: number; n: number };
  type R = { buckets: Bucket[]; dNw: number; rev: number; cashEnd: number; cashMin: number; bought: Record<string, number>; filled: number; lpa: number };
  const run = (k: number, mode: 'asis' | 'x2' | 'x2buy'): R => {
    let s = structuredClone(S); s.seed = S.seed + k * 7919;
    if (!s.inventory.autoFill) s = tryAct(s, { type: 'setAutoFill', settings: { everyMonths: 1 } });
    const nw0 = netWorth(s);
    const bought: Record<string, number> = {};
    const buy = (id: string) => { const r = applyAction(s, { type: 'buyEquipment', catalogId: id }); if (r.error) return false; s = r.state; bought[id] = (bought[id] ?? 0) + 1; return true; };
    if (mode !== 'asis') for (const o of S.production.orders) s = tryAct(s, { type: 'setOrder', recipeId: o.recipeId, batchesPerMonth: o.batchesPerMonth * 2 });
    const buckets: Bucket[] = Array.from({ length: B }, () => ({ feasible: 0, ordered: 0, blockers: {}, tank: 0, empty: 0, free: 0, cash: 0, soju: 0, sojuOut: 0, whisky: 0, whiskyOut: 0, rev: 0, n: 0 }));
    let rev = 0, lpa = 0, cashMin = s.finance.cash, rackUntil = 0;
    for (let m = 0; m < MONTHS; m++) {
      if (mode === 'x2buy') for (let i = 0; i < 12 && plan(s, true).blockers.includes('발효조 부족'); i++) if (!buy('ferm_steel_2000')) break;
      if (mode !== 'x2') { // 자동 통입이 다 못 넣는 원액(`autoFillPreview().leftL`)만큼 버번 배럴을 산다(200L · 통입 도수로 묽히면 부피 약 × 1.25) — 칸이 없으면 랙부터
        const left = autoFillPreview(s, s.inventory.autoFill!).leftL;
        const need = left > 100 ? Math.ceil((left * 1.25) / 200) : 0;
        if (need > 0) {
          if (warehouseCapacity(s) - s.inventory.casks.length < need && m >= rackUntil && buy('warehouse_rack_100')) rackUntil = m + 6; // 랙은 납기가 있다 — 반년에 하나만
          const r = applyAction(s, { type: 'buySpotCasks', caskType: 'ex_bourbon_barrel', qty: need }); if (!r.error) { s = r.state; bought.casks = (bought.casks ?? 0) + need; }
        }
      }
      const p = plan(s);
      s = advanceMonth(s);
      const r = s.history.reports.at(-1)!;
      const b = buckets[Math.floor(m / HALF)]!;
      b.n++; b.feasible += p.feasible; b.ordered += p.ordered; for (const x of p.blockers) b.blockers[x] = (b.blockers[x] ?? 0) + 1;
      b.tank += tankWhisky(s); b.empty += emptyCasks(s); b.free += warehouseCapacity(s) - s.inventory.casks.length; b.cash += s.finance.cash; b.rev += r.revenue;
      for (const x of r.sales) { if (cat(s, x.productId) === 'soju_distilled') b.soju += x.bottles; else b.whisky += x.bottles; }
      for (const x of r.stockoutDemand ?? []) { if (cat(s, x.productId) === 'soju_distilled') b.sojuOut += x.bottles; else b.whiskyOut += x.bottles; }
      rev += r.revenue; lpa += r.production.reduce((a, x) => a + x.lpa, 0); cashMin = Math.min(cashMin, s.finance.cash);
    }
    return { buckets, dNw: netWorth(s) - nw0, rev, cashEnd: s.finance.cash, cashMin, bought, filled: s.inventory.casks.filter((c) => c.contents && !c.owner).length, lpa };
  };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const p0 = plan(S);
  console.log(`# ${S.month}개월 세이브에서 생산 지시를 올리면 (${N}시드 짝 × ${MONTHS}개월) — 지금 가동 ${p0.feasible} / 지시 ${p0.ordered}회(증류기 1대 = 20회) · 빈 통 ${emptyCasks(S)} · 숙성고 빈 칸 ${warehouseCapacity(S) - S.inventory.casks.length} · 현금 ${eok(S.finance.cash)}억 · 자동 통입 ${S.inventory.autoFill ? `세이브 설정(${S.inventory.autoFill.everyMonths ?? 1}개월마다)` : '꺼짐 → 실험에서 매달로 켬'}\n`);
  const all = { asis: Array.from({ length: N }, (_, k) => run(k, 'asis')), x2: Array.from({ length: N }, (_, k) => run(k, 'x2')), x2buy: Array.from({ length: N }, (_, k) => run(k, 'x2buy')) };
  const LBL = { asis: '(가) 그대로 — 통만 모자란 만큼 삼', x2: '(나) 지시 × 2 — 아무것도 안 삼', x2buy: '(다) 지시 × 2 + 막는 것(발효조 · 통 · 칸)을 삼' } as const;
  console.log('| 갈래 | 생산 LPA 합 | 매출 합 | 순자산 변화 | 그대로 대비 | 끝 현금 | 최저 현금 | 채운 통(끝) | 산 것(평균) |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  for (const mode of ['asis', 'x2', 'x2buy'] as const) {
    const rs = all[mode];
    const keys = [...new Set(rs.flatMap((r) => Object.keys(r.bought)))];
    console.log(`| ${LBL[mode]} | ${Math.round(mean(rs.map((r) => r.lpa))).toLocaleString()} | ${eok(mean(rs.map((r) => r.rev)))} | ${eok(mean(rs.map((r) => r.dNw)))} | ${eok(mean(rs.map((r, i) => r.dNw - all.asis[i]!.dNw)))} | ${eok(mean(rs.map((r) => r.cashEnd)))} | ${eok(mean(rs.map((r) => r.cashMin)))} | ${mean(rs.map((r) => r.filled)).toFixed(0)} | ${keys.map((k) => `${k} ${mean(rs.map((r) => r.bought[k] ?? 0)).toFixed(1)}`).join(' · ') || '—'} |`);
  }
  for (const mode of ['asis', 'x2', 'x2buy'] as const) {
    console.log(`\n**${LBL[mode]}** — 반기 평균(달 평균값 · 판매 · 품절은 월 병 수)\n`);
    console.log('| 달 | 가동(되는 것 / 지시) | 막힌 까닭(걸린 달 비율) | 탱크에 남은 위스키 원액 LPA | 빈 통 | 숙성고 빈 칸 | 현금(억) | 소주 판매 · 품절 | 위스키 판매 · 품절 | 매출(월 · 억) |');
    console.log('|---|---|---|---|---|---|---|---|---|---|');
    for (let i = 0; i < B; i++) {
      const bs = all[mode].map((r) => r.buckets[i]!);
      const m = (f: (b: Bucket) => number) => mean(bs.map((b) => f(b) / b.n));
      const bl: Record<string, number> = {}; for (const b of bs) for (const [x, n] of Object.entries(b.blockers)) bl[x] = (bl[x] ?? 0) + n / b.n / bs.length;
      console.log(`| ${S.month + i * HALF + 1} ~ ${S.month + Math.min(MONTHS, (i + 1) * HALF)} | ${m((b) => b.feasible).toFixed(1)} / ${m((b) => b.ordered).toFixed(0)} | ${Object.entries(bl).map(([x, n]) => `${x} ${(n * 100).toFixed(0)}%`).join(' · ') || '—'} | ${Math.round(m((b) => b.tank)).toLocaleString()} | ${m((b) => b.empty).toFixed(0)} | ${m((b) => b.free).toFixed(0)} | ${eok(m((b) => b.cash))} | ${Math.round(m((b) => b.soju)).toLocaleString()} · ${Math.round(m((b) => b.sojuOut)).toLocaleString()} | ${Math.round(m((b) => b.whisky)).toLocaleString()} · ${Math.round(m((b) => b.whiskyOut)).toLocaleString()} | ${eok(m((b) => b.rev))} |`);
    }
  }
}
