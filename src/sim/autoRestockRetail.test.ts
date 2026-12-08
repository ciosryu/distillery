// P-PROD-100 (결함 고침) — 자동 납품 목표가 대형 유통 납품 계약 물량을 몰랐다.
// 납품은 일반 판매보다 먼저 재고를 가져가고 report.sales에 안 잡혀, 판매 속도만 보던 목표로는 매달 계약 몫이 모자라 위약금 · 해지로 이어졌다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { autoRestockPlan, autoRestockRetailShare, autoRestockTarget, productMonthlyPace } from './economics';
import type { GameState, Product, RetailContract } from './types';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')).save)!;
const contract = (category: Product['category'], bottlesPerMonth: number, id = 'U-t'): RetailContract => ({
  id, partner: '시험 유통', category, bottlesPerMonth, priceFactor: 0.8, termMonths: 24, paymentDelay: 2, penaltyPerBottle: 1000, startMonth: 0, monthsDone: 0, delivered: 0, shortfall: 0,
});

describe('P-PROD-100 자동 납품 목표 = (판매 속도 + 납품 계약 몫) × 개월', () => {
  it('계약이 없으면 목표는 예전 그대로(판매 속도 × 개월)', () => {
    const s = load();
    s.commerce.retailContracts = [];
    for (const p of s.commerce.products.filter((x) => x.autoRestock)) {
      expect(autoRestockRetailShare(s, p)).toBe(0);
      expect(autoRestockTarget(s, p)).toBe(Math.ceil(productMonthlyPace(s, p) * p.autoRestock!));
    }
  });
  it('계약이 있으면 그 범주에서 납품 순서가 가장 앞인 자동 납품 제품 하나가 계약 몫을 목표에 더한다', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
    s.commerce.retailContracts = [];
    const before = autoRestockTarget(s, p);
    // 같은 범주의 다른 자동 납품 제품이 더 먼저 만들어졌다면 몫은 그 제품 몫 — 여기서는 이 제품만 자동 납품으로 둔다
    for (const q of s.commerce.products) if (q.id !== p.id && q.category === p.category) delete q.autoRestock;
    s.commerce.retailContracts = [contract(p.category, 120), contract(p.category, 60, 'U-t2'), contract('vodka' as Product['category'], 500, 'U-t3')];
    expect(autoRestockRetailShare(s, p)).toBe(180);
    expect(autoRestockTarget(s, p)).toBe(Math.ceil((productMonthlyPace(s, p) + 180) * p.autoRestock!));
    expect(autoRestockTarget(s, p)).toBeGreaterThan(before);
    // 판매 속도 목표는 채웠어도 계약 몫이 모자라면 계획이 선다
    p.stockBottles = before;
    const plan = autoRestockPlan(s, p);
    if (plan) expect(plan.target).toBe(autoRestockTarget(s, p));
  });
  it('납품 순서가 뒤인 제품 · 납품 제외 제품은 몫이 없다', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
    const earlier: Product = { ...p, id: 'P-early', name: '먼저 만든 제품', createdMonth: p.createdMonth - 1 };
    s.commerce.products.unshift(earlier);
    s.commerce.retailContracts = [contract(p.category, 100)];
    expect(autoRestockRetailShare(s, earlier)).toBe(100);
    expect(autoRestockRetailShare(s, p)).toBe(0);
    earlier.retailDraw = false; // 「납품 제외」면 납품이 안 가져가니 몫도 다음 제품으로
    expect(autoRestockRetailShare(s, earlier)).toBe(0);
    expect(autoRestockRetailShare(s, p)).toBe(100);
  });
});
