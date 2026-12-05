// [결정 #444 ④ · P-ARCH-97] 바닥 의뢰 — 중반 목표 「블렌딩 의뢰 1건」(108개월) 기한 앞 창(96 ~ 101)까지 받은 의뢰가 한 번도 없으면 확률 없이 하나 온다
import { describe, expect, it } from 'vitest';
import { emptyCaskOf, type GameState, type MonthReport } from './index';
import { newScenarioGame } from './newScenario';
import { COMMISSION_NOTE, commissionFloorDue, refreshCommissions } from './blendTable';
import type { Rng } from './rng';

const game = (rules?: 'legacy-v15') => {
  const s = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 7, ...(rules ? { rules } : {}) });
  for (let i = 0; i < 3; i++) { const c = emptyCaskOf(s, 'ex_bourbon_barrel'); c.contents = { id: `L${i}`, name: `m${i}`, kind: 'malt', volumeL: 180, abv: 0.6, flavor: { cereal: 20 }, createdMonth: 0, oakMonths: 40, sourced: false, costPerLPA: 10_000 }; s.inventory.casks.push(c); }
  return s;
};
const never = { chance: () => false } as unknown as Rng; // 확률 의뢰는 오지 않는 달
const report = () => ({ notes: [] as string[] }) as unknown as MonthReport;
const at = (s: GameState, month: number) => { s.month = month; refreshCommissions(s, never, report()); return s.commerce.commissions.length; };

describe('P-ARCH-97 바닥 의뢰', () => {
  it('창은 기한 − 12 ~ 기한 − 의뢰 기간 − 1 (108 → 96 ~ 101)', () => {
    const s = game();
    expect([95, 96, 101, 102].map((m) => { s.month = m; return commissionFloorDue(s); })).toEqual([false, true, true, false]);
  });

  it('95개월까지는 오지 않고, 96개월에 열린 의뢰가 없으면 하나 온다 — 6개월 마감이라 창 안에서 또 오지 않는다', () => {
    const s = game();
    const id0 = s.nextId;
    expect(at(s, 95)).toBe(0);
    expect(at(s, 96)).toBe(1);
    expect(s.commerce.commissions[0]!).toMatchObject({ id: 'QF96', expiresMonth: 102 });
    expect(s.nextId).toBe(id0); // 공용 nextId를 쓰지 않는다
    expect(at(s, 97)).toBe(1); // 열려 있으니 더 안 온다
  });

  it('예전에 의뢰를 받은 적이 있으면(마감됐어도) 오지 않는다 — 결산 기록 메모로 센다', () => {
    const s = game();
    s.history.reports = [{ month: 70, notes: [`${COMMISSION_NOTE}몰트 바 연합 — 과일 중심 블렌드 · 6개월 안에 블렌딩 테이블에서 병입`] } as unknown as MonthReport];
    expect(at(s, 96)).toBe(0);
    s.history.reports = [{ month: 76, notes: ['블렌딩 의뢰 마감 — 몰트 바 연합 — 과일 중심 블렌드'] } as unknown as MonthReport]; // 마감 메모만으로는 받은 것으로 치지 않는다(받은 메모가 기록에 없는 경우)
    expect(at(s, 96)).toBe(1);
  });

  it('쓰는 쪽과 읽는 쪽이 같은 메모 — 확률 의뢰가 실제로 온 달의 결산 메모가 기록에 있으면 바닥 의뢰가 안 생긴다', () => {
    const s = game();
    s.month = 70;
    const always = { chance: () => true, int: (a: number) => a, pick: <T,>(xs: T[]) => xs[0]!, range: (a: number) => a, normal: () => 0 } as unknown as Rng;
    const r2 = report();
    refreshCommissions(s, always, r2);
    expect(r2.notes.some((n) => n.startsWith(COMMISSION_NOTE))).toBe(true); // 쓰는 쪽이 상수 머리로 쓴다
    s.history.reports = [r2];
    s.commerce.commissions = []; // 마감돼 정리된 뒤
    expect(at(s, 96)).toBe(0);
  });

  it('목표 결과(달성 · 놓침)가 이미 있으면 오지 않는다 · 옛 판(legacy-v15)에는 걸지 않는다(같은 목표가 있어도)', () => {
    const done = game();
    done.progress.midGoals = [{ id: 'commission_done', month: 80, result: 'done' }];
    expect(at(done, 96)).toBe(0);
    const old = game('legacy-v15');
    expect(at(old, 96)).toBe(0);
    expect(commissionFloorDue(old)).toBe(false);
  });

  it('숙성 통이 3개 미만이면 창 안에서도 안 오고(makeCommission null), 통이 생긴 달에 온다', () => {
    const s = game();
    s.inventory.casks = s.inventory.casks.filter((c) => !c.contents);
    expect(at(s, 96)).toBe(0);
    const t = game();
    s.inventory.casks = t.inventory.casks;
    expect(at(s, 99)).toBe(1);
  });
});
