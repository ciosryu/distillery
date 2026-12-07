// [P-MKT-59 · 결정 #444 ⑤] 숙성 소주 표기를 잃을 「채울 원액」 미리 경고 — 11차 72개월 세이브(「오크소주」 채울 원액 오크 1개월↑)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { agedWhiteLabel, calendar, knownState, type GameState, type Product } from '../sim';
import { restockLabelChange } from '../sim/blending';
import { agedLabelLossWarn, agedLabelWarnText, contestLineText, labelDemandShift, whiskyFloorShift, whiskyFloorWarnText } from './agedLabelWarn';
import { labelShift } from '../sim/labelShift';
import { overGuideMultiple } from './SellThroughNote';
import { autoRestockContestChoices, currentSuggested } from '../sim/economics';

const load = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const withProduct = (s: GameState, name: string, patch: Partial<Product>): GameState =>
  ({ ...s, commerce: { ...s.commerce, products: s.commerce.products.map((p) => (p.name === name ? { ...p, ...patch } : p)) } });
const warnFor = (s: GameState, name: string, source?: Product['autoRestockSource'] | null) => {
  const p = s.commerce.products.find((x) => x.name === name)!;
  return agedLabelLossWarn(knownState(s), p, calendar(s).monthOfYear, source === undefined ? p.autoRestockSource : source);
};

describe('[P-MKT-59] 숙성 소주 표기를 잃을 채울 원액', () => {
  it('58개월 꼴 — 「오크소주」 오크 12개월 표기 · 채울 원액 오크 1개월↑: 표기를 잃고 수요가 준다', () => {
    const s = withProduct(load(), '김포 오크소주', { oakMonths: 12, restMonths: 0 });
    const p = s.commerce.products.find((x) => x.name === '김포 오크소주')!;
    expect(p.autoRestockSource).toEqual({ vessel: 'oak', months: 1 });
    expect(agedWhiteLabel(p.category, p.oakMonths, p.restMonths)).toBe('오크 1년 숙성');
    const w = warnFor(s, '김포 오크소주')!;
    expect(w.monthsAfter).toBe(1);
    expect(w.demandAfter).toBeLessThan(w.demandNow);
    expect(agedLabelWarnText(w)).toMatch(/^⚠ 오크 1개월 통이 섞이면 보충 뒤 「오크 1년 숙성」 표기를 잃는다\(짧은 쪽 · 6개월 미만\) — 이번 달 국내 수요 약 −\d+%\(어림\)$/);
  });

  it('6개월↑을 고르면 · 지금 규칙(고르지 않음)이면 · 표기가 없으면 · 위스키면 알리지 않는다 — 탱크 · 다른 용기는 알린다', () => {
    const s = withProduct(load(), '김포 오크소주', { oakMonths: 12, restMonths: 0 });
    expect(warnFor(s, '김포 오크소주', { vessel: 'oak', months: 6 })).toBeNull();
    expect(warnFor(s, '김포 오크소주', null)).toBeNull();
    expect(warnFor(s, '김포 오크소주', { vessel: 'tank', months: 0 })!.monthsAfter).toBe(0);
    expect(agedLabelWarnText(warnFor(s, '김포 오크소주', { vessel: 'tank', months: 0 })!)).toMatch(/^⚠ 탱크 원액이 섞이면/);
    expect(warnFor(s, '김포 오크소주', { vessel: 'onggi', months: 12 })!.monthsAfter).toBe(0);
    // 72개월 지금: 표기 없음(1 · 3개월 원액이 섞임) → 알릴 것 없음
    const now = load();
    const p = now.commerce.products.find((x) => x.name === '김포 오크소주')!;
    if (!agedWhiteLabel(p.category, p.oakMonths, p.restMonths)) expect(warnFor(now, '김포 오크소주')).toBeNull();
    expect(warnFor(now, '김포 더 퍼스트', { vessel: 'oak', months: 1 })).toBeNull();
  });

  it('상태를 바꾸지 않는다', () => {
    const s = withProduct(load(), '김포 오크소주', { oakMonths: 12, restMonths: 0 });
    const before = structuredClone(s);
    warnFor(s, '김포 오크소주');
    expect(s).toEqual(before);
  });

  it('[뒷정리] labelDemandShift — 판정은 PROD restockLabelChange 그대로 · 단계만 내려가도 수요 전후를 준다(병입 보충 줄용) · 재고 0이면 새 배치 그대로', () => {
    const s = withProduct(load(), '김포 오크소주', { oakMonths: 24, restMonths: 0 });
    const ks = knownState(s); const moy = calendar(s).monthOfYear;
    const p = s.commerce.products.find((x) => x.name === '김포 오크소주')!;
    const step = labelDemandShift(ks, p, moy, { ageYears: null, oakMonths: 12, restMonths: 0 })!;
    expect(step.change).toEqual(restockLabelChange(p, { ageYears: null, oakMonths: 12, restMonths: 0 }));
    expect(step.change).toEqual({ before: '오크 2년 숙성', after: '오크 1년 숙성', lost: false });
    expect(step.demandAfter).toBeLessThan(step.demandNow);
    expect(warnFor(s, '김포 오크소주', { vessel: 'oak', months: 12 })).toBeNull(); // 단계만 — 채울 원액 경고는 띄우지 않는다
    expect(labelDemandShift(ks, p, moy, { ageYears: null, oakMonths: 24, restMonths: 0 })).toBeNull();
    const empty = withProduct(s, '김포 오크소주', { stockBottles: 0 });
    const e = empty.commerce.products.find((x) => x.name === '김포 오크소주')!;
    expect(labelDemandShift(knownState(empty), e, moy, { ageYears: null, oakMonths: 36, restMonths: 0 })!.change.after).toBe('오크 3년 숙성');
  });
});

