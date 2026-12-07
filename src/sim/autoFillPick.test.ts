// [결정 #462 R3 · P-PROD-86 (가)] 자동 통입 원액별 통 고르기 — 원액(몰트 · 그레인)마다 쓸 나무 통 종류 · 빈 통 순서
// 11차 판: 자동 통입을 켠 뒤에도 통의 6할을 손으로 채웠고, 72개월 숙성고의 그레인 38통 중 34통이 버번 · 몰트는 55통 중 27통이 버번 아닌 통이었다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyAction } from './index';
import { migrateSave } from './migrate';
import { advanceMonth } from './step';
import { AUTO_FILL_IDLE_HEAD, AUTO_FILL_PICK_HEAD, autoFillCasksFor, autoFillPick, autoFillPlan, autoFillPreview } from './autoFill';
import type { AutoFillSettings, GameState } from './types';

/** 11차 72개월 세이브 — 탱크 몰트 476 · 375L · 그레인 395L, 빈 나무 통: ex-버번 12(새 2) · 올로로소 벗 2 · 버진 오크 1 */
const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')).save)!;
const typeOf = (s: GameState, id: string) => s.inventory.casks.find((c) => c.id === id)!.typeId;
const planTypes = (s: GameState, cfg: AutoFillSettings, kind: string) => autoFillPlan(s, cfg).filter((x) => x.lot.kind === kind).flatMap((x) => x.caskIds.map((id) => typeOf(s, id)));
const BASE: AutoFillSettings = { kinds: ['malt', 'grain'] };

