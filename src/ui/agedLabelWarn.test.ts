// [P-MKT-59 · 결정 #444 ⑤] 숙성 소주 표기를 잃을 「채울 원액」 미리 경고 — 11차 72개월 세이브(「오크소주」 채울 원액 오크 1개월↑)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { agedWhiteLabel, calendar, knownState, type GameState, type Product } from '../sim';
import { agedLabelLossWarn, agedLabelWarnText } from './agedLabelWarn';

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
});
