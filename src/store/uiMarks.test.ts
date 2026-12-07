import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newScenarioGame } from '../sim';
import { parsePlayFile, type PlayFile } from './playlog';
import { collectUiMarks, parseUiMarks, readMark, restoreUiMarks, UI_MARK_MAX, writeMark } from './uiMarks';

// [결정 #462 R6] 닫은 할 일 · 닫은 띠 · 본 새 시설을 내보내는 파일에 싣는다 — 왕복 시험
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() }; };
const g = globalThis as { localStorage?: unknown };
const game = (seed = 7) => newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed, rules: 'v16' });
const fileOf = (s: ReturnType<typeof game>, ui?: unknown): string => JSON.stringify({ kind: 'distillery-playtest', v: 1, exportedAt: '2026-12-07T00:00:00Z', playlog: null, save: s, ...(ui === undefined ? {} : { ui }) } as PlayFile);

describe('R6 — 닫기 표시를 파일에 싣는다', () => {
  beforeEach(() => { g.localStorage = mem(); });
  afterEach(() => { delete g.localStorage; });

  it('왕복: 이 기기에서 닫은 것 → 파일 → 빈 기기에서 불러오면 그대로', () => {
    const s = game();
    writeMark('closedTodos', s.seed, ['unsold:P1', 'visitor']);
    writeMark('seenChoices', s.seed, ['mid:refill12', 'ops']);
    writeMark('seenFacilities', s.seed, ['lounge_1']);
    const text = fileOf(s, collectUiMarks(s.seed));
    g.localStorage = mem(); // 다른 기기
    expect(readMark('closedTodos', s.seed)).toEqual([]);
    const r = parsePlayFile(text);
    if ('error' in r) throw new Error(r.error);
    expect(r.ui).toEqual({ seed: s.seed, closedTodos: ['unsold:P1', 'visitor'], seenChoices: ['mid:refill12', 'ops'], seenFacilities: ['lounge_1'] });
    restoreUiMarks(r.ui!);
    expect(collectUiMarks(s.seed)).toEqual(r.ui);
  });

  it('옛 파일(`ui` 없음) · 세이브 JSON만 → ui는 null — 이 기기의 표시를 건드리지 않는다', () => {
    const s = game();
    writeMark('closedTodos', s.seed, ['visitor']);
    const a = parsePlayFile(fileOf(s)); const b = parsePlayFile(JSON.stringify(s));
    if ('error' in a || 'error' in b) throw new Error('읽기 실패');
    expect(a.ui).toBeNull();
    expect(b.ui).toBeNull();
    expect(readMark('closedTodos', s.seed)).toEqual(['visitor']);
  });

  it('다른 판(시드)의 표시는 받지 않는다', () => {
    const s = game(7);
    const r = parsePlayFile(fileOf(s, { seed: 8, closedTodos: ['visitor'], seenChoices: [], seenFacilities: [] }));
    if ('error' in r) throw new Error(r.error);
    expect(r.ui).toBeNull();
  });

  it('불러오면 파일의 표시로 바꾼다(합치지 않는다) — 내보낸 때의 화면으로 돌아간다', () => {
    const s = game();
    writeMark('closedTodos', s.seed, ['a', 'b']);
    restoreUiMarks({ seed: s.seed, closedTodos: ['b', 'c'], seenChoices: [], seenFacilities: [] });
    expect(readMark('closedTodos', s.seed)).toEqual(['b', 'c']);
  });

  it('손상된 칸: 문자열이 아닌 항목 · 겹친 항목 · 너무 긴 목록은 버린다', () => {
    const many = Array.from({ length: UI_MARK_MAX + 50 }, (_, i) => `k${i}`);
    const m = parseUiMarks({ seed: 7, closedTodos: ['a', 3, null, 'a', { x: 1 }, 'x'.repeat(201)], seenChoices: 'nope', seenFacilities: many }, 7)!;
    expect(m.closedTodos).toEqual(['a']);
    expect(m.seenChoices).toEqual([]);
    expect(m.seenFacilities.length).toBe(UI_MARK_MAX);
    expect(parseUiMarks(null, 7)).toBeNull();
    expect(parseUiMarks('x', 7)).toBeNull();
  });

  it('저장소 키 · 꼴은 옛 그대로 — 이미 닫아 둔 것이 읽힌다', () => {
    const ls = g.localStorage as ReturnType<typeof mem>;
    ls.setItem('distillery-tycoon/todo-closed', JSON.stringify({ seed: 7, ids: ['visitor'] }));
    ls.setItem('distillery-tycoon/seen-choices', JSON.stringify({ seed: 7, keys: ['ops'] }));
    ls.setItem('distillery-tycoon/seen-facilities', JSON.stringify({ seed: 7, ids: ['lounge_1'] }));
    expect(collectUiMarks(7)).toEqual({ seed: 7, closedTodos: ['visitor'], seenChoices: ['ops'], seenFacilities: ['lounge_1'] });
    expect(collectUiMarks(8)).toEqual({ seed: 8, closedTodos: [], seenChoices: [], seenFacilities: [] });
  });

  it('저장소가 막혀 있으면 빈 목록 · false — 던지지 않는다', () => {
    g.localStorage = { getItem: () => { throw new Error('막힘'); }, setItem: () => { throw new Error('막힘'); } };
    expect(readMark('closedTodos', 7)).toEqual([]);
    expect(writeMark('closedTodos', 7, ['a'])).toBe(false);
    expect(() => restoreUiMarks({ seed: 7, closedTodos: ['a'], seenChoices: [], seenFacilities: [] })).not.toThrow();
  });

  it('[S3 3차] 본 줄 기록(todoSeen)도 왕복한다 · 비어 있으면 싣지 않는다(옛 꼴 그대로) · 이 칸이 없는 파일을 불러오면 기록을 비운다', () => {
    const s = game();
    expect(collectUiMarks(s.seed)).toEqual({ seed: s.seed, closedTodos: [], seenChoices: [], seenFacilities: [] }); // 칸 없음 — R6 파일과 같은 꼴
    writeMark('todoSeen', s.seed, ['stockout#abc:10:12', '@view:12']);
    const text = fileOf(s, collectUiMarks(s.seed));
    g.localStorage = mem();
    const r = parsePlayFile(text);
    if ('error' in r) throw new Error(r.error);
    expect(r.ui?.todoSeen).toEqual(['stockout#abc:10:12', '@view:12']);
    restoreUiMarks(r.ui!);
    expect(readMark('todoSeen', s.seed)).toEqual(['stockout#abc:10:12', '@view:12']);
    // R6 때 내보낸 파일(`ui`는 있고 `todoSeen`은 없다) — 닫기 표시는 되살리고 본 줄 기록은 비운다(줄이 모두 새 줄로 돌아갈 뿐)
    const old = parsePlayFile(fileOf(s, { seed: s.seed, closedTodos: ['visitor'], seenChoices: [], seenFacilities: [] }));
    if ('error' in old) throw new Error(old.error);
    expect(old.ui).toEqual({ seed: s.seed, closedTodos: ['visitor'], seenChoices: [], seenFacilities: [] });
    restoreUiMarks(old.ui!);
    expect(readMark('closedTodos', s.seed)).toEqual(['visitor']);
    expect(readMark('todoSeen', s.seed)).toEqual([]);
  });

  it('세이브(상태)는 그대로다 — 표시는 파일의 옆 칸에만 있다', () => {
    const s = game();
    const r = parsePlayFile(fileOf(s, collectUiMarks(s.seed)));
    if ('error' in r) throw new Error(r.error);
    expect(JSON.stringify(r.save)).toBe(JSON.stringify(parsePlayFileSave(fileOf(s))));
  });
});

function parsePlayFileSave(text: string) { const r = parsePlayFile(text); if ('error' in r) throw new Error(r.error); return r.save; }
