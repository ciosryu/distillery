// [결정 #437 ②] 「조건으로 자동 납품」 — 자동 납품이 제품의 향미 방향(지금 맛 유지 · 통 계열)으로 채운다. 설계 docs/design/prod-restock-blend.md §9 · §18
// 고르기 몸통은 손 보충 「자동으로 골라 담기」(#437 ①)와 같다 — 같은 조건 · 같은 병 수면 담는 통과 L가 같다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { advanceMonth, applyAction } from './index';
import { caskFamily } from './agedCombos';
import { autoRestockCeiling, autoRestockFlavor, autoRestockFlavorChoices, autoRestockFloor, autoRestockPlan, autoRestockQualityChoices, autoRestockRangeChoices, autoRestockShortReason } from './economics';
import { restockAutoPick } from './restockAutoPick';
import { restockFlavorOf, type RestockFlavor } from './restockFlavor';
import type { GameState, Product } from './types';

/** 10차 70개월 세이브 — 「김포 와인 바리끄」 P407(통 구성 기록: 올로로소 98% · 버번 2%) · 「김포 더 퍼스트」 P277 · 「김포 싱글그레인」 P291(품질 하한 60 · 와인 계열 통 없음) */
const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json', 'utf8')).save)!;
const prod = (s: GameState, id: string): Product => s.commerce.products.find((p) => p.id === id)!;
const famOf = (s: GameState, id: string) => caskFamily(s.inventory.casks.find((c) => c.id === id)!);
/** 자동 납품 3개월분을 켜고 향미 방향을 싣는다(지금 통 범위는 그대로) */
const turnOn = (s: GameState, id: string, flavor: unknown) => {
  const p = prod(s, id);
  const base = p.autoRestockSource ?? { vessel: 'oak' as const, months: autoRestockFloor(s, p) };
  return applyAction(s, { type: 'setAutoRestock', productId: id, months: 3, ...(flavor === undefined ? {} : { source: { ...base, flavor } as Product['autoRestockSource'] }) });
};
const comps = (s: GameState, id: string) => autoRestockPlan(s, prod(s, id))!.components.map((c) => [c.id, c.liters]);

