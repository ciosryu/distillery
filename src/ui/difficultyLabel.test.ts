import { describe, expect, it } from 'vitest';
import { KNOBS, PRESET_LEVELS, normalizeDifficulty } from '../sim/content/difficulty';
import { BASE_WAGE_DRIFT_V16 } from '../sim/rules';
import { HARD_STACK_WARN_AT, PRESET_WHAT, difficultyLabel, hardCount, hardWageDriftPct } from './difficultyLabel';

describe('F6c — 난이도 화면 문구', () => {
  it('프리셋은 이름 · Custom은 보통이 아닌 영역만 · 전부 보통인 Custom은 "모두 보통" · Hard 수', () => {
    expect(difficultyLabel(normalizeDifficulty('normal'))).toBe('보통');
    expect(difficultyLabel(normalizeDifficulty('hard'))).toBe('어려움');
    expect(difficultyLabel(normalizeDifficulty({ preset: 'custom', levels: { ...PRESET_LEVELS.normal, macro: 3, finance: 1 } }))).toBe('사용자 설정(거시경제 어려움 · 금융 환경 쉬움)');
    expect(difficultyLabel(normalizeDifficulty({ preset: 'custom', levels: PRESET_LEVELS.normal }))).toBe('사용자 설정(모두 보통)');
    expect(hardCount(normalizeDifficulty('hard'))).toBe(2); // 잠긴 경쟁·변덕만 조금인 거시·취향·원자재는 세지 않는다(P-ARCH-60)
    expect(difficultyLabel(normalizeDifficulty({ preset: 'custom', levels: { ...PRESET_LEVELS.normal, competition: 3 } }))).toBe('사용자 설정(모두 보통)'); // 잠긴 영역은 문구에 안 나온다
    expect(hardCount(normalizeDifficulty({ preset: 'custom', levels: { ...PRESET_LEVELS.normal, macro: 3, supply: 3 } }))).toBe(0);
    expect(hardCount(normalizeDifficulty({ preset: 'custom', levels: { ...PRESET_LEVELS.normal, incidents: 3, finance: 3 } }))).toBe(2);
    expect(HARD_STACK_WARN_AT).toBe(1); // 사고·금융 둘 중 하나라도 어려움이면 경고(PM 판단)
  });
});

describe('[결정 #497] Hard 급여 상승 문구는 손잡이 값에서 만든다', () => {
  it('문구의 %는 v16 기본 상승률 × Hard wageDrift', () => {
    const pct = BASE_WAGE_DRIFT_V16 * KNOBS['finance.wageDrift'].hard * 100;
    expect(hardWageDriftPct()).toBeCloseTo(pct, 6);
    expect(PRESET_WHAT.hard).toContain(`급여가 해마다 ${hardWageDriftPct()}% 오른다`);
  });
});
