import { describe, expect, it } from 'vitest';
import { applyAction, type Cask, type CampaignWin, type GameState, type MonthReport, type Product } from '../sim';
import { AUTO_RESTOCK_CONTEST_FOLD, applyAutoRestock, autoRestockContestMonths } from '../sim/economics';
import { newScenarioGame } from '../sim/newScenario';
import { monthTodos, TODO_ORDER } from './alerts';

// [결정 #452] 자동 납품 통 다툼 메모가 AUTO_RESTOCK_CONTEST_FOLD달 이어지면 할 일 warn 하나(ARCH) — 11차: 같은 메모 21번 · 할 일 없음
const WIN: CampaignWin = { month: 150, productId: 'P', lotId: 'P:150:0', kind: 'domestic', unitPrice: 120_000, bottles: 1 };
const mk = (s: GameState, id: string, oak: number) => s.inventory.casks.push({
  id, typeId: 'ex_bourbon_barrel', sizeL: 200, wood: 'american_oak', activity: 1, seasoning: 1, fills: 1, recharCount: 0, char: 3,
  contents: { id: `L${id}`, name: id, kind: 'malt', volumeL: 190, abv: 0.6, flavor: { cereal: 20 }, createdMonth: 0, oakMonths: oak, sourced: false, costPerLPA: 10_000 },
} as Cask);
const whisky = (id: string, years: number): Product => ({
  id, name: `${years}년`, category: 'whisky', ageYears: years, oakMonths: years * 12, abv: 0.46, bottleMl: 700, chillFiltered: false, packagingId: 'standard', flavor: { cereal: 20 },
  quality: 70, typicity: 50, style: null, sourcedShare: 0, stockBottles: 0, price: 60_000, unitCost: 10_000, createdMonth: 0, lastMonthSold: 0, totalSold: 0,
}) as Product;
const act = (s: GameState, a: Parameters<typeof applyAction>[1]): GameState => { const r = applyAction(s, a); if (r.error) throw new Error(r.error); return r.state; };
/** 「1년」이 어린 통을 가져가고 「3년」이 못 채우는 판(production.v16.test 다툼 판과 같다) + 그 메모가 n달 이어진 결산 */
function contested(n: number): GameState {
  let s = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 1 });
  s.inventory.casks = []; s.finance.cash = 5e9; delete s.inventory.agePolicy;
  s.progress.win = WIN;
  s.commerce.products = [whisky('W1', 1), whisky('W3', 3)];
  s = act(s, { type: 'setAutoRestock', productId: 'W1', months: 2 });
  s = act(s, { type: 'setAutoRestock', productId: 'W3', months: 2 });
  mk(s, 'A', 20); mk(s, 'A2', 14);
  const report = { notes: [] as string[], expenses: {} } as never as MonthReport;
  applyAutoRestock(structuredClone(s), report);
  const note = report.notes.find((x) => x.includes('어린 통'))!;
  const base = s.history.reports.at(-1)?.month ?? s.month;
  for (let i = 1; i <= n; i++) s.history.reports.push({ month: base + i, notes: [note], expenses: {}, sales: [], events: [], revenue: 0, cashEnd: 0 } as unknown as MonthReport);
  return s;
}
const todo = (s: GameState) => monthTodos(s).find((t) => t.id.startsWith('restock-contest'));

describe('[결정 #452] restock-contest 할 일', () => {
  it(`${AUTO_RESTOCK_CONTEST_FOLD}달 이어지면 warn — 권고 셋 · 판매 탭 · 닫기(두 제품 id)`, () => {
    const s = contested(AUTO_RESTOCK_CONTEST_FOLD);
    expect(autoRestockContestMonths(s, s.commerce.products[0]!)).toBe(AUTO_RESTOCK_CONTEST_FOLD);
    const t = todo(s);
    expect(t?.level).toBe('warn');
    expect(t?.id).toBe('restock-contest:W1:W3');
    expect(t?.closable).toBe(true);
    expect(t?.target).toEqual({ tab: 'sales' });
    expect(t?.text).toContain(`「1년」 자동 납품이 ${AUTO_RESTOCK_CONTEST_FOLD}달째 「3년」 몫 어린 통을 가져간다`);
    for (const k of ['(1)', '(2)', '(3)', '3년 → 1년']) expect(t?.text).toContain(k);
  });
  it('순위는 id 앞부분(restock-contest)으로 — 꼬리 info 뒤로 밀리지 않는다', () => {
    const s = contested(AUTO_RESTOCK_CONTEST_FOLD);
    const list = monthTodos(s).map((t) => t.id);
    expect(TODO_ORDER).toContain('restock-contest');
    const i = list.findIndex((id) => id.startsWith('restock-contest'));
    expect(list.slice(i + 1).some((id) => id === 'restock-starved' || id === 'export-starve')).toBe(false);
  });
  it(`${AUTO_RESTOCK_CONTEST_FOLD - 1}달이면 없다 · 지금 다툼이 풀렸으면(긴 제품이 채울 통이 생김) 없다`, () => {
    expect(todo(contested(AUTO_RESTOCK_CONTEST_FOLD - 1))).toBeUndefined();
    const s = contested(AUTO_RESTOCK_CONTEST_FOLD + 2);
    for (const id of ['O1', 'O2', 'O3', 'O4']) mk(s, id, 40);
    expect(todo(s)).toBeUndefined();
  });
});
