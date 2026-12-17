// [결정 #541] R2 — v16은 자동 통입을 생산 뒤(뉴메이크 자동 납품 · 방문객보다 먼저) · [결정 #542] R0 — 새 판(v16)은 자동 통입을 켠 채 시작
import { describe, expect, it } from 'vitest';
import { advanceMonth, applyAction, newScenarioGame, type GameState } from './index';

const start = (rules?: 'legacy-v15') => {
  let s: GameState = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed: 1, ...(rules ? { rules } : {}) });
  const malt = s.production.recipes.find((r) => r.kind === 'malt')!;
  s = applyAction(s, { type: 'setOrder', recipeId: malt.id, batchesPerMonth: 2 }).state;
  s = applyAction(s, { type: 'setAutoFill', settings: {} }).state;
  return s;
};
const filled = (s: GameState) => s.inventory.casks.filter((c) => c.contents && !c.contents.sourced && c.contents.kind === 'malt').length;

describe('[결정 #542] R0 새 판 자동 통입', () => {
  it('v16 새 판은 켠 채(기본 설정) · 옛 판은 꺼진 채', () => {
    expect(newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 1 }).inventory.autoFill).toEqual({});
    expect(newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 1, rules: 'legacy-v15' }).inventory.autoFill).toBeUndefined();
  });
});

describe('[결정 #541] R2 자동 통입은 생산 뒤', () => {
  // 첫 달 몰트(약 170L)는 통 하나를 꽉 채우지 못해 탱크에 둔다(꽉 차는 통만 · #372). 둘째 달: v16은 그달 원액까지 합쳐 넣고, 옛 판은 생산 앞이라 지난달 몫만 본다
  const tank = (s: GameState) => s.inventory.lots.filter((l) => l.kind === 'malt').reduce((t, l) => t + l.volumeL, 0);
  it('v16: 둘째 달에 그달 원액까지 통에 들어가 탱크가 옛 판보다 적다', () => {
    const v16 = advanceMonth(advanceMonth(start()));
    const old = advanceMonth(advanceMonth(start('legacy-v15')));
    expect(filled(v16)).toBeGreaterThan(0);
    expect(tank(v16)).toBeLessThan(tank(old));
  });
});
