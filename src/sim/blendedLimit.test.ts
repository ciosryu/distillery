import { describe, expect, it } from 'vitest';
import { blendedLimit } from './economics';

describe('blendedLimit — 블렌디드 비율대로 만들 수 있는 최대 양 (P-MKT-69 · 11차 판 PM 2026-12-08)', () => {
  it('레시피마다 (쓸 수 있는 양 ÷ 몫)의 최솟값 · 목표 상한 없음 · 몫 0은 보지 않음 · 없는 레시피는 0', () => {
    const mix = [{ recipeId: 'R1', share: 0.6 }, { recipeId: 'R2', share: 0.4 }, { recipeId: 'R3', share: 0 }];
    expect(blendedLimit(mix, new Map([['R1', 60], ['R2', 100]]))).toBeCloseTo(100);
    expect(blendedLimit(mix, new Map([['R1', 600], ['R2', 20]]))).toBeCloseTo(50);
    expect(blendedLimit(mix, new Map([['R1', 600]]))).toBe(0);
    expect(blendedLimit([{ recipeId: 'R3', share: 0 }], new Map())).toBe(Infinity);
  });
});
