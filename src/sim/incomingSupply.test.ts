// [결정 #464 · P-MKT-65 · R7] 길잡이 공급에 「기간 안에 들어올 원액」 — 통 · 용기는 곧 범위에 들 어린 통, 탱크 원액 제품은 최근 생산 흐름 × 탱크에 남는 몫 (MKT)
// 세이브: 11차 72(「더 퍼스트」 12 ~ 24개월 · 탱크 「소주」) · 10차 70(뉴본 — 몰트는 거의 통으로 간다)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import type { GameState } from './index';
import { autoRestockFloor, autoRestockSources } from './economics';
import { matchingCaskBottles, PRICE_POLICY } from './pricePolicy';

const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(`docs/playtest/${f}`, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const p72 = () => load('11/distillery-mvp-standard-y7m1-202612040614.json');
const p70 = () => load('10/distillery-mvp-standard-y6m11-202611261003.json');
const byName = (s: GameState, n: string) => s.commerce.products.find((p) => p.name === n)!;
const perBottle = (p: { abv: number; bottleMl: number }) => p.abv * (p.bottleMl / 1000);
const noProduction = (s: GameState, months = PRICE_POLICY.inflowMonths): GameState => ({ ...s, history: { ...s.history, reports: s.history.reports.map((r, i, a) => (i >= a.length - months ? { ...r, production: [] } : r)) } });

describe('[결정 #464] 들어올 통 — 기간 안에 범위에 들 어린 통', () => {
  it('하한까지 k개월 남은 통은 (H − k) ÷ H만큼 센다 — k ≥ H면 세지 않는다', () => {
    const s0 = p72();
    const p = byName(s0, '김포 더 퍼스트');
    const floor = autoRestockFloor(s0, p);
    expect(floor).toBe(12);
    const now = new Set(autoRestockSources(s0, p).map((x) => x.comp.id));
    // 이 제품만 진열한 판(나눔 없음)에서 어린 통 하나를 비워 그 통의 몫을 잰다
    const s = { ...s0, commerce: { ...s0.commerce, products: [p] } };
    const young = s.inventory.casks.filter((c) => c.contents && !now.has(c.id) && c.contents.oakMonths < floor && c.contents.oakMonths >= floor - 8);
    const without = (id: string) => ({ ...s, inventory: { ...s.inventory, casks: s.inventory.casks.filter((c) => c.id !== id) } });
    let counted = 0;
    for (const c of young) {
      const k = floor - c.contents!.oakMonths;
      const lpa = c.contents!.volumeL * c.contents!.abv;
      const gone = without(c.id);
      const drop = (h: number) => matchingCaskBottles(s, p, h) - matchingCaskBottles(gone, p, h);
      if (drop(12) === 0) continue; // 레시피 · 피니시 · 태그 · 띠 정책에 걸린 통 — 이 제품의 통이 아니다
      counted++;
      expect(Math.abs(drop(12) - (lpa * ((12 - k) / 12)) / perBottle(p))).toBeLessThanOrEqual(1);
      expect(Math.abs(drop(24) - (lpa * ((Math.min(24, 24 - c.contents!.oakMonths + 1) - k) / 24)) / perBottle(p))).toBeLessThanOrEqual(1); // 상한(24개월)을 넘기 전까지만
      expect(drop(k)).toBe(0); // 기간이 k개월이면 아직 범위 밖
      expect(drop(1)).toBe(0);
    }
    expect(counted).toBeGreaterThan(3);
  });

  it('지금 맞는 통의 셈은 그대로다 — H = 1이면 들어올 통이 없다 · 들어올 통을 세면 12개월 공급이 는다', () => {
    const s = p72();
    const p = byName(s, '김포 더 퍼스트');
    expect(matchingCaskBottles(s, p, 1)).toBe(6810);
    const noYoung = { ...s, inventory: { ...s.inventory, casks: s.inventory.casks.filter((c) => !c.contents || c.contents.oakMonths >= 12) } };
    expect(matchingCaskBottles(noYoung, p, 12)).toBe(3725); // [결정 #464] 전의 값(mkt-guide-follow.md)
    expect(matchingCaskBottles(s, p, 12)).toBe(7817);
  });

  it('같은 어린 통이 곧 범위에 들 진열 제품이 둘이면 나눈다', () => {
    const s0 = p72();
    const p = byName(s0, '김포 더 퍼스트');
    const twin = { ...p, id: 'twin', name: '쌍둥이', stockBottles: 10 };
    const one = { ...s0, commerce: { ...s0.commerce, products: [p] } };
    const two = { ...s0, commerce: { ...s0.commerce, products: [p, twin] } };
    expect(Math.abs(matchingCaskBottles(two, p, 12) * 2 - matchingCaskBottles(one, p, 12))).toBeLessThanOrEqual(2);
  });
});

describe('[결정 #464] 들어올 생산 흐름 — 탱크 원액 제품', () => {
  it('「소주」: 공급 = 탱크 원액 + 최근 3달 생산 흐름 × 탱크에 남는 몫 × 기간 — 기간이 6개월 늘 때마다 같은 양', () => {
    const s = p72();
    const p = byName(s, '김포 소주');
    const at = (h: number) => matchingCaskBottles(s, p, h);
    const tankOnly = matchingCaskBottles(noProduction(s), p, 12);
    expect(at(12)).toBeGreaterThan(tankOnly);
    expect(Math.abs((at(24) - at(12)) - 2 * (at(12) - at(6)))).toBeLessThanOrEqual(2);
    // 손셈 — 레시피 R4(증류식 소주) 최근 3달 생산 ÷ 3 × (1 − 최근 12달 안에 옹기 · 오크에 담긴 소주 ÷ 최근 12달 생산)
    const rid = s.history.reports.at(-1)!.production.find((x) => x.name.includes('소주'))!.recipeId;
    const made = (m: number) => s.history.reports.slice(-m).reduce((t, r) => t + r.production.filter((x) => x.recipeId === rid).reduce((u, x) => u + x.lpa, 0), 0);
    const filled = s.inventory.casks.reduce((t, c) => (c.contents && !c.contents.sourced && c.contents.recipeId === rid && c.contents.oakMonths + (c.contents.restMonths ?? 0) < 12 ? t + c.contents.volumeL * c.contents.abv : t), 0);
    const stay = 1 - Math.min(1, filled / made(12));
    expect(stay).toBeGreaterThan(0);
    expect(stay).toBeLessThan(1); // 소주 일부는 옹기 · 오크로 간다
    const flowBottles = ((made(3) / 3) * stay * 12) / perBottle(p);
    expect(Math.abs(at(12) - tankOnly - flowBottles)).toBeLessThanOrEqual(2);
  });

  it('최근 3달 생산이 0이면 세지 않는다(생산을 끊은 제품) — 기간과 무관하게 탱크 원액만', () => {
    const s = noProduction(p72());
    const p = byName(s, '김포 소주');
    const v = matchingCaskBottles(s, p, 1);
    expect(v).toBeGreaterThan(0);
    for (const h of [6, 12, 24, 36]) expect(matchingCaskBottles(s, p, h)).toBe(v);
  });

  it('뉴본: 몰트는 거의 통으로 가므로 생산을 통째로 세지 않는다 — 탱크에 남는 몫만', () => {
    const s = p70();
    for (const p of s.commerce.products.filter((x) => x.category === 'malt_spirit' && x.recipeIds?.length)) {
      const gain = (matchingCaskBottles(s, p, 12) - matchingCaskBottles(noProduction(s), p, 12)) * perBottle(p);
      const made3 = s.history.reports.slice(-3).reduce((t, r) => t + r.production.filter((x) => p.recipeIds!.includes(x.recipeId)).reduce((u, x) => u + x.lpa, 0), 0);
      expect(gain).toBeGreaterThanOrEqual(0);
      expect(gain).toBeLessThan((made3 / 3) * 12); // 생산 흐름 × 12개월보다 적다
    }
  });
});
