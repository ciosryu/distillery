import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../store/playlog';
import type { GameState } from '../sim';
import { verdictFresh } from './Verdict';

// [P-ARCH-94 (나)] 결과 카드는 판정 달에만 전체 — 그 뒤로는 닫지 않았어도 한 줄 띠. 10차 153 세이브: 151 판정 · 닫지 않음 · 153개월
const load = (): GameState => {
  const r = parsePlayFile(readFileSync('docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json', 'utf8')); if ('error' in r) throw new Error(r.error);
  return r.save;
};

describe('결과 카드 접기 (P-ARCH-94)', () => {
  it('10차 153 — 판정(151) 뒤 2개월 · 닫지 않음 → 띠로 접힌다', () => {
    const s = load();
    expect(s.progress.verdict!.acknowledged).toBeFalsy();
    expect(s.progress.verdict!.month).toBe(151);
    expect(verdictFresh(s)).toBe(false);
  });
  it('판정 달에는 전체 카드', () => {
    const s = load();
    s.month = s.progress.verdict!.month;
    expect(verdictFresh(s)).toBe(true);
  });
  it('명작을 받은 달은 전체 카드 · 다음 달은 띠(판정을 이미 닫았어도 같은 규칙)', () => {
    const s = load();
    s.progress.verdict!.acknowledged = true;
    s.progress.masterpiece = { month: s.month, productId: s.commerce.products[0]!.id, lotId: 'L', quality: 85, awareness: 0.7, ageYears: 15 };
    expect(verdictFresh(s)).toBe(true);
    s.month += 1;
    expect(verdictFresh(s)).toBe(false);
  });
});
