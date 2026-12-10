import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { advanceUntil, blockingChoice } from '../sim';

// [결정 #490] 최종판 점검 세이브 — 대리 판 24개월(가동 증류기 1대) + 증류기 고장 카드. 화면 점검 기록 docs/playtest/stage3/block490.md
const load = () => { const r = parsePlayFile(readFileSync('docs/playtest/stage3/block490/proxy-standard-m024-still-breakdown.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };

describe('[결정 #490] 점검 세이브', () => {
  it('불러오면 고장 카드가 진행을 막는다', () => {
    expect(blockingChoice(load())?.defId).toBe('still_breakdown');
  });
  it('헤드리스 진행은 기본값으로 카드를 처리해 막힘이 풀린다', () => {
    const r = advanceUntil(load(), { months: 1 });
    expect(r.months).toBe(1);
    expect(blockingChoice(r.state)).toBeUndefined();
  });
});
