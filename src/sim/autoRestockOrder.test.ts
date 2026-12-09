// [결정 #492] 자동 납품(자동 병입)은 월 틱 4단계 안 — 원액 계약 뒤 · 대형 유통 납품 앞. 그달 자동 병입한 병이 그달 납품에 나간다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { advanceMonth } from './step';
import { autoRestockPlan } from './economics';
import { applyAction, emptyCaskOf, newScenarioGame } from './index';
import type { GameState, Product, RetailContract } from './types';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')).save)!;
const contract = (category: Product['category'], bottlesPerMonth: number): RetailContract => ({
  id: 'U-order', partner: '시험 유통', category, bottlesPerMonth, priceFactor: 0.8, termMonths: 24, paymentDelay: 2, penaltyPerBottle: 1000, startMonth: 0, monthsDone: 0, delivered: 0, shortfall: 0,
});
/** 이 범주는 한 제품만 남기고 재고 0 — 납품이 가져갈 병은 그달 자동 병입한 것뿐 */
const setup = () => {
  const s = load();
  const p = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
  for (const q of s.commerce.products) if (q.category === p.category) { q.stockBottles = 0; if (q.id !== p.id) delete q.autoRestock; }
  p.autoRestock = p.autoRestock ?? 2;
  s.commerce.retailContracts = [contract(p.category, 60)];
  s.commerce.retailOffers = [];
  return { s, p };
};

describe('[결정 #492] 자동 납품 → 대형 유통 납품 순서', () => {
  it('재고 0에서 그달 자동 병입한 병이 그달 납품에 나간다(전에는 납품이 먼저 돌아 0병 · 위약금)', () => {
    const { s, p } = setup();
    expect(autoRestockPlan(s, p)).toBeTruthy(); // 채울 원액이 있다
    const next = advanceMonth(s);
    const r = next.history.reports.at(-1)!;
    expect(r.notes.some((n) => n.startsWith(`자동 납품 「${p.name}」`))).toBe(true);
    const c = next.commerce.retailContracts.find((x) => x.id === 'U-order')!;
    expect(c.delivered).toBe(60);
    expect(c.shortfall).toBe(0);
    expect(r.notes.some((n) => n.startsWith('시험 유통 납품 부족'))).toBe(false);
    // 메모 순서도 틱 순서를 따른다 — 자동 납품 메모가 납품보다 앞
  });
  it('플래그십 후보 메모(#261)는 그대로 남는다 — 4단계로 옮겨도 자동 납품이 후보 통을 쓴 달에 메모', () => {
    let s: GameState = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 1, rules: 'legacy-v15' });
    s.month = 96; // 남은 84개월 — 60개월 이상 통이 후보. 가장 오래된 4통은 보호(#252), 다섯째(O5 61개월)는 자동 납품이 쓴다
    s.finance.cash = 1e10;
    s.inventory.casks = [];
    for (const [id, oak] of [['Y', 40], ['O', 70], ['O2', 66], ['O3', 64], ['O4', 62], ['O5', 61]] as const) {
      const c = emptyCaskOf(s, 'ex_bourbon_barrel'); c.id = id;
      c.contents = { id: `L${id}`, name: id, kind: 'malt', volumeL: 150, abv: 0.6, flavor: { cereal: 20 }, createdMonth: 0, oakMonths: oak, sourced: false, costPerLPA: 10_000, batchId: `B${id}` };
      s.inventory.casks.push(c);
    }
    const r0 = applyAction(s, { type: 'bottle', components: [{ source: 'cask', id: 'Y', liters: 150 }], options: { name: '시험 3년', targetAbv: 0.4, bottleMl: 700, chillFilter: false, packagingId: 'standard' } });
    expect(r0.error).toBeUndefined();
    s = r0.state;
    const p = s.commerce.products.find((x) => x.name === '시험 3년')!;
    s = applyAction(s, { type: 'setAutoRestock', productId: p.id, months: 2 }).state;
    s.commerce.products.find((x) => x.id === p.id)!.stockBottles = 0;
    const r = advanceMonth(s).history.reports.at(-1)!;
    expect(r.notes.some((n) => n.startsWith('자동 납품 「시험 3년」') && /\bO5\b/.test(n))).toBe(true);
    expect(r.notes.some((n) => /^플래그십 후보 1통에서 자동 납품이 원액을 썼다.*「시험 3년」/.test(n))).toBe(true);
  });
});
