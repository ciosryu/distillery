// 오너 1판 85개월 세이브 — 제품별 값 · 기준가 · 수요 · 자동 납품 목표 · 예비 통 · 고정비(MKT 대조 · mkt.md §1). 읽기 전용
// 실행: npx tsx docs/playtest/final/owner-1/owner1.ts docs/playtest/final/owner-1/distillery-mvp-standard-y8m2-202612140225.json
import { readFileSync } from 'node:fs';
import { migrateSave } from '../../../../src/sim/migrate';
import { currentSuggested, productMonthlyPace, autoRestockTarget, autoRestockFloor, autoRestockSources } from '../../../../src/sim/economics';
import { domesticDemands } from '../../../../src/sim/market';
import { calendar } from '../../../../src/sim';
const s = migrateSave(JSON.parse(readFileSync(process.argv[2]!, 'utf8')).save)!;
const moy = calendar(s).monthOfYear;
const dd = domesticDemands(s, moy);
let lpaByKind: Record<string, number> = {};
for (const p of s.commerce.products) {
  const sug = currentSuggested(s, p);
  const pace = productMonthlyPace(s, p, moy);
  const lpa = (p.bottleMl / 1000) * p.abv;
  const src = autoRestockSources(s, p, {}).map((x) => `${x.comp.source}:${x.lot.kind}`);
  console.log(p.name.padEnd(14), p.category.padEnd(15), 'price', p.price, 'sug', Math.round(sug), 'x', (p.price / sug).toFixed(2), 'dem', Math.round(dd.get(p.id)?.demandBottles ?? 0), 'pace', Math.round(pace), 'target', autoRestockTarget(s, p, moy), 'floor', autoRestockFloor(s, p), 'LPA/mo', Math.round(pace * lpa), 'ml', p.bottleMl, 'abv', p.abv, 'src', [...new Set(src)].join(','));
}
import { reserveCaskIds } from '../../../../src/sim/tags';
import { campaignMinOakMonths } from '../../../../src/sim/rules';
import { monthlyFixedCost } from '../../../../src/sim/loans';
console.log('reserve', [...reserveCaskIds(s)], 'minOak', campaignMinOakMonths(s), 'fixed/mo', Math.round(monthlyFixedCost(s)));
for (const p of s.commerce.products) console.log(p.name, 'unitCost', Math.round(p.unitCost), 'price', p.price);
console.log('loans', s.finance.loans.map((l: any) => [l.principal ?? l.amount, l.rate, l.monthsLeft ?? l.termMonths, l.payment]));
const last = s.history.reports.slice(-12); console.log('12mo rev', last.reduce((t, r) => t + Object.values(r.revenue as any).reduce((a: number, b: any) => a + (b as number), 0 as number), 0), 'exp', last.reduce((t, r) => t + Object.values(r.expenses as any).reduce((a: number, b: any) => a + (b as number), 0 as number), 0));
const e: Record<string, number> = {}; for (const r of last) for (const [k, v] of Object.entries(r.expenses)) e[k] = (e[k] ?? 0) + (v as number);
console.log(Object.entries(e).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / 1e8).toFixed(2)}`).join(' | '));
const rv: Record<string, number> = {}; for (const r of last) for (const [k, v] of Object.entries(r.revenue)) rv[k] = (rv[k] ?? 0) + (v as number);
console.log(Object.entries(rv).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / 1e8).toFixed(2)}`).join(' | '));
