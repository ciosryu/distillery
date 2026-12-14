import { describe, expect, it } from 'vitest';
import { advanceMonths, applyAction, newGame, type GameState, type SpiritLot } from './index';
import { CASKS } from './content/catalog';

// [결정 #536] 소주 탱크 이어 통입 — 오너 시험 판: 「탱크 3개 중 1개 이딴 식으로 하지 말고 전체 xxxL에서」
const lpa = (l: Pick<SpiritLot, 'volumeL' | 'abv'>) => l.volumeL * l.abv;

function withSojuTanks(): { s: GameState; tanks: SpiritLot[] } {
  let s = newGame({ seed: 2 });
  const soju = s.production.recipes.find((r) => r.kind === 'soju')!;
  s = applyAction(s, { type: 'setOrder', recipeId: soju.id, batchesPerMonth: 1 }).state;
  while (s.inventory.lots.filter((l) => l.recipeId === soju.id).length < 3) s = advanceMonths(s, 1);
  s = applyAction(s, { type: 'setOrder', recipeId: soju.id, batchesPerMonth: 0 }).state;
  const tanks = s.inventory.lots.filter((l) => l.recipeId === soju.id).sort((a, b) => a.createdMonth - b.createdMonth);
  // 가장 오래된 탱크를 끝자리(26L)로 — 오너 판과 같은 모양
  s.inventory.lots = s.inventory.lots.map((l) => (l.id === tanks[0]!.id ? { ...l, volumeL: 26, ...(l.components?.length ? { components: l.components.map((e) => ({ ...e, contribLPA: (e.contribLPA * 26) / l.volumeL, costKRW: (e.costKRW * 26) / l.volumeL })) } : {}) } : l));
  // 빈 옹기 넉넉히
  const proto = { ...s.inventory.casks[0]!, contents: undefined, filledMonth: undefined, slot: undefined, fills: 0, contamination: undefined, contaminationKnown: undefined, typeId: 'onggi_jar' as const, sizeL: CASKS.onggi_jar.sizeL, activity: 0, seasoning: 0 };
  for (let i = 0; i < 12; i++) s.inventory.casks.push({ ...proto, id: `OG${i}` });
  return { s, tanks: s.inventory.lots.filter((l) => l.recipeId === soju.id).sort((a, b) => a.createdMonth - b.createdMonth) };
}

describe('소주 탱크 이어 통입 (fillCasks lotIds · 결정 #536)', () => {
  it('오래된 탱크부터 이어 써서 통을 꽉 채운다 — 끝자리는 가장 새 탱크에 · 알코올 보존', () => {
    const { s, tanks } = withSojuTanks();
    const total = tanks.reduce((t, l) => t + lpa(l), 0);
    const entry = Math.min(0.635, ...tanks.map((l) => l.abv));
    const fullCasks = Math.floor(total / (200 * entry));
    const ids = Array.from({ length: fullCasks }, (_, i) => `OG${i}`);
    const r = applyAction(s, { type: 'fillCasks', lotId: tanks[0]!.id, lotIds: tanks.map((l) => l.id), caskIds: ids, entryAbv: 0.635 });
    expect(r.error).toBeUndefined();
    const casks = r.state.inventory.casks.filter((c) => ids.includes(c.id));
    for (const c of casks) expect(c.contents!.volumeL).toBeCloseTo(200, 6); // 탱크 경계에서도 꽉 찬다
    expect(casks[0]!.contents!.name).toContain('탱크 2개'); // 26L + 다음 탱크
    const left = r.state.inventory.lots.filter((l) => tanks.some((t) => t.id === l.id));
    expect(left.map((l) => l.id)).toEqual([tanks[2]!.id]); // 끝자리는 가장 새 탱크
    const after = casks.reduce((t, c) => t + lpa(c.contents!), 0) + left.reduce((t, l) => t + lpa(l), 0);
    expect(after).toBeCloseTo(total, 6);
  });

  it('섞인 통의 기록 — 원가 · 원장은 LPA 가중, 생산 달은 가장 새 탱크, 오래 쉰 원액 몫이 향에 남는다', () => {
    const { s, tanks } = withSojuTanks();
    const r = applyAction(s, { type: 'fillCasks', lotId: tanks[0]!.id, lotIds: tanks.map((l) => l.id), caskIds: ['OG0'], entryAbv: 0.635 });
    const c = r.state.inventory.casks.find((x) => x.id === 'OG0')!.contents!;
    expect(c.createdMonth).toBe(tanks[1]!.createdMonth);
    const ledgerLPA = (c.components ?? []).reduce((t, e) => t + e.contribLPA, 0);
    if (c.components?.length) expect(ledgerLPA).toBeCloseTo(lpa(c), 6); // R2
    const caskShare = (CASKS.onggi_jar.price / 3) / lpa(c);
    const a = lpa(tanks[0]!), b = lpa(c) - a;
    expect(c.costPerLPA - caskShare).toBeCloseTo((tanks[0]!.costPerLPA * a + tanks[1]!.costPerLPA * b) / (a + b), 6);
  });

  it('탱크 하나(lotIds 하나)면 옛 동작과 같다', () => {
    const { s, tanks } = withSojuTanks();
    const one = applyAction(structuredClone(s), { type: 'fillCasks', lotId: tanks[1]!.id, caskIds: ['OG0', 'OG1'], entryAbv: 0.635 });
    const via = applyAction(structuredClone(s), { type: 'fillCasks', lotId: tanks[1]!.id, lotIds: [tanks[1]!.id], caskIds: ['OG0', 'OG1'], entryAbv: 0.635 });
    expect(JSON.stringify(via.state)).toBe(JSON.stringify(one.state));
  });

  it('다른 레시피 · 몰트 탱크는 이어 쓰지 않는다', () => {
    const { s, tanks } = withSojuTanks();
    const malt: SpiritLot = { ...tanks[1]!, id: 'LM', kind: 'malt', recipeId: 'other' };
    s.inventory.lots.push(malt);
    const r = applyAction(s, { type: 'fillCasks', lotId: tanks[0]!.id, lotIds: [tanks[0]!.id, 'LM'], caskIds: ['OG0'], entryAbv: 0.635 });
    expect(r.error).toBeTruthy();
  });
});
