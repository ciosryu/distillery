// [결정 #424 · #441 · #447] 「12개월에 다 팔 값」(#447 전 6개월) — 10차 70개월 U7(PM 2026-11-26): 자동 납품 제품에도 보인다. PM 2026-11-28: 한 화면 가격표 · 정책 D와 같은 셈. 화면만 · 아는 품질로만(I2)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { knownState, sellThroughPrice, calendar, type GameState } from '../sim';
import { matchingCaskBottles, PRICE_POLICY } from '../sim/pricePolicy';
import { SELL_THROUGH_MONTHS } from '../sim/market';
import { altHorizon, altHorizonText, CARD_SELL_THROUGH_MONTHS, HAND_BOTTLED_DOWN_MONTHS, sellThroughView } from './SellThroughNote';
import { priceTableRows } from './priceTableCalc';

const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(`docs/playtest/${f}`, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const p10 = () => load('10/distillery-mvp-standard-y6m11-202611261003.json');
const p153 = () => load('10/distillery-mvp-standard-y13m10-202611270816.json');
const p11 = () => load('11/distillery-mvp-standard-y7m1-202612040614.json');
const byName = (s: GameState, n: string) => s.commerce.products.find((p) => p.name === n)!;
const view = (s: GameState, n: string) => sellThroughView(s, knownState(s), byName(s, n), calendar(s).monthOfYear);

describe('[결정 #424 · #441] 다 팔 값 — 가격표 · D와 같은 셈', () => {
  it('자동 납품 · 공급이 빠듯한 「오크소주」: 올릴 값 · 공급 = 병 + 맞는 원액(나눔)', () => {
    const s = p10();
    const v = view(s, '김포 오크소주')!;
    expect(v.kind).toBe('up');
    expect(v.refill).toBe(matchingCaskBottles(s, byName(s, '김포 오크소주'), CARD_SELL_THROUGH_MONTHS));
    expect(v.refill).toBeGreaterThan(0);
    expect(v.price).toBeGreaterThan(byName(s, '김포 오크소주').price);
  });
  it('자동 납품 · 공급이 넉넉한 「옹기소주」(10차 70 · 상한 없음): 줄이 사라지지 않고 내릴 값을 보인다', () => {
    const s = p10();
    const v = view(s, '김포 옹기소주')!;
    expect(v.kind).toBe('down');
    expect(v.price).toBeLessThan(byName(s, '김포 옹기소주').price);
  });
  it('손 가격 · 자동 납품 끈 제품은 병 재고만으로 센다 — 위로만 찾던 옛 값과 ±100원(양쪽 찾기의 반올림 차)', () => {
    const s = p10();
    const p = byName(s, '김포 싱글몰트 5년');
    const v = view(s, '김포 싱글몰트 5년')!;
    expect(v.kind).toBe('up');
    expect(v.refill).toBe(0);
    if (v.edge !== 'cap') expect(Math.abs(v.price - sellThroughPrice(knownState(s), p.id, calendar(s).monthOfYear, CARD_SELL_THROUGH_MONTHS)!)).toBeLessThanOrEqual(100);
  });
  it('자동 납품을 끈 제품은 공급이 넉넉해도 내릴 값을 보이지 않는다(9차 159개월 「김포 소주」 재고 5,022)', () => {
    const s = load('9/distillery-mvp-standard-y14m4-202611250055.json');
    // 6개월이면 「내릴 값」이라 숨었고, 12개월(#447)이면 「올릴 값」이 된다 — 손 병입 제품의 「올려라」가 세지는 리스크(#447)
    expect(view(s, '김포 소주')?.kind).not.toBe('down');
  });
  it('[같은 숫자] 가격표에서 같은 기간(12개월) · 같은 공급(자동 납품이면 병 + 맞는 원액, 아니면 병만)을 고르면 같은 값', () => {
    for (const s of [p10(), p153(), p11()]) {
      const ks = knownState(s); const moy = calendar(s).monthOfYear;
      const rows = { bottles: priceTableRows(s, ks, moy, {}, CARD_SELL_THROUGH_MONTHS, 'bottles'), withCasks: priceTableRows(s, ks, moy, {}, CARD_SELL_THROUGH_MONTHS, 'withCasks') };
      let n = 0;
      for (const p of s.commerce.products) {
        const v = sellThroughView(s, ks, p, moy);
        if (!v) continue;
        const r = (p.autoRestock ? rows.withCasks : rows.bottles).find((x) => x.id === p.id)!;
        expect(v.price).toBe(r.sellThrough);
        expect(v.refill).toBe(p.autoRestock ? r.caskBottles : 0);
        n++;
      }
      expect(n).toBeGreaterThan(0);
    }
  });
  it('D를 켠 제품은 줄을 숨긴다(정책 설명이 D 기간으로 같은 숫자를 말한다)', () => {
    const s = p153();
    const p = byName(s, '김포 시그니처 블랜드');
    expect(view(s, '김포 시그니처 블랜드')).not.toBeNull();
    p.autoPrice = true; p.pricePolicy = { mode: 'drain' };
    expect(view(s, '김포 시그니처 블랜드')).toBeNull();
  });
  it('I2 — 품질을 가리는 판에서 참 품질만 뒤집어도 모든 제품의 줄이 같다', () => {
    const s = p10();
    const names = s.commerce.products.map((p) => p.name);
    const before = names.map((n) => view(s, n));
    const t = structuredClone(s);
    for (const p of t.commerce.products) p.quality = p.quality >= 60 ? 25 : 95;
    for (const c of t.inventory.casks) if (c.contents) c.contents = { ...c.contents, flavor: {} };
    expect(names.map((n) => view(t, n))).toEqual(before);
  });
});

describe('[결정 #447] 기본 기간 12개월 · 범위 끝이면 「기간을 바꿔 보라」', () => {
  it('카드 기간 = D 기본 기간 = 12개월 · B의 다 팔 값 후보는 6개월 그대로', () => {
    expect(CARD_SELL_THROUGH_MONTHS).toBe(12);
    expect(CARD_SELL_THROUGH_MONTHS).toBe(PRICE_POLICY.drainHorizon);
    expect(SELL_THROUGH_MONTHS).toBe(6);
  });
  it('옆 기간: 바닥이면 더 길게(24) · 상한이면 더 짧게(6) · 끝 칸에서는 없음', () => {
    expect(altHorizon('floor')).toBe(24);
    expect(altHorizon('cap')).toBe(6);
    expect(altHorizon('cap', 6)).toBeNull();
    expect(altHorizon('floor', 36)).toBeNull();
  });
  it('11차 72 「더 퍼스트」: 들어올 통을 빼면 12개월 값이 오너 값(40,000원) ±5% 안이라 줄이 사라진다 · [결정 #464] 들어올 어린 통을 세면 「내릴 값」 20,100원', () => {
    const s = p11();
    const p = byName(s, '김포 더 퍼스트');
    expect(p.price).toBe(40_000);
    // 하한(12개월)보다 어린 통이 없는 판 — [결정 #447] 때의 셈(지금 맞는 통만)
    const noYoung = { ...s, inventory: { ...s.inventory, casks: s.inventory.casks.filter((c) => !c.contents || c.contents.oakMonths >= 12) } };
    expect(view(noYoung, '김포 더 퍼스트')).toBeNull();
    // 어린 통(1 ~ 11개월)이 12개월 안에 범위(12 ~ 24개월)에 들어온다 — 공급 3,725 → 7,817병. 따라가면 석 달 뒤 36,600원으로 돌아온다(mkt-guide-follow.md 7.3절 — 첫 달 출렁임)
    const v = view(s, '김포 더 퍼스트')!;
    expect(v.kind).toBe('down');
    expect(v.refill).toBe(matchingCaskBottles(s, p, CARD_SELL_THROUGH_MONTHS));
    expect(v.refill).toBeGreaterThan(matchingCaskBottles(noYoung, p, CARD_SELL_THROUGH_MONTHS));
  });
  it('10차 153 「시그니처 블랜드」(손 병입): 12개월이면 기준가 × 4 상한 → 6개월 값을 한 줄로 — 가격표에서 6개월을 고른 값과 같다', () => {
    const s = p153();
    const ks = knownState(s); const moy = calendar(s).monthOfYear;
    const v = view(s, '김포 시그니처 블랜드')!;
    expect(v.edge).toBe('cap');
    expect(v.alt?.months).toBe(6);
    const r6 = priceTableRows(s, ks, moy, {}, 6, 'bottles').find((r) => r.name === '김포 시그니처 블랜드')!;
    expect(v.alt!.price).toBe(r6.sellThrough);
    expect(v.alt!.price).toBeLessThan(v.price);
    expect(altHorizonText(v)).toContain('기간을 바꿔 보라 — 6개월이면');
  });
  it('범위 끝이 아니면 한 줄이 없다 · 옆 기간도 같은 끝이면 그렇다고만 말한다', () => {
    expect(altHorizonText({ edge: null, alt: null })).toBeNull();
    expect(altHorizonText({ edge: 'floor', alt: { months: 24, price: 1000, edge: 'floor' } })).toBe(`24개월로 봐도 바닥 값(기준가 × ${PRICE_POLICY.drainMin} · 이익 나는 값 중 높은 쪽)에서도 남는다(공급이 아주 넉넉)`); // [결정 #505] 바닥 배수는 상수를 읽는다
    for (const s of [p10(), p153(), p11()]) {
      for (const p of s.commerce.products) {
        const v = view(s, p.name);
        if (v) expect(v.alt != null).toBe(v.edge != null && altHorizon(v.edge) != null);
      }
    }
  });
});

describe('[결정 #455 ②] 손으로 병입한 제품에도 「내릴 값」 — 24개월 셈으로도 지금 값보다 낮을 때만', () => {
  const p163 = () => load('11/distillery-mvp-standard-y14m8-202612051456.json');
  const p159 = () => load('9/distillery-mvp-standard-y14m4-202611250055.json');
  it('11차 163 「포트캐스크」(손 병입 588병 · 353,400원 · 0병): 내릴 값을 보인다(병만 · 상한 기준가 × 4)', () => {
    const s = p163();
    const p = byName(s, '김포 포트캐스크');
    expect(p.autoRestock ?? 0).toBeFalsy();
    const v = view(s, '김포 포트캐스크')!;
    expect(v.kind).toBe('down');
    expect(v.refill).toBe(0);
    expect(v.supply).toBe(588);
    expect(v.price).toBeLessThan(p.price);
  });
  it('9차 159: 안 팔리는 손 병입 「싱글그레인 3년」(× 3.65 · 달 2 ~ 16병)은 보인다 · 지금 「김포 소주」(5,022병)는 올릴 값', () => {
    const s = p159();
    expect(view(s, '김포 싱글그레인 3년')?.kind).toBe('down');
    expect(view(s, '김포 소주')?.kind).toBe('up');
  });
  it('「김포 소주」 병을 늘려 본다 — 12개월이면 남고 24개월이면 다 팔리는 손 병입 배치(1.2만 병)는 숨고, 24개월로도 남으면(2만 병) 보인다 · 자동 납품이면 1.2만 병도 보인다', () => {
    const s0 = p159(); const moy = calendar(s0).monthOfYear;
    const withStock = (n: number, auto = false): GameState => ({ ...s0, commerce: { ...s0.commerce, products: s0.commerce.products.map((x) => (x.name === '김포 소주' ? { ...x, stockBottles: n, autoRestock: auto ? 1 : x.autoRestock } : x)) } });
    const v = (t: GameState, m: number = CARD_SELL_THROUGH_MONTHS) => sellThroughView(t, knownState(t), byName(t, '김포 소주'), moy, m);
    const price = byName(s0, '김포 소주').price;
    const mid = withStock(12_000);
    expect(v(mid, HAND_BOTTLED_DOWN_MONTHS)?.kind).not.toBe('down'); // 24개월이면 지금 값 이상
    expect(v(mid)).toBeNull(); // 12개월 셈은 내릴 값 자리지만 손 병입이라 숨김
    expect(v(withStock(12_000, true))?.kind).toBe('down'); // 자동 납품 제품은 그대로 보인다
    const big = v(withStock(20_000))!;
    expect(big.kind).toBe('down');
    expect(big.price).toBeLessThan(price);
  });
});
