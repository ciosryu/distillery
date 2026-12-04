// [11차 판 71개월] 블렌디드 자동 납품 — 모자란 양이 1 ~ 2병이면 작은 몫의 레시피가 빠져 그레인만 남은 계획이 서고,
// 병입이 「병입할 양이 부족합니다 / 싱글 그레인이라 보충할 수 없다」로 거절해 「건너뜀」 메모가 떴다. 비율이 깨지는 달은 계획을 세우지 않는다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { applyAutoRestock, autoRestockPlan, productMonthlyPace } from './economics';
import { previewBlend } from './blending';
import type { GameState, MonthReport } from './types';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')).save)!;

describe('[11차 71개월] 블렌디드 자동 납품 — 레시피 비율이 깨지는 아주 작은 보충은 하지 않는다', () => {
  it('「김포 마스터스초이스」: 모자란 양 1 · 2병이면 계획 없음, 3병 이상이면 세 레시피가 모두 들어간 계획 · 병입 검사 통과', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
    expect(p.category).toBe('blended_whisky');
    const target = Math.ceil(productMonthlyPace(s, p) * p.autoRestock!);
    const recipes = new Set(p.restockMix!.map((m) => m.recipeId));
    for (const need of [1, 2]) { p.stockBottles = target - need; expect(autoRestockPlan(s, p)).toBeNull(); }
    for (const need of [3, 10, 100]) {
      p.stockBottles = target - need;
      const plan = autoRestockPlan(s, p)!;
      const used = new Set(plan.components.map((c) => s.inventory.casks.find((k) => k.id === c.id)!.contents!.recipeId));
      expect(used).toEqual(recipes);
      expect(previewBlend(s, plan.components, plan.opts).ok).toBe(true);
    }
  });
  it('결산: 모자란 양이 1병인 달에 「건너뜀 — 싱글 그레인」 메모가 나오지 않는다', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.name === '김포 마스터스초이스')!;
    p.stockBottles = Math.ceil(productMonthlyPace(s, p) * p.autoRestock!) - 1;
    const before = p.stockBottles;
    const report = { month: s.month, revenue: 0, expenses: {}, netCash: 0, cashEnd: 0, sales: [], production: [], bulk: [], bulkRevenue: 0, prepayApplied: 0, prepayRefunded: 0, spotBulkRevenue: 0, offTurn: {}, angelsShareL: 0, liquorTaxRemitted: 0, events: [], notes: [] } as unknown as MonthReport;
    applyAutoRestock(s, report);
    expect(report.notes.filter((n) => n.includes('마스터스초이스') && n.includes('건너뜀'))).toEqual([]);
    expect(s.commerce.products.find((x) => x.id === p.id)!.stockBottles).toBe(before);
  });
});
