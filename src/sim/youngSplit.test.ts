// [결정 #502 · P-MKT-66 (가)] 측정용 스위치 `PRICE_POLICY.youngSplit` — 기본 'h'(지금 방식)면 공급 셈이 바이트 같고, 'future'면 들어올 어린 통만
// 「앞으로 쓸 수 있는 진열 제품 수」로 나눈다 (MKT). 세이브: 10차 70 · 10차 · 11차 72(「더 퍼스트」 12 ~ 24개월 · 「마스터스초이스」 36 ~ 48개월) · 11차
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import type { GameState } from './index';
import { matchingCaskBottles, PRICE_POLICY } from './pricePolicy';

const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(`docs/playtest/${f}`, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const SAVES = ['10/distillery-mvp-standard-y13m10-202611270816.json', '10/distillery-mvp-standard-y6m11-202611261003.json', '11/distillery-mvp-standard-y14m8-202612051456.json', '11/distillery-mvp-standard-y7m1-202612040614.json'];
const p72 = () => load('11/distillery-mvp-standard-y7m1-202612040614.json');
const byName = (s: GameState, n: string) => s.commerce.products.find((p) => p.name === n)!;
const setSplit = (v: 'h' | 'future') => { (PRICE_POLICY as { youngSplit: string }).youngSplit = v; };
/** 네 세이브 × 모든 제품 × H 1 · 6 · 12 · 24 · 36 — 값 200개 */
const sweep = () => {
  const out: number[] = [];
  for (const f of SAVES) { const s = load(f); for (const p of s.commerce.products) for (const h of [1, 6, 12, 24, 36]) out.push(matchingCaskBottles(s, p, h)); }
  return { n: out.length, sum: out.reduce((a, b) => a + b, 0), hash: createHash('sha256').update(out.join(',')).digest('hex').slice(0, 16) };
};

afterEach(() => setSplit('h'));

describe('[결정 #502] youngSplit — 끄면(기본) 바이트 같음', () => {
  it("기본은 'h'다", () => {
    expect(PRICE_POLICY.youngSplit).toBe('h');
  });

  it("'h'의 공급 셈은 스위치를 넣기 전(main 10cfacd)과 같다 — 200개 값의 해시 · 'future'에서는 달라진다", () => {
    const before = { n: 200, sum: 836739, hash: '52e07d94ba9d35d4' }; // 스위치를 넣기 전 코드로 잰 값(같은 네 세이브 · 같은 H)
    expect(sweep()).toEqual(before);
    setSplit('future');
    expect(sweep()).toEqual({ n: 200, sum: 826682, hash: 'b11a7dc69d04fb1c' });
  }, 60_000);
});

describe("[결정 #502] youngSplit = 'future' — 들어올 어린 통을 앞으로 쓸 수 있는 진열 제품 수로 나눔", () => {
  it('11차 72 「더 퍼스트」: 어린 통을 「마스터스초이스」(36 ~ 48개월 — 기간 12달 안에는 못 씀)와 나눠 12개월 공급이 준다 · 다른 제품은 그대로(「마스터스초이스」의 어린 통 25 ~ 35개월은 「더 퍼스트」 상한 24개월을 넘어 나누지 않는다)', () => {
    const s = p72();
    const at = (n: string) => matchingCaskBottles(s, byName(s, n), 12);
    const names = s.commerce.products.map((p) => p.name);
    const h = Object.fromEntries(names.map((n) => [n, at(n)]));
    setSplit('future');
    const f = Object.fromEntries(names.map((n) => [n, at(n)]));
    expect(h['김포 더 퍼스트']).toBe(7817);
    expect(f['김포 더 퍼스트']).toBe(5771); // + 병 1,123 ≈ 6,900병 — P-MKT-66 손셈(mkt-guide-follow.md)과 같은 자리
    for (const n of names) if (n !== '김포 더 퍼스트') expect(f[n]).toBe(h[n]);
  });

  it('나눌 다른 진열 제품이 없으면 두 방식이 같다 · 지금 맞는 통만 세는 H = 1은 바뀌지 않는다 · 켰다 끄면 되돌아온다', () => {
    const s0 = p72();
    const p = byName(s0, '김포 더 퍼스트');
    const one = { ...s0, commerce: { ...s0.commerce, products: [p] } };
    const hOne = matchingCaskBottles(one, p, 12);
    const h1 = matchingCaskBottles(s0, p, 1);
    setSplit('future');
    expect(matchingCaskBottles(one, p, 12)).toBe(hOne);
    expect(matchingCaskBottles(s0, p, 1)).toBe(h1);
    setSplit('h');
    expect(matchingCaskBottles(s0, p, 12)).toBe(7817);
  });
});
