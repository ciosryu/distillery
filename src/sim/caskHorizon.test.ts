// [P-MKT-57 · 결정 #444 ①] 「맞는 원액」 — 기간 H 안에 제품의 통 범위 상한을 넘을 통은 넘기 전 개월만큼만 센다 (MKT). 11차 72 · 10차 153개월 세이브
// [결정 #464] 뒤로는 「기간 안에 들어올 원액」도 같이 센다(`incomingSupply.test.ts`) — 여기서는 들어올 원액이 없는 판(`still`)으로 상한 몫만 본다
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

/** 들어올 원액이 없는 판 — `floor`개월보다 어린 통을 비우고 최근 생산 기록을 지운다([결정 #464]의 몫을 0으로) */
const still = (s: GameState, floor = 0): GameState => ({ ...s, history: { ...s.history, reports: s.history.reports.map((r) => ({ ...r, production: [] })) },
  inventory: { ...s.inventory, casks: s.inventory.casks.filter((c) => !c.contents || c.contents.oakMonths >= floor) } });

describe('[P-MKT-57] 맞는 원액 — 범위 상한을 넘을 통', () => {
  it('11차 「더 퍼스트」(12 ~ 24개월): 들어올 통이 없으면 기간이 길수록 덜 센다 · H = 1이면 옛 셈(지금 맞는 통 전부)', () => {
    const s0 = load(S72);
    const p = byName(s0, '김포 더 퍼스트');
    expect(autoRestockCeiling(s0, p)).toBe(24);
    expect(matchingCaskBottles(s0, p, 1)).toBe(6810); // mkt.md §1.1의 「맞는 원액 6,810병(나눔)」 — H = 1이면 들어올 통도 없다
    // 하한(12개월)보다 어린 통을 비운 판 · 이 제품만 진열(나눔 없음) — 상한 몫만 남는다
    const s = { ...still(s0, 12), commerce: { ...s0.commerce, products: [p] } };
    const at = (h: number) => matchingCaskBottles(s, p, h);
    expect(at(1)).toBe(6810);
    expect(at(6)).toBeLessThan(at(1));
    expect(at(12)).toBeLessThan(at(6));
    expect(at(24)).toBeLessThan(at(12));
    // 몫 = min(1, (상한 − 통 개월 + 1) ÷ H) — 손셈과 같다(내림 차 1병 안)
    const perBottle = p.abv * (p.bottleMl / 1000);
    const hand = (h: number) => autoRestockSources(s, p).reduce((t, x) => t + x.lot.volumeL * x.lot.abv * Math.min(1, (24 - x.lot.oakMonths + 1) / h), 0) / perBottle;
    for (const h of [6, 12, 24]) expect(Math.abs(at(h) - hand(h))).toBeLessThanOrEqual(1);
    // D가 같은 셈을 쓴다(원래 판 — 들어올 통 포함)
    expect(drainTarget(s0, p, calendar(s0).monthOfYear, 12)!.cask).toBe(matchingCaskBottles(s0, p, 12));
  });

  it('상한이 없는 제품(소주 용기 · 탱크 · 상한을 고르지 않은 위스키)은 들어올 원액이 없으면 기간과 무관하다', () => {
    for (const f of [S72, S153]) {
      const s0 = load(f);
      for (const p of s0.commerce.products) {
        if (Number.isFinite(autoRestockCeiling(s0, p))) continue;
        // 지금 이 제품에 맞는 통만 남기고 이 제품만 진열한 판 — 곧 들어올 통이 없고, 이 통이 곧 범위에 들 다른 제품(나눔)도 없다
        const mine = new Set(autoRestockSources(s0, p).filter((x) => x.comp.source === 'cask').map((x) => x.comp.id));
        const s = { ...still(s0), inventory: { ...s0.inventory, casks: s0.inventory.casks.filter((c) => mine.has(c.id)) }, commerce: { ...s0.commerce, products: [p] } };
        const v = matchingCaskBottles(s, p, 1);
        for (const h of [6, 12, 24, 36]) expect(matchingCaskBottles(s, p, h)).toBe(v);
      }
    }
  });

  it('10차 153개월 「김포 블렌디드」(12 ~ 24개월 · 17 ~ 24개월 통이 대부분): 들어올 통이 없으면 12개월 D가 「내려라」에서 「올려라」로 바뀐다', () => {
    const s0 = load(S153);
    const s = still(s0, 12);
    const ks = knownState(s);
    const p = byName(ks, '김포 블렌디드');
    // [P-MKT-69] 뒤로는 비율(R47 · R48 · R49)대로 채울 수 있는 만큼만 센다 — 가장 모자란 R49 통이 기준이 되어 H = 1이 4,735 → 1,537병, 상한 몫의 줄어듦은 0.46 → 0.81배
    expect(matchingCaskBottles(s, p, 12)).toBeLessThan(matchingCaskBottles(s, p, 1) * 0.9);
    expect(drainTarget(ks, p, calendar(s).monthOfYear, 12)!.factor).toBeGreaterThan(p.price / currentSuggested(ks, p));
    // [결정 #464] 어린 통(12개월 미만)이 기간 안에 범위에 들어오면 그만큼 다시 는다 — 12개월 D는 지금 값(40,000원) ±5% 안
    expect(matchingCaskBottles(s0, p, 12)).toBeGreaterThan(matchingCaskBottles(s, p, 12));
    const d = drainTarget(knownState(s0), byName(knownState(s0), '김포 블렌디드'), calendar(s0).monthOfYear, 12)!;
    expect(Math.abs(d.price / p.price - 1)).toBeLessThan(0.05);
  });
});