// [결정 #451 ① ③] 11차 163개월 세이브 — 위스키 통 하한 경고 · 길잡이 범위 위 한 줄
const load163 = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };

describe('[결정 #451 ①] 위스키 자동 납품 통 하한이 표기 아래면 — 표기 · 수요 % · 값 배수', () => {
  it('「마스터스초이스」 5년 표기 · 하한 12개월(턴 158 꼴): 「5년」 → 「1년」 · 수요 −x% · 새 기준가 × k', () => {
    const s = withProduct(load163(), '김포 마스터스초이스', { ageYears: 5, oakMonths: 60, stockBottles: 0 });
    const ks = knownState(s); const moy = calendar(s).monthOfYear;
    const p = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
    const sh = whiskyFloorShift(ks, p, moy, 12)!;
    expect(sh).toEqual(labelShift(ks, p, moy, { ageYears: 1, oakMonths: 12 })); // 병입 줄 · 결산 메모와 같은 셈
    expect(sh.change).toEqual({ before: '5년', after: '1년', lost: false });
    expect(whiskyFloorWarnText(sh)).toMatch(/^⚠ 어린 통이 섞이면 보충 뒤 「5년」 → 「1년」 표기 · 국내 수요 약 −\d+%\(어림\) · 지금 값은 새 기준가 × \d+\.\d$/);
    // 「연수가 내려감」(표기가 남아도)에도 낸다
    expect(whiskyFloorShift(ks, p, moy, 36)!.change).toEqual({ before: '5년', after: '3년', lost: false });
  });

  it('하한이 표기 이상 · 표기 없음 · 위스키 아님이면 null — labelDemandShift는 labelShift 그대로', () => {
    const s = withProduct(load163(), '김포 마스터스초이스', { ageYears: 5, oakMonths: 60 });
    const ks = knownState(s); const moy = calendar(s).monthOfYear;
    const p = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
    expect(whiskyFloorShift(ks, p, moy, 60)).toBeNull();
    expect(whiskyFloorShift(ks, p, moy, 72)).toBeNull();
    expect(whiskyFloorShift(ks, { ...p, ageYears: null }, moy, 12)).toBeNull();
    const soju = s.commerce.products.find((x) => x.name === '김포 오크소주')!;
    expect(whiskyFloorShift(ks, soju, moy, 1)).toBeNull();
    expect(labelDemandShift(ks, p, moy, { ageYears: 1, oakMonths: 12 })).toEqual(labelShift(ks, p, moy, { ageYears: 1, oakMonths: 12 }));
  });
});

describe('[결정 #451 ③] 지금 값이 기준가 × 4 위면 한 줄 — 손 병입 제품 포함', () => {
  const sugOf = (s: GameState, name: string) => { const ks = knownState(s); return currentSuggested(ks, ks.commerce.products.find((x) => x.name === name)!); };
  it('163개월: 「마스터스초이스」 × 6.9 · 손 병입 「포트캐스크」 × 6.6 · 「셰리캐스크」 · 「스위트」 × 5.9', () => {
    const s = load163();
    const k = (name: string) => overGuideMultiple(s.commerce.products.find((x) => x.name === name)!, sugOf(s, name));
    expect(s.commerce.products.find((x) => x.name === '김포 포트캐스크')!.autoRestock ?? 0).toBeFalsy();
    expect([k('김포 마스터스초이스'), k('김포 포트캐스크'), k('김포 싱글그레인 셰리캐스크'), k('김포 스위트')]).toEqual([6.9, 6.6, 5.9, 5.9]);
  });
  it('× 4 이하 · 재고 0 · 면세 · 기준가 없음이면 null', () => {
    const s = load163();
    const p = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
    const sug = sugOf(s, '김포 마스터스초이스');
    expect(overGuideMultiple({ ...p, price: sug * 4 }, sug)).toBeNull();
    expect(overGuideMultiple({ ...p, price: sug * 4 + 100 }, sug)).toBe(4);
    expect(overGuideMultiple({ ...p, stockBottles: 0 }, sug)).toBeNull();
    expect(overGuideMultiple({ ...p, dutyFreeOnly: true }, sug)).toBeNull();
    expect(overGuideMultiple(p, null)).toBeNull();
  });
});

describe('[결정 #452] 판매 화면 통 다툼 줄 — 결산 메모 · 할 일과 같은 권고 셋', () => {
  it('「더 퍼스트」(1년)가 「마스터스초이스」(3년) 재고가 될 어린 통을 가져가는 꼴 — 권고 셋 · (2)에 값 확인 · 옛 「자동 납품을 끄세요」 없음', () => {
    const s = withProduct(load163(), '김포 마스터스초이스', { ageYears: 3, oakMonths: 36 });
    const p = s.commerce.products.find((x) => x.name === '김포 더 퍼스트')!;
    const rival = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
    const c = { rival, rivalFloor: 36, youngCasks: 4 };
    const t = contestLineText(s, p, c);
    expect(t.startsWith('⚠ 「김포 마스터스초이스」(3년 이상 통)이 통이 모자라 못 채우는데, 이 제품의 자동 납품이 그 재고가 될 어린 통 4개를 먼저 가져간다 — 고르기: ')).toBe(true);
    expect(t.endsWith(autoRestockContestChoices(s, p, c))).toBe(true);
    expect(t).toContain('(1) 「김포 더 퍼스트」 통 하한을 3년으로 올린다');
    expect(t).toMatch(/\(2\) 「김포 마스터스초이스」 통 하한을 내린다 — 표기가 3년 → \d+년으로 내려가니 값을 확인/);
    expect(t).toContain('(3) 아껴 둘 통에 「보호」 태그');
    expect(t).not.toContain('자동 납품을 끄세요');
  });
});
