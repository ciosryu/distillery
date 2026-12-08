// [대리 판 ② · P-MKT-69 `[잠정]`] 가격표 · 판매 카드 · 정책 D의 「맞는 원액」 — 블렌디드(비율 길)는 자동 납품과 같게 가장 모자란 레시피에 맞춘다 (MKT)
// 세이브: 11차 163 — 「김포 블랜디드」는 그레인 통만 있어 자동 납품이 「섞는 비율대로 채울 몰트 통이 없다」로 0병인데, 셈은 1,107병이었다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import type { GameState } from './index';
import { autoRestockSources, blendedRestock, restockableNow } from './economics';
import { matchingCaskBottles } from './pricePolicy';

const S153 = 'docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json';
const loadF = (f: string): GameState => { const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const load = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const byName = (s: GameState, n: string) => s.commerce.products.find((p) => p.name === n)!;

describe('P-MKT-69 블렌디드 「맞는 원액」 = 비율대로 채울 수 있는 만큼', () => {
  it('11차 163 「김포 블랜디드」 — 비율의 몰트 레시피 원액이 없으면 0병(자동 납품과 같다)', () => {
    const s = load();
    const p = byName(s, '김포 블랜디드');
    expect(blendedRestock(p, s)).toBe(true);
    expect(autoRestockSources(s, p).length).toBeGreaterThan(0); // 맞는 통(그레인)은 있다
    expect(restockableNow(s, p)).toBeNull(); // 자동 납품 쪽 셈도 0병
    expect(matchingCaskBottles(s, p, 1)).toBe(0);
    expect(matchingCaskBottles(s, p, 12)).toBe(0);
  });

  it('모든 레시피에 원액이 있으면 가장 모자란 레시피 ÷ 비율 — 비율을 넣지 않은 셈(레시피 합)보다 작거나 같다', () => {
    const s = load();
    const p = byName(s, '김포 블랜디드');
    const src = autoRestockSources(s, p);
    const rid = src[0]!.lot.recipeId!;
    // 있는 레시피 하나만으로 된 비율이면 그 레시피 원액을 그대로 센다(나눔 없음 판)
    const one = { ...p, restockMix: [{ recipeId: rid, share: 1 }] };
    const solo = { ...s, commerce: { ...s.commerce, products: [one] } };
    const all = matchingCaskBottles(solo, one, 1);
    expect(all).toBeGreaterThan(0);
    // 같은 레시피에 반 · 없는 레시피에 반이면 0, 같은 레시피를 둘로 나눠 적으면(반 + 반) 그대로
    const half = { ...one, restockMix: [{ recipeId: rid, share: 0.5 }, { recipeId: 'R-none', share: 0.5 }] };
    expect(matchingCaskBottles({ ...s, commerce: { ...s.commerce, products: [half] } }, half, 1)).toBe(0);
    // 비율이 0.5면 그 레시피 원액으로 두 배 병을 채울 수 있다(나머지 반이 같은 만큼 있다고 볼 때의 상한) — 비율 셈은 avail ÷ share
    const twin = { ...one, restockMix: [{ recipeId: rid, share: 0.5 }, { recipeId: rid, share: 0.5 }] };
    expect(Math.abs(matchingCaskBottles({ ...s, commerce: { ...s.commerce, products: [twin] } }, twin, 1) - all * 2)).toBeLessThanOrEqual(1);
  });

  it('블렌디드가 아닌 제품의 셈은 그대로다(11차 163)', () => {
    const s = load();
    expect(matchingCaskBottles(s, byName(s, '김포 소주'), 12)).toBe(34410);
    expect(matchingCaskBottles(s, byName(s, '김포 더 퍼스트'), 12)).toBe(508);
    expect(matchingCaskBottles(s, byName(s, '김포 싱글그레인 셰리캐스크'), 1)).toBe(1660);
  });

  it('갈라짐 막기(PROD 조건 ②) — 들어올 통 · 나눔이 없는 판(H = 1 · 진열 하나)에서 자동 납품 쪽 셈(`restockableNow`)과 병 수가 같다', () => {
    // MKT 셈은 「만들 수 있는 최대」라 autoRestockPlan의 목표 상한(Math.min(1, …))은 섞지 않는다 — restockableNow는 상한이 없는 같은 식
    const s0 = loadF(S153);
    const p = byName(s0, '김포 블렌디드');
    const solo = { ...s0, commerce: { ...s0.commerce, products: [p] } };
    const r = restockableNow(solo, p)!;
    expect(r).not.toBeNull();
    expect(r.byHand).toBeUndefined();
    expect(Math.abs(matchingCaskBottles(solo, p, 1) - r.bottles)).toBeLessThanOrEqual(1); // 0.5L 미만 자투리만 다를 수 있다
  });
});
