// [P-MKT-59 · 결정 #444 ⑤ PROD 몫] 보충 뒤 숙성 표기 — restockedProduct와 같은 짧은 쪽 규칙
import { describe, expect, it } from 'vitest';
import { productAgeLabel, restockedAgeFields, restockLabelChange } from './blending';
import type { Product } from './types';

type P = Pick<Product, 'category' | 'ageYears' | 'oakMonths' | 'restMonths' | 'stockBottles'>;
const soju = (oakMonths: number, stockBottles = 100): P => ({ category: 'soju_distilled', ageYears: null, oakMonths, restMonths: 0, stockBottles });
const whisky = (ageYears: number, stockBottles = 100): P => ({ category: 'whisky', ageYears, oakMonths: ageYears * 12, restMonths: 0, stockBottles });

describe('restockLabelChange', () => {
  it('11차 「오크소주」 — 오크 1년 표기에 1개월 원액을 보충하면 표기를 잃는다(lost)', () => {
    expect(productAgeLabel(soju(12))).toBe('오크 1년 숙성');
    expect(restockLabelChange(soju(12), { ageYears: null, oakMonths: 1, restMonths: 0 })).toMatchObject({ before: '오크 1년 숙성', after: null, lost: true });
  });
  it('단계만 내려가면 lost 아님 — 1년 → 8개월', () => {
    expect(restockLabelChange(soju(12), { ageYears: null, oakMonths: 8, restMonths: 0 })).toMatchObject({ before: '오크 1년 숙성', after: '오크 8개월 숙성', lost: false });
  });
  it('표기가 그대로이거나(더 오래된 원액) 처음부터 표기가 없으면 null', () => {
    expect(restockLabelChange(soju(12), { ageYears: null, oakMonths: 30, restMonths: 0 })).toBeNull();
    expect(restockLabelChange(soju(3), { ageYears: null, oakMonths: 1, restMonths: 0 })).toBeNull();
  });
  it('재고 0이면 새 배치 표기 그대로 — 오래된 원액이면 오르고(바뀜으로 알림), 같으면 null', () => {
    expect(restockLabelChange(whisky(3, 0), { ageYears: 5, oakMonths: 60, restMonths: 0 })).toMatchObject({ before: '3년', after: '5년', lost: false });
    expect(restockLabelChange(whisky(3, 0), { ageYears: 3, oakMonths: 40, restMonths: 0 })).toBeNull();
  });
  it('위스키 — 재고가 남은 채 어린 통을 보충하면 3년 → 2년 · 연수 표기 없는 배치면 표기 그대로(restockedProduct와 같음)', () => {
    expect(restockLabelChange(whisky(3), { ageYears: 2, oakMonths: 30, restMonths: 0 })).toMatchObject({ before: '3년', after: '2년', lost: false });
    expect(restockLabelChange(whisky(3), { ageYears: null, oakMonths: 30, restMonths: 0 })).toBeNull();
  });
});

describe('restockedAgeFields — 짧은 쪽 규칙 한 곳 (MKT labelDemandShift가 같이 읽는다)', () => {
  it('restockLabelChange가 보충 뒤 필드를 함께 돌려준다', () => {
    expect(restockLabelChange(soju(12), { ageYears: null, oakMonths: 1, restMonths: 0 })?.fields).toEqual({ ageYears: null, oakMonths: 1, restMonths: 0 });
    expect(restockedAgeFields(whisky(3), { ageYears: 5, oakMonths: 60, restMonths: 0 })).toEqual({ ageYears: 3, oakMonths: 36, restMonths: 0 });
    expect(restockedAgeFields(whisky(3, 0), { ageYears: 5, oakMonths: 60, restMonths: 0 })).toEqual({ ageYears: 5, oakMonths: 60, restMonths: 0 });
  });
});