describe('[결정 #437 ②] 조건으로 자동 납품 — 향미 방향', () => {
  it('향미 방향이 없으면 지금 그대로(어린 통부터 한 통) · 메모에 방법 말이 없다', () => {
    const s = turnOn(load(), 'P407', undefined).state;
    const plan = autoRestockPlan(s, prod(s, 'P407'))!;
    expect(plan.how).toBeUndefined();
    expect(plan.components.map((c) => c.id)).toEqual(['K206']);
    const notes = advanceMonth(s).history.reports.at(-1)!.notes.filter((n) => n.startsWith('자동 납품 「김포 와인 바리끄」'));
    expect(notes).toEqual(['자동 납품 「김포 와인 바리끄」 +63병 (목표 383병 = 3개월분, 원액 K206)']);
  });

  it('지금 맛 유지 — 블렌더 계획으로 여러 통을 섞고(통 구성 기록의 계열 안에서) 메모에 「지금 맛 유지 · 원액 …」', () => {
    const r = turnOn(load(), 'P407', { kind: 'keep' });
    expect(r.error).toBeUndefined();
    expect(r.message).toContain('섞는 법 「지금 맛 유지」'); // 알림이 「어린 통부터 쓴다」고 말하지 않는다
    expect(turnOn(load(), 'P407', undefined).message ?? '').not.toContain('섞는 법');
    const s = r.state;
    expect(autoRestockFlavor(s, prod(s, 'P407'))).toEqual({ kind: 'keep' });
    const plan = autoRestockPlan(s, prod(s, 'P407'))!;
    expect(plan.how).toBe('지금 맛 유지');
    expect(plan.components.length).toBeGreaterThan(1);
    // 통 구성 기록의 계열(셰리 · 버번)만 — 와인 · 포트 계열 통은 쓰지 않는다
    expect(plan.components.every((c) => famOf(s, c.id) !== 'wine')).toBe(true);
    const after = advanceMonth(s);
    const note = after.history.reports.at(-1)!.notes.find((n) => n.startsWith('자동 납품 「김포 와인 바리끄」 +'))!;
    expect(note).toContain('지금 맛 유지 · 원액 ');
    expect(note).toMatch(/\+6\d병 \(목표 383병 = 3개월분, 지금 맛 유지 · 원액 K\d+, K\d+/);
  });

  it('통 계열 — 그 계열 통만 쓴다 · 손 보충 「자동으로 골라 담기」와 담는 통 · L가 같다', () => {
    for (const flavor of [{ kind: 'keep' }, { kind: 'family', family: 'sherry' }, { kind: 'family', family: 'wine' }] as RestockFlavor[]) {
      for (const id of ['P407', 'P277']) {
        const s = turnOn(load(), id, flavor).state;
        const p = prod(s, id);
        const plan = autoRestockPlan(s, p)!;
        if (flavor.kind === 'family') expect(new Set(plan.components.map((c) => famOf(s, c.id)))).toEqual(new Set([flavor.family]));
        const ceil = autoRestockCeiling(s, p);
        const hand = restockAutoPick(s, p, { minMonths: autoRestockFloor(s, p), ...(Number.isFinite(ceil) ? { maxMonths: ceil } : {}), flavor, bottles: plan.need + 1 });
        expect(hand.error).toBeUndefined();
        expect(hand.components.map((x) => [x.caskId, x.liters])).toEqual(plan.components.map((c) => [c.id, c.liters]));
      }
    }
  });

  it('샘플 기록이 없으면 어린 통부터로 물러난다 — 자동 납품이 멈추지 않고 메모가 까닭을 말한다', () => {
    const s = turnOn(load(), 'P407', { kind: 'family', family: 'sherry' }).state;
    const withReads = comps(s, 'P407');
    for (const c of s.inventory.casks) delete c.sampleLog;
    const plan = autoRestockPlan(s, prod(s, 'P407'))!;
    expect(plan.how).toBe('셰리 계열 — 샘플 기록이 있는 통이 없어 어린 통부터');
    expect(plan.components.length).toBeGreaterThan(0);
    expect(plan.components.every((c) => famOf(s, c.id) === 'sherry')).toBe(true); // 물러나도 계열은 지킨다
    expect(plan.components.map((c) => [c.id, c.liters])).not.toEqual(withReads);
    expect(advanceMonth(s).history.reports.at(-1)!.notes.some((n) => n.includes('셰리 계열 — 샘플 기록이 있는 통이 없어 어린 통부터 · 원액 '))).toBe(true);
  });

  it('그 계열에 쓸 통이 없으면 채우지 않고 「향미 방향 「…」에 맞는 통이 없다」 — 다른 계열로 대신하지 않는다', () => {
    const s = turnOn(load(), 'P291', { kind: 'family', family: 'wine' }).state;
    expect(autoRestockPlan(s, prod(s, 'P291'))).toBeNull();
    expect(autoRestockShortReason(s, prod(s, 'P291'))).toContain('향미 방향 「와인 · 포트 계열」에 맞는 통이 없다');
    const notes = advanceMonth(s).history.reports.at(-1)!.notes;
    expect(notes.some((n) => n.startsWith('자동 납품 「김포 싱글그레인」 — 쓸 원액이 없어 못 채웠다') && n.includes('향미 방향'))).toBe(true);
  });

  it('setAutoRestock — 모르는 꼴은 거절 · 옛 판은 고를 수 없다 · 범위 · 품질을 바꿔도 향미 방향은 남는다', () => {
    expect(turnOn(load(), 'P407', { kind: 'bad' }).error).toContain('향미 방향');
    expect(turnOn(load(), 'P407', { kind: 'family', family: 'peat' }).error).toContain('향미 방향');
    expect(restockFlavorOf({ kind: 'family', family: 'peat' })).toBeNull();
    const legacy = { ...load(), rulesVersion: 'legacy-v15' } as GameState;
    expect(turnOn(legacy, 'P407', { kind: 'keep' }).error).toBeTruthy();
    legacy.commerce.products.find((p) => p.id === 'P407')!.autoRestockSource = { vessel: 'oak', months: 36, flavor: { kind: 'keep' } };
    expect(autoRestockFlavor(legacy, prod(legacy, 'P407'))).toBeNull(); // 옛 판은 읽지도 않는다
    const s = turnOn(load(), 'P291', { kind: 'keep' }).state; // P291: 12 ~ 24개월 · 품질 60
    expect(prod(s, 'P291').autoRestockSource).toEqual({ vessel: 'oak', months: 12, maxMonths: 24, minKnownQuality: 60, flavor: { kind: 'keep' } });
    expect(autoRestockRangeChoices(s, prod(s, 'P291')).every((c) => c.source?.flavor?.kind === 'keep')).toBe(true);
    expect(autoRestockQualityChoices(s, prod(s, 'P291')).every((c) => c.source.flavor?.kind === 'keep')).toBe(true);
    // 옛 하한 고르기(minMonths)로 범위 하한을 바꿔도 남는다
    const moved = applyAction(s, { type: 'setAutoRestock', productId: 'P291', months: 3, minMonths: 24 }).state;
    expect(prod(moved, 'P291').autoRestockSource?.flavor).toEqual({ kind: 'keep' });
  });

  it('「섞는 법」 선택지 — 어린 통부터 · 지금 맛 유지 · 계열 셋 · 다른 조건이 없으면 첫 칸은 null(지금 규칙으로)', () => {
    const s = load();
    const plain = autoRestockFlavorChoices(s, prod(s, 'P407')); // 통 범위를 고르지 않은 제품
    expect(plain.map((c) => c.label)).toEqual(['어린 통부터(지금 규칙)', '지금 맛 유지', '버번 · 새 통 계열', '셰리 계열', '와인 · 포트 계열']);
    expect(plain[0]!.source).toBeNull();
    expect(plain[3]!.source).toEqual({ vessel: 'oak', months: autoRestockFloor(s, prod(s, 'P407')), flavor: { kind: 'family', family: 'sherry' } });
    expect(plain[3]!.available).toBeLessThan(plain[0]!.available);
    expect(plain[1]!.available).toBeLessThan(plain[0]!.available); // 통 구성 기록에 없는 와인 계열 통이 빠진다
    const ranged = autoRestockFlavorChoices(s, prod(s, 'P291')); // 범위 · 품질 하한이 있는 제품 — 첫 칸은 그 범위에서 향미만 뺀 것
    expect(ranged[0]!.source).toEqual({ vessel: 'oak', months: 12, maxMonths: 24, minKnownQuality: 60 });
    // 고른 칸의 source를 그대로 보내면 켜지고, 첫 칸을 보내면 풀린다
    const on = applyAction(s, { type: 'setAutoRestock', productId: 'P407', months: 3, source: plain[3]!.source }).state;
    expect(autoRestockFlavor(on, prod(on, 'P407'))).toEqual({ kind: 'family', family: 'sherry' });
    const off = applyAction(on, { type: 'setAutoRestock', productId: 'P407', months: 3, source: autoRestockFlavorChoices(on, prod(on, 'P407'))[0]!.source }).state;
    expect(autoRestockFlavor(off, prod(off, 'P407'))).toBeNull();
    expect(comps(off, 'P407')).toEqual(comps(turnOn(load(), 'P407', undefined).state, 'P407'));
  });
});
