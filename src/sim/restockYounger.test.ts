// [결정 #453 → #462 S2] 어린 원액 보충 — 보충 줄 「이 원액은 지금 병보다 n년 어리다」의 판정(화면만 · 규칙 그대로)
import { describe, expect, it } from 'vitest';
import { RESTOCK_YOUNGER_MIN_MONTHS, restockYounger } from './blending';

describe('restockYounger', () => {
  it('11차 포트캐스크 꼴 — 5년 병(목재 62개월)에 20개월 원액을 보충하면 3년 어리다', () => {
    expect(restockYounger({ oakMonths: 62 }, 20)).toEqual({ months: 42, years: 3, from: 62, to: 20 });
  });
  it('문턱(1년)부터 알린다 — 11개월 차는 말하지 않는다', () => {
    expect(restockYounger({ oakMonths: 36 }, 36 - RESTOCK_YOUNGER_MIN_MONTHS)).toEqual({ months: 12, years: 1, from: 36, to: 24 });
    expect(restockYounger({ oakMonths: 36 }, 25)).toBeNull();
  });
  it('같거나 더 오래된 원액 · 목재 개월을 모르는 제품(탱크 원액 제품 등)은 null', () => {
    expect(restockYounger({ oakMonths: 36 }, 36)).toBeNull();
    expect(restockYounger({ oakMonths: 36 }, 60)).toBeNull();
    expect(restockYounger({}, 20)).toBeNull();
    expect(restockYounger({ oakMonths: 36 }, undefined)).toBeNull();
  });
});
