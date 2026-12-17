// [결정 #454] 핸드필 다음 통 자동 지정 (구 P-PROD-35 · 기본 끔) — 같은 조건 = 주종 · 숙성 띠 반드시 같음 · 통 종류는 같은 것 먼저
import { describe, expect, it } from 'vitest';
import { applyAction, emptyCaskOf, newScenarioGame, runHandfill } from './index';
import { FLAGSHIP_RESERVE_TAG } from './tags';
import { defaultAgePolicy } from './ageBand';
import { autoPickHandfillHeld } from './handfill';
import type { CaskTypeId, GameState, MonthReport } from './types';

function setup() {
  let s: GameState = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 1 });
  s.finance.cash = 1e10;
  delete s.inventory.agePolicy; // 이 파일의 앞 테스트들은 고르는 순서를 본다 — 띠 정책([결정 #544 ⑤-b])은 맨 끝 테스트가 따로 본다
  const add = (id: string, oak: number, o: { type?: CaskTypeId; kind?: 'malt' | 'grain'; vol?: number; tag?: boolean } = {}) => {
    const c = emptyCaskOf(s, o.type ?? 'ex_bourbon_barrel'); c.id = id;
    c.contents = { id: `L${id}`, name: id, kind: o.kind ?? 'malt', volumeL: o.vol ?? 150, abv: 0.6, flavor: { cereal: 20 }, createdMonth: 0, oakMonths: oak, sourced: false, costPerLPA: 10_000, batchId: `B${id}`, ...(o.tag ? { tagIds: [FLAGSHIP_RESERVE_TAG] } : {}) };
    s.inventory.casks.push(c);
  };
  add('A1', 40, { vol: 2 }); add('A2', 50, { vol: 2 }); add('B1', 45, { type: 'oloroso_butt', vol: 2 }); add('C1', 70); add('G1', 58, { kind: 'grain' }); add('P1', 55, { tag: true });
  // 승리 전 시나리오는 가장 오래된 후보 통을 「플래그십 예비」(12년 예비)로 저절로 보호한다 — 그 자리를 이 셋이 채운다(자동 지정은 이 셋도 쓰지 않는다)
  add('R1', 110); add('R2', 111); add('R3', 112);
  const apply = (a: Parameters<typeof applyAction>[1]) => { const r = applyAction(s, a); s = r.state; return r; };
  apply({ type: 'buyEquipment', catalogId: 'visitor_basic' });
  apply({ type: 'buyEquipment', catalogId: 'handfill_zone' });
  for (const e of s.production.equipment) e.readyMonth = 0;
  const month = () => {
    const rep = { month: s.month, revenue: 0, expenses: {} as Record<string, number>, notes: [] as string[], visitors: 500 } as unknown as MonthReport;
    runHandfill(s, rep);
    return rep.notes;
  };
  const cur = () => s.inventory.casks.find((c) => c.handfill)?.id;
  return { apply, month, cur, get: () => s };
}

