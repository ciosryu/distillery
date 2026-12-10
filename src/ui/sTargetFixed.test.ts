import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import type { GameState } from '../sim';
import { sNetWorthTarget } from '../sim/progress';
import { shownSTarget, sTargetFixed } from './MvpHome';

// [결정 #532] 승리 달 대리 판 — 승리 뒤 대시보드의 S 등급 기준은 판정 때 값으로 멈춘다(「이번 달에 팔면」 문턱은 미룬 개월만큼 계속 오른다)
const load = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/stage3/proxy-won/proxy-won-standard-final.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };

describe('승리 뒤 S 등급 기준', () => {
  it('승리한 판은 판정이 적은 S 문턱을 보인다', () => {
    const s = load();
    const v = s.progress.verdict!.sNetWorthTarget!;
    expect(sTargetFixed(s)).toBe(v);
    expect(shownSTarget(s)).toBe(v);
    expect(sNetWorthTarget(s)!).toBeGreaterThan(v); // 대리 판 세이브: 승리 뒤 몇 달 — 이번 달 문턱은 더 오른 상태
  });
  it('판정이 없으면 이번 달 문턱 그대로', () => {
    const s = load();
    s.progress.verdict = undefined;
    expect(sTargetFixed(s)).toBeNull();
    expect(shownSTarget(s)).toBe(sNetWorthTarget(s));
  });
});
