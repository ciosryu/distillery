// [결정 #470 R8 · P-PROD-95] 자동 통입 「소주 → 나무 통」 — 켜야 동작(기본 끔 · `casksFor.soju` 키) · v16만 · 몰트 · 그레인이 통을 먼저 잡는다 ·
// 한 번에 n통까지 · 탱크 소주 제품 몫은 남김 · [결정 #425] 「소주 → 옹기」와 따로
// 12차 판: 자동 통입을 켠 뒤에도 소주를 나무 통 10개에 손으로 넣었다(오너: 「소주 나무통에 넣으려고(오크소주)」)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { applyAction } from './index';
import { newScenarioGame } from './newScenario';
import { emptyCaskOf } from './newGame';
import { vesselMaterial } from './maturation';
import { caskRunway } from './economics';
import { applyAutoFill, AUTO_FILL_SOJU_HEAD, autoFillLots, autoFillPlan, autoFillPreview, SOJU_WOOD, sojuWoodPick } from './autoFill';
import type { AutoFillSettings, CaskTypeId, GameState, MonthReport, SpiritLot } from './types';

const sojuLot = (id: string, createdMonth: number, volumeL = 400): SpiritLot => ({ id, name: id, kind: 'soju', recipeId: 'R4', volumeL, abv: 0.48, flavor: {}, createdMonth, oakMonths: 0, sourced: false, costPerLPA: 1000 });
const maltLot = (id: string): SpiritLot => ({ id, name: id, kind: 'malt', recipeId: 'R8', volumeL: 400, abv: 0.68, flavor: {}, createdMonth: 0, oakMonths: 0, sourced: false, costPerLPA: 1000 });
/** 빈 옹기 `jars`개 · 빈 나무 통(종류대로) · 탱크 소주 400L(48%) · 몰트 400L(68% → 200L 통 2개 + 끝자리) · 제품 없음 */
const game = (wood: CaskTypeId[], jars = 0, rules?: 'legacy-v15'): GameState => {
  const s = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed: 1, ...(rules ? { rules } : {}) });
  s.finance.cash = 1e10;
  s.inventory.casks = [];
  for (let i = 0; i < jars; i++) s.inventory.casks.push(emptyCaskOf(s, 'onggi_jar'));
  for (const t of wood) s.inventory.casks.push(emptyCaskOf(s, t));
  s.inventory.lots = [sojuLot('LS1', 0), maltLot('LM1')];
  s.commerce.products = [];
  return s;
};
const B = 'ex_bourbon_barrel' as const;
const report = (): MonthReport => ({ notes: [] } as unknown as MonthReport);
const filled = (s: GameState, kind: string, material?: string) => s.inventory.casks.filter((c) => c.contents?.kind === kind && (!material || vesselMaterial(c) === material));
const set = (s: GameState, settings: unknown) => applyAction(s, { type: 'setAutoFill', settings: settings as AutoFillSettings }).state;
const sojuNotes = (r: MonthReport) => r.notes.filter((n) => n.startsWith(AUTO_FILL_SOJU_HEAD));

