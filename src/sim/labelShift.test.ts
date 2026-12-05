// [결정 #451] 보충으로 숙성 표기가 내려가면 값을 함께 말한다 — 셈 한 곳(labelShift) · 11차 163개월 세이브
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { calendar, knownState, knownView, type GameState, type Product } from '.';
import { restockLabelChange } from './blending';
import { currentSuggested } from './economics';
import { domesticDemands, restockedDemand } from './market';
import { labelShift, labelShiftParts, labelShiftText } from './labelShift';

const load = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const patch = (s: GameState, name: string, d: Partial<Product>): GameState =>
  ({ ...s, commerce: { ...s.commerce, products: s.commerce.products.map((p) => (p.name === name ? { ...p, ...d } : p)) } });
const prod = (s: GameState, name: string) => s.commerce.products.find((p) => p.name === name)!;

describe('[결정 #451] labelShift — 표기 · 수요 · 값 배수', () => {
  it('11차 「마스터스초이스」 꼴 — 5년 표기 · 재고 0에서 14개월 통으로 보충하면 1년 표기 · 지금 값은 새 기준가 × 6.9', () => {
    const s = patch(load(), '김포 마스터스초이스', { ageYears: 5, oakMonths: 60, stockBottles: 0 });
    const ks = knownState(s); const moy = calendar(s).monthOfYear; const p = prod(s, '김포 마스터스초이스');
    const sh = labelShift(ks, p, moy, { ageYears: 1, oakMonths: 14 })!;
    expect(sh.change).toEqual(restockLabelChange(p, { ageYears: 1, oakMonths: 14 }));
    expect(sh.change).toEqual({ before: '5년', after: '1년', lost: false });
    expect(sh.fields).toMatchObject({ ageYears: 1, oakMonths: 14 });
    expect(sh.price).toBe(271_100);
    // 새 기준가 = 163 세이브의 지금 기준가(1년 · 오크 14 — 실제 보충 뒤 상태)와 같다
    expect(sh.suggestedAfter).toBe(currentSuggested(knownState(load()), knownView(load(), prod(load(), '김포 마스터스초이스'))));
    expect(sh.suggestedNow).toBeGreaterThan(sh.suggestedAfter);
    expect(labelShiftParts(sh).multiple).toBe(6.9);
    // 재고 0이어도 「다시 채우면」 수요로 센다(품절 배지와 같은 셈)
    expect(sh.demandNow).toBeGreaterThan(0);
    expect(sh.demandAfter).toBeLessThan(sh.demandNow);
    expect(labelShiftText(sh)).toMatch(/^「5년」 → 「1년」 표기 · 국내 수요 약 −\d+%\(어림\) · 지금 값은 새 기준가 × 6\.9$/);
  });

  it('재고가 있으면 수요는 domesticDemands와 같다 · 짧은 쪽 규칙(남은 재고와 새 병 가운데 짧은 쪽)', () => {
    const s = patch(load(), '김포 마스터스초이스', { ageYears: 5, oakMonths: 60 });
    const ks = knownState(s); const moy = calendar(s).monthOfYear; const p = prod(s, '김포 마스터스초이스');
    const sh = labelShift(ks, p, moy, { ageYears: 1, oakMonths: 14 })!;
    expect(p.stockBottles).toBeGreaterThan(0);
    expect(sh.demandNow).toBeCloseTo(domesticDemands(ks, moy).get(p.id)!.demandBottles, 9);
    expect(sh.demandNow).toBeCloseTo(restockedDemand(ks, prod(ks, '김포 마스터스초이스'), moy).demandBottles, 9);
    expect(sh.fields.oakMonths).toBe(14);
  });

  it('표기가 그대로면 null · 표기가 없어지면 「표기 없음」 · 값 배수는 기준가가 있을 때만', () => {
    const s = patch(load(), '김포 마스터스초이스', { ageYears: 5, oakMonths: 60, stockBottles: 0 });
    const ks = knownState(s); const moy = calendar(s).monthOfYear; const p = prod(s, '김포 마스터스초이스');
    expect(labelShift(ks, p, moy, { ageYears: 5, oakMonths: 70 })).toBeNull();
    const lost = labelShift(ks, p, moy, { ageYears: 0, oakMonths: 8 })!;
    expect(lost.change.lost).toBe(true);
    expect(labelShiftText(lost)).toMatch(/^「5년」 → 표기 없음/);
    expect(labelShiftParts({ demandNow: 0, demandAfter: 0, price: 1000, suggestedAfter: 0 })).toEqual({ demandPct: null, multiple: null });
    expect(labelShiftText({ ...lost, demandNow: 10, demandAfter: 12 })).not.toMatch(/수요/); // 수요가 늘면 % 칸을 뺀다
  });

  it('상태를 바꾸지 않는다', () => {
    const s = patch(load(), '김포 마스터스초이스', { ageYears: 5, oakMonths: 60, stockBottles: 0 });
    const before = structuredClone(s);
    labelShift(knownState(s), prod(s, '김포 마스터스초이스'), calendar(s).monthOfYear, { ageYears: 1, oakMonths: 14 });
    expect(s).toEqual(before);
  });
});
