// 납품 제안 줄의 「자동 납품이 더 병입한다」가 고르는 제품 = 체결 뒤 PROD autoRestockRetailShare가 몫을 주는 제품 (P-PROD-100 · 화면과 엔진이 같은 제품을 말한다)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from '../sim/migrate';
import { autoRestockRetailShare, autoRestockTarget } from '../sim/economics';
import type { GameState, Product, RetailContract } from '../sim/types';
import { retailRestockers, retailRestockFirstMonth } from './retailRestock';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')).save)!;
const contract = (category: Product['category'], bottlesPerMonth: number): RetailContract => ({
  id: 'U-ui', partner: '시험 유통', category, bottlesPerMonth, priceFactor: 0.8, termMonths: 24, paymentDelay: 2, penaltyPerBottle: 1000, startMonth: 0, monthsDone: 0, delivered: 0, shortfall: 0,
});

describe('retailRestockers — 화면이 말하는 제품 = 엔진이 몫을 주는 제품', () => {
  it('범주마다 [0]만 몫을 받고 나머지는 0 · 자동 납품이 없으면 빈 배열', () => {
    const s = load();
    const cats = [...new Set(s.commerce.products.map((p) => p.category))];
    let checked = 0;
    for (const c of cats) {
      const list = retailRestockers(s, c);
      const t: GameState = { ...s, commerce: { ...s.commerce, retailContracts: [contract(c, 100)] } };
      for (const p of s.commerce.products.filter((x) => x.category === c)) {
        expect(autoRestockRetailShare(t, p)).toBe(list[0]?.id === p.id ? 100 : 0);
        checked++;
      }
      if (!s.commerce.products.some((x) => x.category === c && x.autoRestock)) expect(list).toEqual([]);
    }
    expect(checked).toBeGreaterThan(0);
  });
  it('먼저 만든 제품이 생기면 그 제품으로 옮긴다 · 납품 제외면 다음 제품', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.autoRestock)!;
    const earlier: Product = { ...p, id: 'P-early', name: '먼저 만든 제품', createdMonth: p.createdMonth - 1 };
    s.commerce.products.unshift(earlier);
    expect(retailRestockers(s, p.category)[0].id).toBe('P-early');
    earlier.retailDraw = false;
    expect(retailRestockers(s, p.category)[0].id).not.toBe('P-early');
  });
});

describe('retailRestockFirstMonth — 화면의 「첫 달 최대」 = 엔진 목표가 오르는 폭', () => {
  it('체결 전후 자동 납품 목표 차이가 월 물량 × 자동 납품 개월(올림 ±1)', () => {
    const s = load();
    let checked = 0;
    for (const c of [...new Set(s.commerce.products.map((p) => p.category))]) {
      const p = retailRestockers(s, c)[0];
      if (!p) continue;
      const before = autoRestockTarget({ ...s, commerce: { ...s.commerce, retailContracts: [] } }, p);
      const after = autoRestockTarget({ ...s, commerce: { ...s.commerce, retailContracts: [contract(c, 100)] } }, p);
      expect(Math.abs(after - before - retailRestockFirstMonth(p, 100))).toBeLessThanOrEqual(1);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
  it('위스키는 3 · 6개월을 골라도 엔진 상한(2개월)만큼만 말한다 ([결정 #544])', () => {
    const s = load();
    const p = retailRestockers(s, 'whisky')[0];
    expect(p).toBeDefined();
    for (const [picked, months] of [[1, 1], [2, 2], [3, 2], [6, 2]] as const) {
      p.autoRestock = picked;
      const before = autoRestockTarget({ ...s, commerce: { ...s.commerce, retailContracts: [] } }, p);
      const after = autoRestockTarget({ ...s, commerce: { ...s.commerce, retailContracts: [contract('whisky', 100)] } }, p);
      expect(retailRestockFirstMonth(p, 100)).toBe(100 * months);
      expect(Math.abs(after - before - retailRestockFirstMonth(p, 100))).toBeLessThanOrEqual(1);
    }
  });
});