describe('[결정 #454] 핸드필 다음 통 자동 지정', () => {
  it('기본 끔 — 통이 비면 지금처럼 「다음 핸드필 통을 지정하세요」 · 지정이 풀린 채 · 손으로 지정할 때 조건만 남긴다', () => {
    const t = setup();
    t.apply({ type: 'setHandfillCask', caskId: 'A1' });
    expect(t.get().inventory.handfillAuto).toEqual({ last: { kind: 'malt', typeId: 'ex_bourbon_barrel', oakMonths: 40 } });
    const notes = t.month();
    expect(notes[0]).toMatch(/^핸드필 \d+병 \([\d,]+원\) — 통 A1가 비었다\. 다음 핸드필 통을 지정하세요$/);
    expect(t.cur()).toBeUndefined();
    expect(t.month()).toEqual([]);
  });

  it('켜면 같은 주종 · 띠 · 통 종류 먼저 — 보호 태그(플래그십 예비) 통은 쓰지 않는다 · 같은 종류가 없으면 같은 띠 다른 종류 · 그것도 없으면 메모로 알린다', () => {
    const t = setup();
    t.apply({ type: 'setHandfillCask', caskId: 'A1' });
    expect(t.apply({ type: 'setHandfillAuto', on: true }).message).toContain('몰트 · ex-버번 배럴 200L · 3 ~ 4년');
    // A1이 빈다 → P1(55개월 · 보호)은 건너뛰고 A2(같은 종류 · 같은 띠)
    let n = t.month()[0]!;
    expect(n).toMatch(/^핸드필 \d/); // 할 일(마지막 판매 달) · 진행 요약(「핸드필 … 비었다」)이 그대로 읽는다
    expect(n).toContain('통 A1가 비었다 → 다음 통 자동 지정: A2 (몰트 · ex-버번 배럴 200L · 3 ~ 4년 · 2L)');
    expect(t.cur()).toBe('A2');
    // A2가 빈다 → 같은 종류가 없어 같은 띠 · 몰트의 올로로소 B1 (그레인 G1 · 5 ~ 9년 C1은 아니다). 조건은 처음 지정한 통 그대로
    n = t.month()[0]!;
    expect(n).toContain('→ 다음 통 자동 지정: B1 (몰트 · ');
    expect(t.get().inventory.handfillAuto?.last?.typeId).toBe('ex_bourbon_barrel');
    // B1이 빈다 → 맞는 통 없음
    n = t.month()[0]!;
    expect(n).toContain('통 B1가 비었다. 같은 조건(몰트 · ex-버번 배럴 200L · 3 ~ 4년)의 통이 없어 자동 지정하지 못했다 — 다음 핸드필 통을 지정하세요');
    expect(t.cur()).toBeUndefined();
    expect(t.get().inventory.casks.find((c) => c.id === 'P1')!.handfill).toBeUndefined();
  });

  it('지정이 풀려 있을 때 켜면 바로 고르고, 병입 등으로 풀린 뒤에는 다음 진행 첫머리에 고른다(메모는 「핸드필 n병」 · 「비었다」 꼴이 아니다)', () => {
    const t = setup();
    t.apply({ type: 'setHandfillCask', caskId: 'C1' }); // 조건: 몰트 · 버번 · 5 ~ 9년
    t.apply({ type: 'setHandfillCask', caskId: null });
    const r = t.apply({ type: 'setHandfillAuto', on: true });
    expect(r.message).toContain('바로 지정: C1');
    expect(t.cur()).toBe('C1');
    // 병입으로 비운 것처럼 — 지정만 풀린 채 진행
    delete t.get().inventory.casks.find((c) => c.id === 'C1')!.handfill;
    t.get().inventory.casks.push({ ...t.get().inventory.casks.find((c) => c.id === 'C1')!, id: 'C2' });
    const notes = t.month();
    expect(notes[0]).toMatch(/^핸드필 다음 통 자동 지정 — C/);
    expect(notes[0]).not.toMatch(/^핸드필 \d|비었다/);
    expect(t.cur()).toMatch(/^C/);
  });

  it('끄면 다시 지금처럼 — 조건은 남겨 다시 켤 때 쓴다', () => {
    const t = setup();
    t.apply({ type: 'setHandfillCask', caskId: 'A1' });
    t.apply({ type: 'setHandfillAuto', on: true });
    t.apply({ type: 'setHandfillAuto', on: false });
    expect(t.get().inventory.handfillAuto).toEqual({ last: { kind: 'malt', typeId: 'ex_bourbon_barrel', oakMonths: 40 } });
    expect(t.month()[0]).toContain('. 다음 핸드필 통을 지정하세요');
    expect(t.cur()).toBeUndefined();
  });

  it('[P-PROD-93] 조건이 없는 판(#454 전에 지정한 세이브)에서 켜면 지금 지정된 통으로 조건을 채운다 — 띠 밖 통(5 ~ 9년 C1)을 집지 않는다', () => {
    const t = setup();
    t.apply({ type: 'setHandfillCask', caskId: 'A1' });
    delete t.get().inventory.handfillAuto; // #454 전 세이브: 통은 지정돼 있고 조건 기록은 없다
    const r = t.apply({ type: 'setHandfillAuto', on: true });
    expect(r.message).toContain('같은 조건(몰트 · ex-버번 배럴 200L · 3 ~ 4년');
    expect(t.get().inventory.handfillAuto).toEqual({ on: true, last: { kind: 'malt', typeId: 'ex_bourbon_barrel', oakMonths: 40 } });
    expect(t.month()[0]).toContain('→ 다음 통 자동 지정: A2 ');
    t.month(); // A2 → B1(같은 띠 다른 종류)
    expect(t.month()[0]).toContain('자동 지정하지 못했다'); // B1이 비면 같은 띠가 없다 — C1(70개월)은 그대로
    expect(t.get().inventory.casks.find((c) => c.id === 'C1')!.handfill).toBeUndefined();
  });

  it('[P-PROD-93] 이미 조건이 있으면 켤 때 덮어쓰지 않는다(조건은 손으로 지정할 때만 바뀐다)', () => {
    const t = setup();
    t.apply({ type: 'setHandfillCask', caskId: 'A1' });
    t.get().inventory.handfillAuto = { last: { kind: 'malt', typeId: 'oloroso_butt', oakMonths: 70 } };
    t.apply({ type: 'setHandfillAuto', on: true });
    expect(t.get().inventory.handfillAuto?.last).toEqual({ kind: 'malt', typeId: 'oloroso_butt', oakMonths: 70 });
  });

  it('핸드필 존이 없으면 켤 수 없다', () => {
    const s = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 1 });
    expect(applyAction(s, { type: 'setHandfillAuto', on: true }).error).toContain('핸드필 존');
  });
});

describe('[결정 #544 ⑤-b · P-PROD-109] 자동 지정도 띠 정책을 지킨다', () => {
  it('같은 조건의 통이 「n통 남김」 아래면 자동 지정하지 않고 메모가 띠 정책을 말한다 · 손 지정은 그대로 된다', () => {
    const t = setup();
    t.get().inventory.agePolicy = defaultAgePolicy(); // 3 ~ 4년 띠 10통 남김 — 이 판의 3 ~ 4년 통(A1 · A2 · B1 · G1 · P1)은 10통 아래
    t.apply({ type: 'setHandfillCask', caskId: 'A1' }); // 손 지정은 띠 정책을 읽지 않는다
    expect(t.cur()).toBe('A1');
    t.apply({ type: 'setHandfillAuto', on: true });
    expect(autoPickHandfillHeld(t.get())).toBe('3 ~ 4년 띠는 10통 남김'); // 지금 고르면 띠 정책에 걸린다
    const notes = t.month();
    expect(notes[0]).toMatch(/통 A1가 비었다\. 같은 조건\(.+\)의 통이 띠 정책에 걸려\(3 ~ 4년 띠는 10통 남김\) 자동 지정하지 못했다/);
    expect(t.cur()).toBeUndefined();
    delete t.get().inventory.agePolicy; // 정책을 끄면 같은 조건 통을 고른다
    expect(t.month()[0]).toMatch(/^핸드필 다음 통 자동 지정 — A2/);
  });
});