describe('[결정 #470 R8] 소주 → 나무 통 자동 통입', () => {
  it('기본은 꺼짐 — `casksFor.soju`가 없으면 소주는 탱크에 남는다(몰트 · 그레인을 골라도 · 「소주 → 옹기」만 켜도)', () => {
    for (const settings of [{}, { casksFor: { malt: { types: [B] } } }, { kinds: ['malt', 'grain', 'soju'] }]) {
      const s = set(game([B, B, B, B]), settings);
      expect(sojuWoodPick(s)).toBeNull();
      expect(autoFillPreview(s, s.inventory.autoFill!).sojuWood).toBeUndefined();
      const rep = report();
      applyAutoFill(s, rep);
      expect(filled(s, 'soju', 'wood')).toHaveLength(0);
      expect(filled(s, 'malt', 'wood')).toHaveLength(2);
      expect(sojuNotes(rep).some((n) => n.includes('나무 통'))).toBe(false);
    }
  });

  it('켜면 몰트가 통을 먼저 잡고, 남은 빈 나무 통에 소주를 한 번에 1통(기본)만 — 메모는 소주 줄 하나', () => {
    const s = set(game([B, B, B, B]), { casksFor: { soju: {} } });
    expect(s.inventory.autoFill!.casksFor).toEqual({ soju: { maxCasks: 1 } });
    expect(autoFillLots(s, s.inventory.autoFill!).map((l) => l.kind).sort()).toEqual(['malt', 'soju']);
    const pv = autoFillPreview(s, s.inventory.autoFill!);
    expect(pv.sojuWood).toEqual({ casks: 1, maxCasks: 1, tankL: 400, reservedL: 0 });
    expect(pv.onggi).toBeUndefined();
    expect(pv.casks).toBe(2); // 몰트 몫은 그대로
    const rep = report();
    applyAutoFill(s, rep);
    expect(filled(s, 'malt', 'wood')).toHaveLength(2);
    expect(filled(s, 'soju', 'wood')).toHaveLength(1);
    expect(sojuNotes(rep)).toEqual(['자동 통입 — 소주 → 나무 통 1개']);
    expect(rep.notes.some((n) => n.includes('빈 옹기'))).toBe(false);
    expect(s.inventory.lots.find((l) => l.kind === 'soju')!.volumeL).toBeCloseTo(200, 6); // 48% 그대로 200L 한 통
  });

  it('「한 번에 n통까지」 — 상한까지만 · 꽉 차는 통만(끝자리는 탱크에) · 빈 통이 몰트 몫뿐이면 소주는 넣지 않고 말도 없다', () => {
    const many = set(game([B, B, B, B, B, B]), { casksFor: { soju: { maxCasks: 3 } } });
    many.inventory.lots.find((l) => l.kind === 'soju')!.volumeL = 590; // 200L 두 통 + 190L 끝자리
    const rep = report();
    applyAutoFill(many, rep);
    expect(filled(many, 'soju', 'wood')).toHaveLength(2);
    expect(many.inventory.lots.find((l) => l.kind === 'soju')!.volumeL).toBeCloseTo(190, 6);
    const capped = set(game([B, B, B, B, B, B]), { casksFor: { soju: { maxCasks: 2 } } });
    capped.inventory.lots.push(sojuLot('LS2', 1, 800));
    applyAutoFill(capped, report());
    expect(filled(capped, 'soju', 'wood')).toHaveLength(2); // 원액 둘(1,200L)이어도 한 번에 2통
    expect(filled(capped, 'soju', 'wood').every((c) => c.contents!.name.startsWith('LS1'))).toBe(true); // 오래된 소주부터
    const none = set(game([B, B]), { casksFor: { soju: { maxCasks: 5 } } });
    const quiet = report();
    applyAutoFill(none, quiet);
    expect(filled(none, 'malt', 'wood')).toHaveLength(2);
    expect(filled(none, 'soju')).toHaveLength(0);
    // 소주 몫은 「통을 사라」에 들지 않는다 — 메모가 끈 판과 글자까지 같다(몰트 끝자리 26L만 말한다)
    const off = set(game([B, B]), {});
    const base = report();
    applyAutoFill(off, base);
    expect(quiet.notes).toEqual(base.notes);
    expect(quiet.notes.join('')).toContain('26L');
  });

  it('통 종류를 고르면 그 종류에만 · 「소주 → 옹기」와 같이 켜면 옹기 먼저, 남은 소주가 나무 통으로(한 줄)', () => {
    const s = set(game([B, B, B, 'oloroso_butt'], 1), { kinds: ['soju'], casksFor: { soju: { types: ['oloroso_butt'], maxCasks: 2 } } });
    s.inventory.lots.find((l) => l.kind === 'soju')!.volumeL = 900; // 옹기 200 + 올로로소 벗 500 + 200 남음
    const pv = autoFillPreview(s, s.inventory.autoFill!);
    expect(pv.onggi!.casks).toBe(1);
    expect(pv.sojuWood!.casks).toBe(1);
    const rep = report();
    applyAutoFill(s, rep);
    expect(filled(s, 'soju', 'onggi')).toHaveLength(1);
    expect(filled(s, 'soju', 'wood').map((c) => c.typeId)).toEqual(['oloroso_butt']);
    expect(filled(s, 'malt')).toHaveLength(0); // kinds = ['soju'] — 몰트 · 그레인은 넣지 않는다
    expect(sojuNotes(rep)).toEqual(['자동 통입 — 소주 → 옹기 1개 · 나무 통 1개 · 빈 옹기가 모자라 200L 대기']);
  });

  it('탱크 소주 제품 몫은 남긴다 — 9차 133개월: 탱크 소주가 다 제품 몫이면 나무 통에도 넣지 않는다', () => {
    const s0 = migrateSave(JSON.parse(readFileSync('docs/playtest/9/distillery-mvp-standard-y12m2-202611241000.json', 'utf8')).save)!;
    for (let i = 0; i < 4; i++) s0.inventory.casks.push(emptyCaskOf(s0, B));
    for (const p of s0.commerce.products) if (p.category === 'soju_distilled' && p.stockBottles === 0) p.autoRestock = 3; // [결정 #544 b1] 품절 소주(옹기 · 오크)의 페이스가 「나눈 수요」로 줄어 9차 그대로면 몫이 탱크보다 약 60L 작다 — 「다 제품 몫」 전제를 지키려 두 제품 개월만 3으로
    const cfg: AutoFillSettings = { kinds: ['malt', 'grain'], casksFor: { soju: { maxCasks: 5 } } };
    const all = autoFillPreview(s0, cfg).sojuWood!;
    expect(all.tankL).toBeGreaterThan(1000);
    expect(all.reservedL).toBeCloseTo(all.tankL, 6);
    expect(all.casks).toBe(0);
    // 「김포 소주」만 남기면 몫이 줄어 오래된 원액의 남는 몫이 나무 통으로 간다(새것은 제품 몫으로 탱크에)
    s0.commerce.products = s0.commerce.products.filter((p) => p.category !== 'soju_distilled' || p.id === 'P46');
    const rows = autoFillPlan(s0, cfg).filter((x) => x.lot.kind === 'soju');
    expect(rows.reduce((n, x) => n + (x.woodCasks ?? 0), 0)).toBeGreaterThan(0);
    for (const x of rows) {
      const needL = x.caskIds.reduce((t, id) => t + (s0.inventory.casks.find((c) => c.id === id)!.sizeL * Math.min(0.635, x.lot.abv)) / x.lot.abv, 0);
      expect(needL).toBeLessThanOrEqual(x.lot.volumeL - (x.reservedL ?? 0) + 1e-6);
      expect(x.caskIds.every((id) => vesselMaterial(s0.inventory.casks.find((c) => c.id === id)!) === 'wood')).toBe(true);
    }
  });

  it('빈 통 소진 어림(caskRunway)에 소주 몫이 든다 — 12차 27개월: 끔 3개월 → 한 번에 1통 1개월 · 탱크 소주가 다 제품 몫이면(9차 133개월) 0', () => {
    const load = (path: string) => migrateSave(JSON.parse(readFileSync(path, 'utf8')).save)!;
    const s12 = load('docs/playtest/12/distillery-mvp-micro-y3m4-202612070457.json');
    const off = caskRunway(s12)!;
    expect(off.sojuWoodPerMonth).toBeUndefined();
    expect(off.months).toBe(3);
    s12.inventory.autoFill = { ...s12.inventory.autoFill, casksFor: { soju: { maxCasks: 1 } } };
    const on = caskRunway(s12)!;
    expect(on.sojuWoodPerMonth).toBeCloseTo(1, 6);
    expect(on.casksPerMonth).toBeCloseTo(off.casksPerMonth, 9); // 몰트 · 그레인 몫 숫자는 그대로(ARCH 「빈 통」 줄의 「몰트·그레인에 달마다 n통」)
    expect(on.months).toBe(1);
    const s9 = load('docs/playtest/9/distillery-mvp-standard-y12m2-202611241000.json');
    for (const p of s9.commerce.products) if (p.category === 'soju_distilled' && p.stockBottles === 0) p.autoRestock = 3; // [결정 #544 b1] 품절 소주(옹기 · 오크)의 페이스가 「나눈 수요」로 줄어 9차 그대로면 몫이 탱크보다 약 60L 작다 — 「다 제품 몫」 전제를 지키려 두 제품 개월만 3으로
    const base = caskRunway(s9)!.months;
    s9.inventory.autoFill = { ...s9.inventory.autoFill, casksFor: { soju: { maxCasks: 5 } } };
    expect(caskRunway(s9)!.sojuWoodPerMonth).toBe(0);
    expect(caskRunway(s9)!.months).toBe(base);
  });

  it('setAutoFill — 통 수는 1 ~ 10 정수(기본 1) · 나무 통 종류만 · 옛 판은 지운다(읽지도 않는다)', () => {
    const cf = (soju: unknown, s = game([B])) => set(s, { casksFor: { soju } }).inventory.autoFill!.casksFor;
    expect(cf({ maxCasks: 0 })).toEqual({ soju: { maxCasks: 1 } });
    expect(cf({ maxCasks: 99 })).toEqual({ soju: { maxCasks: SOJU_WOOD.maxCasksLimit } });
    expect(cf({ maxCasks: 2.7 })).toEqual({ soju: { maxCasks: 2 } });
    expect(cf({ maxCasks: 'x' })).toEqual({ soju: { maxCasks: 1 } });
    expect(cf({ types: ['onggi_jar', 'nope', B, B], prefer: 'used', maxCasks: 3 })).toEqual({ soju: { types: [B], prefer: 'used', maxCasks: 3 } });
    expect(cf({ maxCasks: 3 }, game([B], 0, 'legacy-v15'))).toBeUndefined();
    const legacy = game([B, B, B, B], 0, 'legacy-v15');
    legacy.inventory.autoFill = { casksFor: { soju: { maxCasks: 3 } } };
    expect(sojuWoodPick(legacy)).toBeNull();
    applyAutoFill(legacy, report());
    expect(filled(legacy, 'soju')).toHaveLength(0);
  });
});
