import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { caskEligibility } from './ledger';
import { migrateSave } from './migrate';
import { newGame } from './newGame';
import { bottleCandidates, byKnownEstimate, bySampleOrder, sampleTargets, type BottleCandidate } from './warehouse';

// 단계 T · T-a 병입 직전 후보 집합 · 정렬 (prod-stage-t.md §T-a) — 측정 정의. 게임 동작에 쓰지 않고 상태를 바꾸지 않는다
const load = (f: string) => {
  const s = migrateSave(JSON.parse(readFileSync(f, 'utf8')).save);
  if (!s) throw new Error(f);
  return s;
};
const S6 = 'docs/playtest/6/distillery-mvp-standard-y14m3-202611190926.json'; // 158개월 · 적격 통 12
const c = (id: string, woodMonths: number, penalty: number | null, est?: number): BottleCandidate => ({ id, woodMonths, penalty, moved: false, known: est == null ? null : { estQuality: est, sigma: 7, month: 0, from: 'own' } });

describe('bottleCandidates', () => {
  it('h 0 = 지금 승리 적격 통(caskEligibility)과 같은 집합 · 상태 불변', () => {
    const s = load(S6);
    const before = JSON.stringify(s);
    const got = bottleCandidates(s, 0);
    expect(JSON.stringify(s)).toBe(before);
    const want = s.inventory.casks.filter((x) => caskEligibility(s, x).eligible).map((x) => x.id).sort();
    expect(got.map((x) => x.id).sort()).toEqual(want);
    expect(got.length).toBe(12);
    // 다음 달(h 1) · 36개월(h 36) 집합은 지금 집합을 품는다
    const ids1 = new Set(bottleCandidates(s, 1).map((x) => x.id));
    const ids36 = new Set(bottleCandidates(s, 36).map((x) => x.id));
    for (const x of got) { expect(ids1.has(x.id)).toBe(true); expect(ids36.has(x.id)).toBe(true); }
  });

  it('돌려주는 순서 = 샘플 순서 · 목재 개월은 적격 판정 값', () => {
    const s = load(S6);
    const got = bottleCandidates(s, 36);
    expect(got).toEqual([...got].sort(bySampleOrder));
    for (const x of got) expect(x.woodMonths).toBe(caskEligibility(s, s.inventory.casks.find((k) => k.id === x.id)!).woodMonths);
  });

  it('새 판(통 없음)은 빈 목록', () => {
    expect(bottleCandidates(newGame({ seed: 1 }), 36)).toEqual([]);
  });
});

describe('정렬', () => {
  it('샘플 순서: 감점 낮은 순(모르면 뒤) → 목재 많은 순 → id', () => {
    const xs = [c('K3', 140, null), c('K2', 150, 5), c('K1', 150, 5), c('K4', 160, 2), c('K5', 170, 5)];
    expect([...xs].sort(bySampleOrder).map((x) => x.id)).toEqual(['K4', 'K5', 'K1', 'K2', 'K3']);
  });

  it('X0-Q: 아는 추정 높은 순(없으면 뒤) → 같으면 샘플 순서', () => {
    const xs = [c('A', 150, 9, 70), c('B', 150, 1, 70), c('C', 150, 0), c('D', 150, 5, 88)];
    expect([...xs].sort(byKnownEstimate).map((x) => x.id)).toEqual(['D', 'B', 'A', 'C']);
  });

  it('S2 대상: 샘플 순서 앞 k통 · 후보가 적으면 모두 · 입력을 바꾸지 않는다', () => {
    const xs = [c('K9', 150, 9), c('K1', 150, 1), c('K5', 150, 5)];
    expect(sampleTargets(xs, 2)).toEqual(['K1', 'K5']);
    expect(sampleTargets(xs, 6)).toEqual(['K1', 'K5', 'K9']);
    expect(sampleTargets(xs, 0)).toEqual([]);
    expect(xs.map((x) => x.id)).toEqual(['K9', 'K1', 'K5']);
  });
});
