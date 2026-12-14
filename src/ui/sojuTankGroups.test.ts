import { describe, expect, it } from 'vitest';
import { newGame, type SpiritLot } from '../sim';
import { leftoverTail, sojuFillAction, sojuTankGroups } from './sojuTanks';

// [결정 #536] 통입 카드 — 소주는 레시피마다 「전체 nL」 한 줄
const tank = (id: string, recipeId: string, createdMonth: number, volumeL: number, abv = 0.45): SpiritLot =>
  ({ id, kind: 'soju', recipeId, name: `한빛소주 · ${id}`, createdMonth, volumeL, abv, oakMonths: 0, flavor: {}, sourced: false, costPerLPA: 1 } as SpiritLot);

describe('통입 카드 소주 묶음', () => {
  it('같은 레시피 탱크는 한 줄 — 합계 액량 · 오래된 순 · 쉰 개월 범위 · 행동은 lotIds', () => {
    const s = newGame({ seed: 1 });
    s.month = 10;
    s.inventory.lots = [tank('L3', 'R1', 9, 900), tank('L1', 'R1', 2, 26), tank('L2', 'R1', 5, 900, 0.44), tank('X', 'R2', 4, 100)];
    const g = sojuTankGroups(s);
    const r1 = g.find((x) => x.lots.length === 3)!;
    expect(r1.lots.map((l) => l.id)).toEqual(['L1', 'L2', 'L3']);
    expect(r1.lot.volumeL).toBe(1826);
    expect(r1.lot.abv).toBe(0.44); // 가장 낮은 도수 = 통입 도수 상한
    expect(r1.restRange).toEqual([1, 8]);
    expect(sojuFillAction(r1, ['C1'], 0.635)).toEqual({ type: 'fillCasks', lotId: 'L1', lotIds: ['L1', 'L2', 'L3'], caskIds: ['C1'], entryAbv: 0.635 });
    const x = g.find((y) => y.lots.length === 1)!;
    expect(x.id).toBe('tanks:R2'); // 선택 키는 레시피 묶음으로 고정 — 행동은 탱크 하나면 옛 동작(원액 id · lotIds 없음)
    expect(sojuFillAction(x, ['C1'], 0.635)).toEqual({ type: 'fillCasks', lotId: 'X', caskIds: ['C1'], entryAbv: 0.635 });
  });
  it('끝자리 안내 — 몰트는 합친다, 소주는 이어 쓴다', () => {
    expect(leftoverTail('malt')).toBe('다음 통입 때 합칠 수 있다');
    expect(leftoverTail('soju')).toContain('이어 쓴다');
  });
});
