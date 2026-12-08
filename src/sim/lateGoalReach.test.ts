// [결정 #480] R5 — 15 · 18년 후반 목표의 「가장 빨리 닿는 달」(가장 오래된 적격 통 기준 · 화면만 · 보상 · 판정 없음)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { AGED_GOAL_MONTHS, lateGoalEarliest } from './lateGoals';
import { caskEligibility } from './ledger';
import { vesselMaterial } from './maturation';
import type { GameState } from './types';

const load = (p: string): GameState => {
  const r = parsePlayFile(readFileSync(p, 'utf8'));
  if ('error' in r) throw new Error(r.error);
  return r.save;
};
const SAVES = {
  s7: 'docs/playtest/7/distillery-mvp-standard-y13m12-202611201440.json',
  s10: 'docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json',
  s11: 'docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json',
};

describe('[결정 #480] 후반 목표 — 가장 빨리 닿는 달', () => {
  it('11차 163개월: 열린 「15년 첫 출하」는 333개월(가장 오래된 적격 몰트 통 10개월) — 15년 측정 창 뒤', () => {
    const s = load(SAVES.s11);
    expect(lateGoalEarliest(s, 'aged15_sold')).toEqual({ month: 333, fromNewFill: false, afterWindow: true });
    expect(lateGoalEarliest(s, 'aged18_sold')?.month).toBe(369);
  });
  it('7 · 10 · 11차: 가장 오래된 적격 통의 목재 개월로 센다(목재 말고는 적격인 통만)', () => {
    for (const p of Object.values(SAVES)) {
      const s = load(p);
      const oldest = Math.max(...s.inventory.casks.filter((c) => c.contents && vesselMaterial(c) === 'wood' && caskEligibility(s, c, 0).eligible).map((c) => caskEligibility(s, c, 0).woodMonths));
      const e = lateGoalEarliest(s, 'aged15_sold')!;
      expect(e.month).toBe(s.month + Math.max(0, AGED_GOAL_MONTHS.aged15_sold - oldest));
      expect(e.afterWindow).toBe(e.month >= s.scenario!.goal.months);
    }
  });
  it('적격 통이 없으면 「지금 통에 넣으면」 닿는 달', () => {
    const s = load(SAVES.s10);
    const empty = { ...s, inventory: { ...s.inventory, casks: s.inventory.casks.map((c) => ({ ...c, contents: undefined })) } } as GameState;
    expect(lateGoalEarliest(empty, 'aged15_sold')).toEqual({ month: s.month + 180, fromNewFill: true, afterWindow: true });
  });
  it('나무 아닌 용기(옹기)는 목재 개월이 오르지 않아 모자라면 후보가 아니다 — 판정(agedSold)과 같은 셈', () => {
    const s = load(SAVES.s11);
    const onggi = s.inventory.casks.find((c) => c.contents && vesselMaterial(c) !== 'wood' && caskEligibility(s, c, 0).eligible);
    expect(onggi).toBeDefined(); // 11차 163: 적격 몰트가 든 옹기 하나(목재 0개월)
    const only = { ...s, inventory: { ...s.inventory, casks: [onggi!] } } as GameState;
    expect(lateGoalEarliest(only, 'aged15_sold')).toEqual({ month: s.month + 180, fromNewFill: true, afterWindow: true });
    const aged = { ...s, inventory: { ...s.inventory, casks: [{ ...onggi!, contents: { ...onggi!.contents!, oakMonths: 180, components: onggi!.contents!.components?.map((x) => ({ ...x, woodMonths: 180 })) } }] } } as GameState;
    expect(lateGoalEarliest(aged, 'aged15_sold')).toEqual({ month: s.month, fromNewFill: false, afterWindow: false });
  });
  it('연수 목표가 아니면 없다', () => {
    const s = load(SAVES.s10);
    for (const id of ['ladder_mid', 'lounge_3', 'flagship_300'] as const) expect(lateGoalEarliest(s, id)).toBeNull();
  });
});
