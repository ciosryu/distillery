// [결정 #462 S3 · P-PROD-85] 품절 제품을 지금 채울 수 있나 — 제품마다 「약 n병」(ARCH 할 일 `stockout` 줄의 재료)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { autoRestockPlan, restockableNow } from './economics';
import type { GameState, Product } from './types';

const load = (f: string): GameState => migrateSave(JSON.parse(readFileSync(`docs/playtest/${f}`, 'utf8')).save)!;
const byName = (s: GameState, name: string): Product => s.commerce.products.find((p) => p.name === name)!;
/** 대조 — 자동 납품 목표를 아주 크게 잡은 계획이 고른 원액으로 나오는 병 수 */
function planBottles(s0: GameState, name: string): number {
  const s = structuredClone(s0);
  const p = byName(s, name);
  p.autoRestock = 6000;
  p.stockBottles = -1e9; // [결정 #544 m2] 위스키 목표는 2개월분 상한 — 「있는 원액을 다 쓰는 계획」을 보려고 목표 대신 모자란 병 수를 크게
  const plan = autoRestockPlan(s, p)!;
  const lpa = plan.components.reduce((t, c) => t + c.liters * (c.source === 'cask' ? s.inventory.casks.find((k) => k.id === c.id)!.contents! : s.inventory.lots.find((l) => l.id === c.id)!).abv, 0);
  return Math.floor(lpa / ((p.bottleMl / 1000) * p.abv));
}

describe('[결정 #462 S3] restockableNow — 품절 제품을 지금 몇 병 채울 수 있나', () => {
  const s10 = load('10/distillery-mvp-standard-y13m10-202611270816.json');
  const s11 = load('11/distillery-mvp-standard-y14m8-202612051456.json');

  it('10차 153개월 — 품절 5종 가운데 자동 납품 규칙으로 채울 수 있는 것은 탱크 소주 하나 · 위스키 넷은 띠 정책이 막아 손 보충으로만(byHand)', () => {
    const soju = restockableNow(s10, byName(s10, '김포 소주'))!;
    expect(soju.vessel).toBe('tank');
    expect(soju.byHand).toBeUndefined();
    expect(Math.abs(soju.bottles - planBottles(s10, '김포 소주'))).toBeLessThanOrEqual(2); // 계획은 1병 여유 · 0.1L 내림
    for (const name of ['김포 블렌더스 초이스', '김포 시그니처 블랜디드', '김포 싱글몰트 12년', '김포 싱글그레인 12년']) {
      const r = restockableNow(s10, byName(s10, name))!;
      expect(r, name).not.toBeNull();
      expect(r.byHand, name).toBe(true);
      expect(r.vessel, name).toBe('cask');
      expect(r.bottles, name).toBeGreaterThan(0);
    }
    // 띠 정책을 끄면 같은 통이 자동으로도 쓰인다
    const off = structuredClone(s10);
    delete off.inventory.agePolicy;
    const r = restockableNow(off, byName(off, '김포 싱글몰트 12년'))!;
    expect(r.byHand).toBeUndefined();
    expect(r.bottles).toBe(restockableNow(s10, byName(s10, '김포 싱글몰트 12년'))!.bottles);
  });

  it('곧 품절인 제품(재고 있음)도 같은 식 — 계획 병 수와 맞는다(위스키 통 · 블렌디드 비율)', () => {
    for (const name of ['김포 더 퍼스트', '김포 블렌디드']) {
      const r = restockableNow(s10, byName(s10, name))!;
      expect(r.vessel).toBe('cask');
      expect(Math.abs(r.bottles - planBottles(s10, name)), name).toBeLessThanOrEqual(Math.max(3, r.sources)); // 통마다 0.1L 내림
    }
  });

  it('11차 163개월 — 품절 7종 가운데 여섯은 맞는 원액이 없다(null) · 「익셉셔널」만 띠 정책을 빼면 채울 수 있다', () => {
    for (const name of ['김포 소주', '김포 옹기소주', '김포 오크소주', '김포 더 퍼스트', '김포 싱글그레인', '김포 시그니처 12년'])
      expect(restockableNow(s11, byName(s11, name)), name).toBeNull();
    expect(restockableNow(s11, byName(s11, '김포 싱글그레인 익셉셔널'))).toMatchObject({ byHand: true, vessel: 'cask' });
  });

  it('I2 — 통 · 탱크 원액의 실제 맛, 제품 참 품질 · 참 향미를 바꿔도 값이 같다(부피 · 도수 · 개월 · 레시피만 읽는다)', () => {
    for (const s0 of [s10, s11]) {
      const s = structuredClone(s0);
      const before = s.commerce.products.map((p) => restockableNow(s, p));
      for (const c of s.inventory.casks) if (c.contents) c.contents = { ...c.contents, flavor: { musty: 30, oak_tannin: 99 } };
      for (const l of s.inventory.lots) l.flavor = { musty: 30 } as typeof l.flavor;
      for (const p of s.commerce.products) { p.quality = 99; p.flavor = { musty: 50 } as Product['flavor']; }
      expect(s.commerce.products.map((p) => restockableNow(s, p))).toEqual(before);
      expect(before.some((x) => x != null)).toBe(true);
    }
  });

  it('상태를 바꾸지 않는다 · 면세 전용처럼 자동 납품 대상이 아닌 제품은 null', () => {
    const before = JSON.stringify(s10);
    for (const p of s10.commerce.products) restockableNow(s10, p);
    expect(JSON.stringify(s10)).toBe(before);
    expect(restockableNow(s10, { ...byName(s10, '김포 소주'), dutyFreeOnly: true } as Product)).toBeNull();
  });
});
