// [결정 #492] 자동 납품(자동 병입)은 대형 유통 납품보다 먼저 돈다 — 그달 병입한 병이 그달 납품에 나간다.
// 전에는 납품(4단계)이 자동 납품(5단계 맨 앞)보다 먼저 돌아, 재고 0에서 자동 납품이 채운 병이 국내 판매로 먼저 나가고 납품은 부족 · 위약금이었다(PROD #1671)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { advanceMonth } from './step';
import type { GameState, RetailContract } from './types';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')).save)!;
const contract = (bottlesPerMonth: number): RetailContract => ({
  id: 'U-t', partner: '시험 유통', category: 'whisky', bottlesPerMonth, priceFactor: 0.8, termMonths: 24, paymentDelay: 2, penaltyPerBottle: 1000, startMonth: 0, monthsDone: 0, delivered: 0, shortfall: 0,
});

describe('[결정 #492] 자동 납품 → 대형 유통 납품 순서', () => {
  it('위스키 재고 0 · 자동 납품 제품 하나 · 납품 계약 — 그달 자동 납품이 채운 병이 그달 납품에 나간다', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.name === '김포 더 퍼스트')!;
    expect(p.autoRestock).toBeGreaterThan(0);
    for (const x of s.commerce.products) if (x.category === 'whisky') x.stockBottles = 0;
    s.commerce.retailContracts = [contract(50)];
    const n = advanceMonth(s);
    const rep = n.history.reports.at(-1)!;
    expect(rep.notes.some((t) => t.startsWith('자동 납품 「김포 더 퍼스트」 +'))).toBe(true);
    const delivered = (rep.saleEvents ?? []).filter((e) => e.channel === 'retail_deal').reduce((a, e) => a + e.bottles, 0);
    expect(delivered).toBe(50);
    expect(rep.notes.some((t) => t.includes('납품 부족'))).toBe(false);
  });
});
