// [P-MKT-57 · 결정 #444 ①] 「맞는 원액」 — 기간 H 안에 제품의 통 범위 상한을 넘을 통은 넘기 전 개월만큼만 센다 (MKT). 11차 72 · 10차 153개월 세이브
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { calendar, knownState, type GameState } from './index';
import { autoRestockCeiling, autoRestockSources, currentSuggested } from './economics';
import { drainTarget, matchingCaskBottles } from './pricePolicy';

const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const S72 = 'docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json';
const S153 = 'docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json';
const byName = (s: GameState, n: string) => s.commerce.products.find((p) => p.name === n)!;

describe('[P-MKT-57] 맞는 원액 — 범위 상한을 넘을 통', () => {
  it('11차 「더 퍼스트」(12 ~ 24개월): 기간이 길수록 덜 센다 · H = 1이면 옛 셈(지금 맞는 통 전부)', () => {
    const s = load(S72);
    const p = byName(s, '김포 더 퍼스트');
    expect(autoRestockCeiling(s, p)).toBe(24);
    const at = (h: number) => matchingCaskBottles(s, p, h);
    expect(at(1)).toBe(6810); // mkt.md §1.1의 「맞는 원액 6,810병(나눔)」
    expect(at(6)).toBeLessThan(at(1));
    expect(at(12)).toBeLessThan(at(6));
    expect(at(24)).toBeLessThan(at(12));
    // 몫 = min(1, (상한 − 통 개월 + 1) ÷ H) — 혼자 쓰는 통만 있는 판이라 나눔 없이 손셈과 같다(내림 차 1병 안)
    const perBottle = p.abv * (p.bottleMl / 1000);
    const hand = (h: number) => autoRestockSources(s, p).reduce((t, x) => t + x.lot.volumeL * x.lot.abv * Math.min(1, (24 - x.lot.oakMonths + 1) / h), 0) / perBottle;
    for (const h of [6, 12, 24]) expect(Math.abs(at(h) - hand(h))).toBeLessThanOrEqual(1);
    // D가 같은 셈을 쓴다
    expect(drainTarget(s, p, calendar(s).monthOfYear, 12)!.cask).toBe(at(12));
  });

  it('상한이 없는 제품(소주 용기 · 상한을 고르지 않은 위스키)은 기간과 무관하다', () => {
    for (const f of [S72, S153]) {
      const s = load(f);
      for (const p of s.commerce.products) {
        if (Number.isFinite(autoRestockCeiling(s, p))) continue;
        const v = matchingCaskBottles(s, p, 1);
        for (const h of [6, 12, 24, 36]) expect(matchingCaskBottles(s, p, h)).toBe(v);
      }
    }
  });

  it('10차 153개월 「김포 블렌디드」(12 ~ 24개월 · 17 ~ 24개월 통이 대부분): 12개월 D가 「내려라」에서 「올려라」로 바뀐다', () => {
    const s = load(S153);
    const ks = knownState(s);
    const p = byName(ks, '김포 블렌디드');
    expect(matchingCaskBottles(s, p, 12)).toBeLessThan(matchingCaskBottles(s, p, 1) * 0.7);
    expect(drainTarget(ks, p, calendar(s).monthOfYear, 12)!.factor).toBeGreaterThan(p.price / currentSuggested(ks, p));
  });
});
