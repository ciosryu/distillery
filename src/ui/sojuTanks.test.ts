import { describe, expect, it } from 'vitest';
import { newGame, type SpiritLot } from '../sim';
import { SOJU_TANKS_SHOWN, sojuTankOptions } from './MvpHome';

// 오너 시험 판(빌드 5a72b74): 통입 끝자리로 남은 26L 소주 탱크가 가장 오래돼, 레시피별 「가장 오래 쉰 탱크 하나만」 목록이 꽉 찬 탱크를 막았다
const tank = (id: string, recipeId: string, createdMonth: number, volumeL: number): SpiritLot =>
  ({ id, kind: 'soju', recipeId, name: `한빛소주 · ${id}`, createdMonth, volumeL, abv: 0.45, oakMonths: 0, flavor: {} } as unknown as SpiritLot);

describe('통입 목록 — 소주 탱크', () => {
  it('같은 레시피 탱크를 모두 오래된 순으로 보인다(끝자리 26L 뒤의 꽉 찬 탱크도)', () => {
    const s = newGame({ seed: 1 });
    s.inventory.lots = [tank('L3', 'R1', 5, 900), tank('L1', 'R1', 2, 26), tank('L2', 'R1', 4, 900)];
    const { shown, info } = sojuTankOptions(s);
    expect(shown.map((l) => l.id)).toEqual(['L1', 'L2', 'L3']);
    expect(info.get('L1')).toEqual({ rank: 0, count: 3, more: 0 });
  });
  it(`레시피마다 위 ${SOJU_TANKS_SHOWN}개 · 마지막 줄에 「외 n개」`, () => {
    const s = newGame({ seed: 1 });
    s.inventory.lots = Array.from({ length: SOJU_TANKS_SHOWN + 3 }, (_, i) => tank(`T${i}`, 'R1', i, 500)).concat(tank('X', 'R2', 1, 100));
    const { shown, info } = sojuTankOptions(s);
    expect(shown.filter((l) => l.recipeId === 'R1')).toHaveLength(SOJU_TANKS_SHOWN);
    expect(info.get(`T${SOJU_TANKS_SHOWN - 1}`)!.more).toBe(3);
    expect(info.get('X')).toEqual({ rank: 0, count: 1, more: 0 });
  });
});
