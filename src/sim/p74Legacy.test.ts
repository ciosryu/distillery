// [결정 #543 · #546] p74 — 품절 달 판매 평균(`salesEma`)을 줄이지 않는다. 옛 판(legacy-v15)은 옛 동작(×0.7) 그대로(옛 판 보존 · X0L 바이트 동일)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../store/playlog';
import { runSales } from './market';
import { mulberry32 } from './rng';
import { rulesVersionOf } from './rules';
import type { GameState } from './types';

const load = (): GameState => {
  const r = parsePlayFile(readFileSync('docs/playtest/save84/distillery-final-04404a2-standard-m084.json', 'utf8'));
  if ('error' in r) throw new Error(r.error);
  return r.save;
};
const emaAfterStockout = (s: GameState): number => {
  const p = s.commerce.products[0]!;
  p.stockBottles = 0;
  p.salesEma = 100;
  runSales(s, mulberry32(1), 1);
  expect(p.lastMonthSold).toBe(0);
  return p.salesEma!;
};

describe('[결정 #543] 품절 달 판매 평균', () => {
  it('v16 판: 줄이지 않는다', () => {
    const s = load();
    expect(rulesVersionOf(s)).toBe('v16');
    expect(emaAfterStockout(s)).toBe(100);
  });
  it('옛 판(legacy-v15): ×0.7 그대로', () => {
    const s = load();
    s.rulesVersion = 'legacy-v15';
    expect(emaAfterStockout(s)).toBeCloseTo(70, 9);
  });
});
