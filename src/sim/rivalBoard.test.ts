import { describe, expect, it } from 'vitest';
import { RIVALS } from './content/rivalBoard';
import { newGame } from './newGame';
import { newScenarioGame } from './newScenario';
import { departedRivals, playerRank, playerRevenue12, rivalBoard, rivalBoardOn, rivalNews, rivalRevenue12 } from './rivalBoard';
import { rivalShare } from './rivals';
import { advanceMonths } from './step';
import type { GameState, MonthReport } from './types';

const fresh = (seed = 1) => newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed });

/** 결산 기록을 n달 · 달마다 rev 원으로 채운 판 (매출 외 값은 쓰지 않는다) */
function withRevenue(n: number, rev: number, seed = 1): GameState {
  const s = fresh(seed);
  const proto = { revenue: rev } as MonthReport;
  return { ...s, month: n, history: { ...s.history, reports: Array.from({ length: n }, (_, i) => ({ ...proto, month: i + 1 })) } };
}

describe('업계 순위 (P-REV-5)', () => {
  it('캠페인 판에만 보인다', () => {
    expect(rivalBoardOn(fresh())).toBe(true);
    expect(rivalBoardOn(newGame({ seed: 1 }))).toBe(false);
  });

  it('같은 판이면 늘 같은 순위 · 다른 시드면 경쟁사 매출이 흔들린다', () => {
    const a = withRevenue(70, 6e7, 7);
    expect(rivalBoard(a)).toEqual(rivalBoard(withRevenue(70, 6e7, 7)));
    const r = RIVALS.find((x) => x.id === 'cheongram')!;
    expect(rivalRevenue12({ seed: 7 }, r, 70)).not.toBe(rivalRevenue12({ seed: 8 }, r, 70));
  });

  it('흔들림은 기준선의 ±(판 10% · 해 5%) 안이다', () => {
    for (const r of RIVALS) for (let seed = 1; seed <= 20; seed++) {
      const v = rivalRevenue12({ seed }, r, 60);
      if (v == null || v === 0) continue;
      const base = r.revenue.find(([m]) => m === 60)?.[1];
      if (base == null) continue;
      expect(v / (base * 1e8)).toBeGreaterThan(0.85);
      expect(v / (base * 1e8)).toBeLessThan(1.16);
    }
  });

  it('내 증류소는 최근 12개월 매출(결산 revenue 합)로 줄에 선다 · 순위는 매출 큰 순', () => {
    const s = withRevenue(80, 1e8); // 연 12억
    expect(playerRevenue12(s)).toEqual({ revenue: 12e8, months: 12 });
    const rows = rivalBoard(s);
    expect(rows.map((r) => r.rank)).toEqual(rows.map((_, i) => i + 1));
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1]!.revenue12).toBeGreaterThanOrEqual(rows[i]!.revenue12);
    expect(rows.filter((r) => r.isPlayer)).toHaveLength(1);
  });

  it('첫해는 있는 달만 센다', () => {
    expect(playerRevenue12(withRevenue(5, 1e6))).toEqual({ revenue: 5e6, months: 5 });
  });

  it('인수된 증류소는 그 달부터 순위에서 빠진다 · 소식은 남는다', () => {
    const before = rivalBoard(withRevenue(125, 5e7));
    const after = rivalBoard(withRevenue(126, 5e7));
    expect(before.some((r) => r.id === 'seohaebaram')).toBe(true);
    expect(after.some((r) => r.id === 'seohaebaram')).toBe(false);
    expect(rivalNews({ month: 126 }, 1)[0]!.nameKo).toBe('서해바람 몰트');
    expect(departedRivals({ month: 125 })).toEqual([]);
    expect(departedRivals({ month: 126 }).map((d) => [d.nameKo, d.month])).toEqual([['서해바람 몰트', 126]]);
  });

  it('작년 순위는 결산이 24달 쌓여야 낸다', () => {
    expect(playerRank(withRevenue(20, 5e7)).yearAgo).toBeNull();
    expect(playerRank(withRevenue(30, 5e7)).yearAgo).not.toBeNull();
  });

  it('소식은 새것부터 · 아직 안 온 달의 소식은 없다', () => {
    const n = rivalNews({ month: 40 }, 10);
    expect(n.every((x) => x.month <= 40)).toBe(true);
    for (let i = 1; i < n.length; i++) expect(n[i - 1]!.month).toBeGreaterThanOrEqual(n[i]!.month);
  });

  it('상태를 바꾸지 않고 시장 몫은 0 그대로다 — 수요 · 봇에 닿지 않는다', () => {
    let s = fresh(3);
    s = advanceMonths(s, 3);
    const snap = JSON.stringify(s);
    rivalBoard(s); playerRank(s); rivalNews(s);
    expect(JSON.stringify(s)).toBe(snap);
    expect(s.world.rivals).toEqual([]);
    expect(rivalShare(s, 'whisky')).toBe(0);
  });

  it('데이터: id · 이름이 겹치지 않고 기준점 · 소식이 달 오름차순', () => {
    expect(new Set(RIVALS.map((r) => r.id)).size).toBe(RIVALS.length);
    expect(new Set(RIVALS.map((r) => r.nameKo)).size).toBe(RIVALS.length);
    for (const r of RIVALS) {
      for (let i = 1; i < r.revenue.length; i++) expect(r.revenue[i]![0]).toBeGreaterThan(r.revenue[i - 1]![0]);
      for (let i = 1; i < r.news.length; i++) expect(r.news[i]!.month).toBeGreaterThanOrEqual(r.news[i - 1]!.month);
    }
  });
});
