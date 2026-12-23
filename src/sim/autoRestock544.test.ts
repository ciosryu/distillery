// [결정 #544] ③ b1 — 품절 제품 페이스는 재고 있는 같은 범주와 나눈 수요 · ④ m2 — 위스키 계열 자동 납품 목표 ≤ 2개월분
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { calendar } from './util';
import { autoRestockMonths, autoRestockTarget, productMonthlyPace, WHISKY_AUTO_RESTOCK_MAX_MONTHS } from './economics';
import { restockedDemand } from './market';
import type { GameState } from './types';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/9/distillery-mvp-standard-y12m2-202611241000.json', 'utf8')).save)!;

describe('[결정 #544] 자동 납품 목표', () => {
  it('m2 — 위스키 계열은 고른 개월분과 2 중 작은 값 · 그 밖의 범주는 고른 값 그대로', () => {
    expect(WHISKY_AUTO_RESTOCK_MAX_MONTHS).toBe(2);
    expect(autoRestockMonths({ category: 'whisky', autoRestock: 6 })).toBe(2);
    expect(autoRestockMonths({ category: 'whisky', autoRestock: 1 })).toBe(1);
    expect(autoRestockMonths({ category: 'soju_distilled', autoRestock: 6 })).toBe(6);
    expect(autoRestockMonths({ category: 'whisky', autoRestock: undefined })).toBe(0);
  });
  it('b1 — 품절 제품의 페이스는 판매 화면 「다시 채우면」과 같은 나눈 수요(혼자 팔 때 수요가 아니다) · 목표는 그 페이스 × 개월분', () => {
    const s = load();
    const m = calendar(s).monthOfYear;
    const out = s.commerce.products.find((p) => p.stockBottles === 0 && p.category === 'whisky')!;
    expect(out).toBeDefined();
    expect(productMonthlyPace(s, out, m)).toBeGreaterThanOrEqual(restockedDemand(s, out, m).demandBottles);
    const six = { ...out, autoRestock: 6 };
    expect(autoRestockTarget(s, six, m)).toBe(autoRestockTarget(s, { ...out, autoRestock: 2 }, m)); // 6개월분을 골라도 2개월분
  });
});
