import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { winDelayButtonNote } from './alerts';

// [결정 #538] 12년 적격 통이 있고 승리 병입 전이면 여러 달 진행 버튼 옆 한 줄(막지 않는다) — 봇 X0 표준 시드 1 · 153개월(적격 1통 · 154개월 승리 직전)
const load = () => { const r = parsePlayFile(readFileSync('docs/playtest/stage3/win-delay/bot-x0-standard-seed1-m153.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };

describe('[결정 #538] 승리 지연 안내', () => {
  it('적격 통이 있고 병입 전이면 문구', () => {
    expect(winDelayButtonNote(load())).toBe('12년 적격 통 1개 — 병입하지 않고 진행하면 승리가 늦어지고 S 기준이 달마다 +2,500만');
  });
  it('승리 뒤 · 옛 판 · 적격 통 없음이면 없다', () => {
    const won = parsePlayFile(readFileSync('docs/playtest/stage3/proxy-won/proxy-won-standard-final.json', 'utf8'));
    if ('error' in won) throw new Error(won.error);
    expect(winDelayButtonNote(won.save)).toBeNull();
    const legacy = load(); legacy.rulesVersion = 'legacy-v15';
    expect(winDelayButtonNote(legacy)).toBeNull();
    const none = load(); none.inventory.casks = [];
    expect(winDelayButtonNote(none)).toBeNull();
  });
});
