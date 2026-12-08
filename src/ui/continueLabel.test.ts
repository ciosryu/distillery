// [결정 #480] ② 결과 화면 [계속 운영] — 닿는 후반 목표만 「다음 목표」로, 없으면 가장 빨리 닿는 달만(새 목표 · 보상 없음 — MGT 동의 P-ARCH-104)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lateGoalReachable, lateGoalsOf, type GameState } from '../sim';
import { parsePlayFile } from '../store/playlog';
import { continueLabel } from './continueLabel';

const load = (p: string): GameState => {
  const r = parsePlayFile(readFileSync(p, 'utf8'));
  if ('error' in r) throw new Error(r.error);
  return r.save;
};

describe('[결정 #480] ② [계속 운영]에 닿는 목표를 잇는다', () => {
  it('11차 163개월(띠 · 라운지 · 300병 달성): 「15년 첫 출하」를 다음 목표로 내밀지 않고 가장 빨리 닿는 달만 알린다', () => {
    const s = load('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json');
    expect(continueLabel(s)).toBe('계속 운영 — 15년 싱글 몰트 첫 출하: 빨라야 2054년 10월(15년 측정 창 뒤)');
  });
  it('7차 155개월: 닿는 목표(띠)가 있으면 그것만 — 측정 창 뒤의 15년은 빠진다', () => {
    const s = load('docs/playtest/7/distillery-mvp-standard-y13m12-202611201440.json');
    expect(continueLabel(s)).toBe('계속 운영 — 다음 목표: 숙성고 5 ~ 9년 띠 6통');
  });
  it('10차 153개월: 15년은 측정 창 뒤 → 달만 알린다', () => {
    const s = load('docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json');
    expect(continueLabel(s)).toMatch(/^계속 운영 — 15년 싱글 몰트 첫 출하: 빨라야 \d+년 \d+월\(15년 측정 창 뒤\)$/);
  });
  it('라운지가 없고 공사 + 12개월이 기한을 넘으면 라운지는 닿지 않는다(MGT 보탬)', () => {
    const s = load('docs/playtest/9/distillery-mvp-standard-y14m4-202611250055.json');
    const lounge = lateGoalsOf(s).find((g) => g.id === 'lounge_3')!;
    expect(s.production.equipment.some((e) => e.catalogId === 'visitor_vip')).toBe(false);
    expect(lateGoalReachable(s, lounge)).toBe(false);
    expect(lateGoalReachable({ ...s, month: lounge.byMonth! - 19 } as GameState, lounge)).toBe(true);
  });
  it('목표가 하나도 남지 않으면 「목표 없이」', () => {
    const s = load('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json');
    const all = { ...s, progress: { ...s.progress, lateGoals: lateGoalsOf(s).map((g) => ({ id: g.id, month: s.month, result: 'done' as const })) } } as GameState;
    expect(continueLabel(all)).toBe('계속 운영 (목표 없이)');
  });
});
