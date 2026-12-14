// [결정 #537] 원액 수지 화면 — 오너 최종 시험 1판(85개월) · 84개월 봇 세이브로 잰다
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../store/playlog';
import { knownState, type GameState } from '../sim';
import { lpaToCasks, maltCaskOutlook } from '../sim/economics';
import { casksText, maltBudget, maltBudgetText, productUseText } from './spiritBudget';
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

describe('할 일 「몰트 원액 수지」 — 매달 쓰는 몰트 > 생산일 때만', () => {
  it('TODO_ORDER · TODO_LABEL에 있고 「자동 납품 못 채움」 바로 위', () => {
    expect(TODO_ORDER.indexOf('malt-budget')).toBe(TODO_ORDER.indexOf('restock-starved') - 1);
    expect(TODO_LABEL['malt-budget']).toBe('몰트 원액 수지');
  });
  it('오너 85개월: 판매가 이미 무너져 사용 < 생산 — 줄이 뜨지 않는다', () => {
    const s = owner();
    expect(maltBudget(s, knownState(s))).toBeNull();
    expect(monthTodos(s).some((t) => t.id === 'malt-budget')).toBe(false);
  });
  it('84개월 봇: 사용 < 생산 — 뜨지 않는다', () => {
    const s = bot84();
    expect(maltBudget(s, knownState(s))).toBeNull();
  });
  it('오너 85개월에 판매 평균이 5년 차 수준이면(자동 납품 위스키 판매 평균 ×6) 뜬다 — 12개월 넘은 통 수 · 생산 몫 · 판매 탭으로', () => {
    const s = owner();
    for (const p of s.commerce.products) if (p.autoRestock && p.stockBottles > 0) p.salesEma = (p.salesEma ?? 0) * 6;
    const b = maltBudget(s, knownState(s));
    expect(b).not.toBeNull();
    const o = maltCaskOutlook(s);
    expect(b!.over12).toBe(o.over12 - o.reserved);
    expect(b!.useCasks).toBeGreaterThan(b!.prodCasks);
    const t = monthTodos(s).find((x) => x.id === 'malt-budget');
    expect(t?.text).toBe(maltBudgetText(b!));
    expect(t?.text).toMatch(/^몰트 통: 12개월 넘은 통 \d+개\(예비 \d+개 빼고\) — 자동 납품( · 방문객 뉴메이크)?가 매달 약 [\d.]+통 몫을 쓰고 몰트 지시는 [\d.]+통 몫 → /);
    expect(t?.target).toEqual({ tab: 'sales' });
  });
  it('12개월 넘은 통이 0이면 「바로 가져간다」', () => {
    const txt = maltBudgetText({ over12: 0, reserved: 4, useCasks: 2.1, prodCasks: 1.1, monthsLeft: 0, visitors: true });
    expect(txt).toBe('몰트 통: 12개월 넘은 통 0개(예비 4개 빼고) — 자동 납품 · 방문객 뉴메이크가 매달 약 2.1통 몫을 쓰고 몰트 지시는 1.1통 몫 → 12개월이 되는 통을 바로 가져간다 — 2 ~ 4년 통이 쌓이지 않는다. 자동 납품 개월(판매 탭)을 줄이거나 몰트 지시를 늘린다');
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

describe('오너 2판 164개월 — 12개월 넘은 통이 사용 3개월치보다 적으면 「바로 가져간다」', () => {
  it('3통 · 사용 2.9통 · 지시 2.8통', () => {
    expect(maltBudgetText({ over12: 3, reserved: 0, useCasks: 2.9, prodCasks: 2.8, monthsLeft: 23, visitors: true }))
      .toBe('몰트 통: 12개월 넘은 통 3개(예비 0개 빼고) — 자동 납품 · 방문객 뉴메이크가 매달 약 2.9통 몫을 쓰고 몰트 지시는 2.8통 몫 → 12개월 넘은 통이 사용 약 1개월치뿐 — 12개월이 되는 통을 바로 가져가 2 ~ 4년 통이 쌓이지 않는다. 자동 납품 개월(판매 탭)을 줄이거나 몰트 지시를 늘린다');
  });
  it('통이 넉넉하면 「n개월 뒤 바닥」', () => {
    expect(maltBudgetText({ over12: 40, reserved: 4, useCasks: 3, prodCasks: 2, monthsLeft: 40, visitors: false })).toContain('→ 약 40개월 뒤 바닥.');
  });
});
