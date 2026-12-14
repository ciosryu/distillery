// [결정 #537] 원액 수지 화면 — 오너 최종 시험 1판(85개월) · 84개월 봇 세이브로 잰다
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../store/playlog';
import { knownState, type GameState } from '../sim';
import { lpaToCasks, maltCaskOutlook } from '../sim/economics';
import { casksText, maltBudget, maltBudgetText, maltCaskFlow, productUseText } from './spiritBudget';
import { advanceMonth } from '../sim/step';
import { monthTodos, TODO_ORDER, TODO_LABEL } from './alerts';

const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const owner = () => load('docs/playtest/final/owner-1/distillery-mvp-standard-y8m2-202612140225.json');
const bot84 = () => load('docs/playtest/save84/distillery-final-04404a2-standard-m084.json');
const byName = (s: GameState, name: string) => s.commerce.products.find((p) => p.name === name)!;

describe('casksText — 단위 「통」 포함', () => {
  it('0.1 미만 · 10 미만 소수 한 자리 · 그 위 정수', () => {
    expect(casksText(0.05)).toBe('0.1통 미만');
    expect(casksText(1.04)).toBe('1.0통');
    expect(casksText(2.25)).toBe('2.3통');
    expect(casksText(12.6)).toBe('13통');
  });
  it('lpaToCasks: 200L × 63.5% = 127 LPA가 1통', () => {
    expect(lpaToCasks(127)).toBeCloseTo(1, 6);
  });
});

describe('할 일 「몰트 원액 수지」 — 통을 거치는 사용 > 지난 6달 실제 통입 · 바닥 ≤ 24개월, 또는 이미 마른 판', () => {
  it('TODO_ORDER · TODO_LABEL에 있고 「자동 납품 못 채움」 바로 위', () => {
    expect(TODO_ORDER.indexOf('malt-budget')).toBe(TODO_ORDER.indexOf('restock-starved') - 1);
    expect(TODO_LABEL['malt-budget']).toBe('몰트 원액 수지');
  });
  it('오너 1판 85개월: 이미 마른 판(품절 몰트 자동 납품 · 12개월 넘은 통 1 ≤ 예비 4) — warn으로 뜬다', () => {
    const s = owner();
    const b = maltBudget(s, knownState(s))!;
    expect(b).not.toBeNull();
    expect(b.level).toBe('warn');
    expect(b.over12).toBe(1);
    expect(b.reserved).toBe(4);
    expect(b.starved).toBe(true);
    const t = monthTodos(s).find((x) => x.id === 'malt-budget');
    expect(t?.text).toBe(maltBudgetText(b));
    expect(t?.target).toEqual({ tab: 'sales' });
    expect(t?.text).toMatch(/^몰트 통: 12개월 넘은 통 1개\(예비 4개 빼고\) — 자동 납품이 매달 약 [\d.]+통 몫을 가져가고 /);
  });
  it('84개월 봇 두 세이브: 뜨지 않는다', () => {
    for (const s of [bot84(), load('docs/playtest/save84/distillery-final-04404a2-micro-m084.json')]) expect(maltBudget(s, knownState(s))).toBeNull();
  });
  it('maltCaskFlow: 12개월 넘은 통(예비 빼고)은 PROD maltCaskOutlook과 같다(손 담기 통이 없는 세이브)', () => {
    const s = owner();
    const o = maltCaskOutlook(s);
    const f = maltCaskFlow(s);
    expect(f.free).toBe(o.over12 - o.reserved);
    expect(f.reserved).toBe(o.reserved);
  });
  it('84개월 봇을 오너 2판 설정(자동 통입 끔 · 뉴메이크 자동 납품)으로 이으면 88 ~ 100개월 내내 뜨고, 봇처럼(자동 통입 켬 · 뉴메이크 끔) 이으면 뜨지 않는다', () => {
    const run = (setup: (s: GameState) => void) => {
      let s = bot84();
      setup(s);
      const shown: number[] = [];
      for (let i = 0; i < 16; i++) { s = advanceMonth(s); if (maltBudget(s, knownState(s))) shown.push(s.month); }
      return shown;
    };
    const owner2 = run((s) => { delete s.inventory.autoFill; for (const p of s.commerce.products) if (p.category === 'malt_spirit') p.autoRestock = 2; });
    expect(owner2).toEqual(Array.from({ length: 13 }, (_, i) => 88 + i));
    const botLike = run((s) => { s.inventory.autoFill = {}; for (const p of s.commerce.products) if (p.category === 'malt_spirit') p.autoRestock = undefined; });
    expect(botLike).toEqual([]);
  }, 60_000);
  it('문구: 통입 없음 · 자동 통입 꺼짐 · 탱크 뉴메이크 · 바로 가져간다', () => {
    const txt = maltBudgetText({ over12: 0, reserved: 4, useCasks: 2.1, fillCasks: 0, tankCasks: 0.6, monthsLeft: 0, autoFillOff: true, starved: true, level: 'warn' });
    expect(txt).toBe('몰트 통: 12개월 넘은 통 0개(예비 4개 빼고) — 자동 납품이 매달 약 2.1통 몫을 가져가고 지난 6달 통입이 없다(자동 통입 꺼짐) · 뉴메이크가 통입 전 탱크 몰트 월 약 0.6통 몫을 먼저 쓴다 → 12개월이 되는 통을 바로 가져가 2 ~ 4년 통이 쌓이지 않는다 — 품절 제품이 통을 기다린다. 통입(자동 통입 · 몰트 지시)을 늘리거나 자동 납품 개월(판매 탭)을 줄인다');
  });
  it('문구: 통이 넉넉하면 「n개월 뒤 바닥」 · 예비 0이면 괄호를 뺀다', () => {
    const txt = maltBudgetText({ over12: 40, reserved: 0, useCasks: 3, fillCasks: 1.2, tankCasks: 0, monthsLeft: 20, autoFillOff: false, starved: false, level: 'info' });
    expect(txt).toBe('몰트 통: 12개월 넘은 통 40개 — 자동 납품이 매달 약 3.0통 몫을 가져가고 지난 6달 통입은 월 1.2통 → 약 20개월 뒤 바닥. 통입(자동 통입 · 몰트 지시)을 늘리거나 자동 납품 개월(판매 탭)을 줄인다');
  });
});

describe('판매 탭 제품 줄 — 이 제품이 가져가는 원액', () => {
  it('오너 85개월 품절 「3년」: 다시 채우면 한 번에', () => {
    const s = owner();
    expect(productUseText(s, knownState(s), byName(s, '김포 싱글몰트 3년'))).toMatch(/^품절 — 다시 채우면 몰트 약 [\d.]+통 몫을 한 번에 \(몰트 지시 월 [\d.]+통\)$/);
  });
  it('자동 납품을 끄면 줄이 없다', () => {
    const s = owner();
    const p = byName(s, '김포 싱글몰트 3년');
    p.autoRestock = undefined;
    expect(productUseText(s, knownState(s), p)).toBeNull();
  });
  it('84개월 봇: 재고 있는 자동 납품 위스키는 「한 달에」', () => {
    const s = bot84();
    const p = s.commerce.products.find((x) => x.autoRestock && x.category === 'whisky' && x.stockBottles > 0 && (x.salesEma ?? 0) > 0);
    if (!p) return;
    expect(productUseText(s, knownState(s), p)).toMatch(/^한 달에 몰트 약 .+ 몫을 가져간다 \(몰트 지시 월 [\d.]+통\)$/);
  });
});