describe('[결정 #462 R3] 자동 통입 원액별 통 고르기', () => {
  it('고르지 않으면 계획이 그대로다 — casksFor 없음 · 빈 객체 · 빈 칸 모두 같은 통 · 같은 순서', () => {
    const s = load();
    const plain = autoFillPlan(s, BASE).map((x) => [x.lot.id, x.caskIds, x.heldL, x.leftL]);
    for (const casksFor of [{}, { malt: {} }, { malt: { types: [] }, grain: {} }] as AutoFillSettings['casksFor'][])
      expect(autoFillPlan(s, { ...BASE, casksFor }).map((x) => [x.lot.id, x.caskIds, x.heldL, x.leftL])).toEqual(plain);
    expect(autoFillPick(s, { ...BASE, casksFor: { malt: { types: [] } } }, 'malt')).toBeNull();
    expect(plain.some((x) => (x[1] as string[]).length > 0)).toBe(true);
  });

  it('그레인 → ex-버번만: 그레인은 버번 통에만 들어가고, 고른 원액이 그 통을 먼저 잡는다(몰트가 버번을 다 써도 그레인이 빈손이 되지 않는다)', () => {
    const s = load();
    const cfg: AutoFillSettings = { ...BASE, casksFor: { grain: { types: ['ex_bourbon_barrel'] } } };
    const grain = planTypes(s, cfg, 'grain');
    expect(grain.length).toBeGreaterThan(0);
    expect(new Set(grain)).toEqual(new Set(['ex_bourbon_barrel']));
    // 버번 통을 그레인 몫만 남기고 지워도 그레인이 먼저 잡는다 — 몰트는 남은 통(올로로소 · 버진 오크)으로 간다
    const few = structuredClone(s);
    const keep = new Set(autoFillPlan(s, cfg).filter((x) => x.lot.kind === 'grain').flatMap((x) => x.caskIds));
    few.inventory.casks = few.inventory.casks.filter((c) => c.contents || c.typeId !== 'ex_bourbon_barrel' || keep.has(c.id));
    expect(planTypes(few, cfg, 'grain')).toEqual(grain);
    expect(planTypes(few, cfg, 'malt').every((t) => t !== 'ex_bourbon_barrel')).toBe(true);
    // 고르지 않았을 때는 오래된 원액(몰트)이 버번을 먼저 쓴다 — 그레인이 버번을 못 받는다
    expect(planTypes(few, BASE, 'grain').includes('ex_bourbon_barrel')).toBe(false);
  });

  it('원액별 순서: 몰트는 재사용 통 먼저 · 그레인은 새 통 먼저(설정의 prefer보다 앞선다)', () => {
    const s = load();
    const cfg: AutoFillSettings = { ...BASE, prefer: 'new', casksFor: { malt: { prefer: 'used' }, grain: { types: ['ex_bourbon_barrel'], prefer: 'new' } } };
    const fills = (kind: string) => autoFillCasksFor(s, cfg, kind).map((c) => Number(c.fills > 0));
    expect(fills('malt')[0]).toBe(1);
    expect(fills('grain')[0]).toBe(0);
    expect([...fills('malt')].sort((a, b) => b - a)).toEqual(fills('malt'));
    expect([...fills('grain')].sort((a, b) => a - b)).toEqual(fills('grain'));
    // 소주 · 옛 판은 읽지 않는다
    expect(autoFillPick(s, cfg, 'soju')).toBeNull();
    expect(autoFillPick({ ...s, rulesVersion: 'legacy-v15' } as GameState, cfg, 'malt')).toBeNull();
  });

  it('고른 통 종류의 빈 통이 없다 → 「자동 통입 — 고른 통 없음: 그레인 nL …」 한 줄 · 다른 빈 통은 쓰지 않는다 · 몰트는 그대로 들어간다', () => {
    const s0 = load();
    const cfg: AutoFillSettings = { ...BASE, casksFor: { grain: { types: ['port_pipe'] } } };
    expect(s0.inventory.casks.some((c) => !c.contents && c.typeId === 'port_pipe')).toBe(false);
    const row = autoFillPlan(s0, cfg).find((x) => x.lot.kind === 'grain')!;
    expect(row.caskIds).toEqual([]);
    expect(row.pickShort!.otherEmpty).toBeGreaterThan(0);
    const pv = autoFillPreview(s0, cfg);
    expect(pv.pickLeftL).toBeCloseTo(row.leftL, 6);
    expect(pv.leftL).toBeGreaterThanOrEqual(pv.pickLeftL!); // 할 일 「통입 대기」(ARCH alerts)가 읽는 leftL에 들어 있다
    let s = applyAction(s0, { type: 'setAutoFill', settings: cfg }).state;
    expect(s.inventory.autoFill!.casksFor).toEqual({ grain: { types: ['port_pipe'] } });
    const grainBefore = s.inventory.casks.filter((c) => c.contents?.kind === 'grain').length;
    const maltBefore = s.inventory.casks.filter((c) => c.contents?.kind === 'malt').length;
    s = advanceMonth(s);
    const notes = s.history.reports.at(-1)!.notes.filter((x) => x.startsWith('자동 통입'));
    const pick = notes.filter((x) => x.startsWith(AUTO_FILL_PICK_HEAD));
    expect(pick).toHaveLength(1);
    expect(pick[0]).toMatch(/^자동 통입 — 고른 통 없음: 그레인 [\d,]+L가 탱크에 남았다\. 이 원액에 고른 통\(포트 파이프 650L\)의 빈 통이 없다 — 다른 빈 나무 통 \d+개는 쓰지 않았다/);
    expect(notes.some((x) => x.startsWith(AUTO_FILL_IDLE_HEAD) || x.startsWith('자동 통입 못 함'))).toBe(false);
    expect(notes.some((x) => /^자동 통입 \d+통/.test(x) && !x.includes('빈 통이 모자라'))).toBe(true);
    expect(s.inventory.casks.filter((c) => c.contents?.kind === 'grain').length).toBe(grainBefore);
    expect(s.inventory.casks.filter((c) => c.contents?.kind === 'malt').length).toBeGreaterThan(maltBefore);
  });

  it('고른 통이 없어도 다른 빈 통을 꽉 채우지 못할 끝자리면 「고른 통 없음」이 아니다 — 여느 끝자리처럼 탱크에 둔다', () => {
    const s = load();
    const lot = s.inventory.lots.find((l) => l.kind === 'grain')!;
    const cfg: AutoFillSettings = { kinds: ['grain'], casksFor: { grain: { types: ['port_pipe'] } } };
    lot.volumeL = 60; // 200L 통(통입 도수 63.5%)을 채우지 못한다 — 계획만 본다(상태를 진행하지 않는다)
    const row = autoFillPlan(s, cfg).find((x) => x.lot.id === lot.id)!;
    expect(row.pickShort).toBeUndefined();
    expect(row.leftL).toBe(0);
    expect(row.heldL).toBeCloseTo(60, 6);
  });

  it('setAutoFill — 나무 통 종류만 남기고(옹기 · 모르는 종류 버림) 빈 칸은 적지 않는다 · 옛 판은 지운다', () => {
    const s = load();
    const set = (g: GameState, casksFor: unknown) => applyAction(g, { type: 'setAutoFill', settings: { casksFor } as AutoFillSettings }).state.inventory.autoFill!;
    expect(set(s, { malt: { types: ['oloroso_butt', 'onggi_jar', 'nope', 'oloroso_butt'], prefer: 'used' }, grain: { types: ['onggi_jar'] }, soju: { types: ['ex_bourbon_barrel'] } }).casksFor)
      .toEqual({ malt: { types: ['oloroso_butt'], prefer: 'used' }, soju: { types: ['ex_bourbon_barrel'], maxCasks: 1 } }); // 소주 키는 [결정 #470 R8] 「소주 → 나무 통」(sojuWoodAutoFill.test.ts)
    expect(set(s, { malt: {}, grain: { prefer: 'bad' } }).casksFor).toBeUndefined();
    expect(set({ ...s, rulesVersion: 'legacy-v15' } as GameState, { malt: { types: ['oloroso_butt'] } }).casksFor).toBeUndefined();
  });
});
