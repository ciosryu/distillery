import { migrateSave, type GameState } from '../sim';
import { BUILD_ID } from '../build';
import { collectUiMarks, parseUiMarks, type UiMarks } from './uiMarks';

// 플레이 기록 (플레이테스트용, mvp.md §7.2) — 사람이 한 판을 하는 데 실제로 든 시간을 잰다(mvp.md §7: 첫 24턴 ≤ 90분).
// GameState 밖에 둔다 — 세이브 스키마는 그대로이고 시뮬레이션은 이 값을 모른다.
// 시간은 "화면이 보이고 최근 2분 안에 입력이 있었던" 동안만 센다(창을 켜 두고 자리를 비운 시간은 빼려고).
// 기록 내보내기 = 세이브 + 이 기록을 한 파일로 — 피드백을 받은 세션이 그 판을 그대로 불러와 재현한다

export interface PlayTurn {
  /** 이 달로 넘어왔다 (진행 후 state.month) */
  month: number;
  /** 그때까지 누적 플레이 시간(ms) */
  activeMs: number;
  /** 그때까지 누적 행동 수(성공한 dispatch) */
  actions: number;
  /**
   * 이 달로 넘어오기 전(지난 턴) 한 행동의 종류별 횟수 — 행동 타입(`fillCasks`·`setPrice`…). 여러 달을 한 번에 넘기면 첫 달에만 붙는다.
   * 6차 판 분석(docs/playtest/6/arch.md ③): 행동 수만 있어 오래 걸린 턴에서 무엇을 했는지 정황으로만 볼 수 있었다. 옛 기록에는 없다
   */
  kinds?: Record<string, number>;
  /** 어떤 진행으로 넘어왔나 — 1개월 · 분기 · 1년 · 다음 알림까지(6차 판은 같은 시간 도장으로 추정했다). 옛 기록에는 없다 */
  advance?: AdvanceKind;
  /**
   * 이 달로 넘어오기 전 손 통입(`fillCasks`)으로 새로 찬 통 수 · 그중 통 크기의 `PARTIAL_FILL_SHARE` 미만으로 찬 통 수 ([제안 P-ARCH-88] — 9차 판:
   * 행동 수만 있어 덜 찬 통이 덜 채운 것인지 일부 병입한 것인지 가릴 수 없었다). 손 통입이 없던 턴 · 옛 기록에는 없다
   */
  fill?: FillTally;
  /**
   * [제안 P-ARCH-98 · 결정 #444 ⑥] 이 달로 넘어오기 전(지난 턴) 탭마다 머문 플레이 시간(ms) — 탭 id(`dashboard`·`sales`·`bottling`…) → ms.
   * `activeMs`와 같은 시계(화면이 보이고 최근 입력이 있던 5초 단위)라 합이 그 턴의 시간과 같다. 확인 창 · 결과 카드처럼 탭 위에 뜬 창의 시간은 그 아래 탭에 잡힌다.
   * 10 · 11차 판: 「시간이 어디서 나갔나」를 행동 수 회귀로만 짐작했다(docs/playtest/11/arch.md ②). 여러 달을 한 번에 넘기면 첫 달에만 붙는다 · 옛 기록에는 없다
   */
  tabMs?: Record<string, number>;
}

export interface FillTally { casks: number; partial: number }
/** 이보다 덜 차면 "덜 찬 통"으로 센다 — 원액 부피 ÷ 통 크기 (P-ARCH-88) */
export const PARTIAL_FILL_SHARE = 0.95;

export type AdvanceKind = 'month' | 'quarter' | 'year' | 'until' | 'other';
export const advanceKindOf = (months: number): AdvanceKind => (months === 1 ? 'month' : months === 3 ? 'quarter' : months === 12 ? 'year' : 'other');

export interface Playlog {
  v: 1;
  startedAt: number;
  activeMs: number;
  actions: number;
  turns: PlayTurn[];
  /** 되돌리기 횟수 (3차 MVP 플레이테스트 오너 요청) — 기록을 해석할 때 본다. 옛 기록에는 없다 */
  undos?: number;
  /** 빌드가 바뀐 기록 (#227) — 이 빌드로 처음 기록한 달. 옛 기록에는 없다 */
  builds?: { build: string; month: number; at: number }[];
  /** 오너가 "이 빌드로 계속"을 누른 빌드 (#241) — 머리글 경고는 이 빌드(없으면 판 시작 빌드)와 지금 빌드가 다를 때만 뜬다 */
  buildAck?: string;
  /** 다음 턴 기록에 붙일, 이번 턴에 한 행동 종류별 횟수(기록하면 비운다) */
  pendingKinds?: Record<string, number>;
  /** 다음 턴 기록에 붙일, 이번 턴 손 통입 합계(기록하면 비운다 · P-ARCH-88) */
  pendingFill?: FillTally;
  /** 다음 턴 기록에 붙일, 이번 턴 탭별 머문 시간(기록하면 비운다 · P-ARCH-98) */
  pendingTabMs?: Record<string, number>;
  /**
   * [#388 ① A1] 여러 달 진행 한 번마다 — 시작 달 · 진행 종류 · 운영 모드였나 · 고른 달 수 · 실제로 간 달 수 · 멈춘 사유(끝까지 가면 없음).
   * PM 요청: 사람 판에서 「분기 진행이 끝까지 간 횟수」 · 중간 멈춤 사유별(IB 입찰 멈춤을 둘지 정하는 근거). 옛 기록에는 없다
   */
  advances?: AdvanceRecord[];
}

export interface AdvanceRecord { month: number; kind: AdvanceKind; ops: boolean; asked: number; went: number; stop?: string }

/** 기록 내보내기 파일 */
export interface PlayFile {
  kind: 'distillery-playtest';
  v: 1;
  exportedAt: string;
  playlog: Playlog | null;
  save: GameState;
  /** 내보낸 빌드(커밋) — 옛 파일에는 없다 */
  build?: string;
  /** [결정 #462 R6] 닫은 할 일 · 닫은 띠 · 본 새 시설 — 옛 파일에는 없다(`uiMarks.ts`) */
  ui?: UiMarks;
}

const KEY = 'distillery-tycoon/playlog';
/** 마지막 입력 뒤 이만큼 지나면 자리를 비운 것으로 본다 */
export const IDLE_MS = 120_000;
const TICK_MS = 5_000;

export const freshPlaylog = (now = Date.now()): Playlog => ({ v: 1, startedAt: now, activeMs: 0, actions: 0, turns: [] });

/** 진행으로 넘어온 달들을 기록한다 (순수 함수). 여러 달을 한 번에 넘기면 같은 시간·행동 수로 한 달씩 남긴다 */
export function withTurns(log: Playlog, fromMonth: number, toMonth: number, advance?: AdvanceKind): Playlog {
  if (toMonth <= fromMonth) return log;
  const add: PlayTurn[] = [];
  const kinds = log.pendingKinds && Object.keys(log.pendingKinds).length ? log.pendingKinds : undefined;
  const fill = log.pendingFill && log.pendingFill.casks > 0 ? log.pendingFill : undefined;
  const tabMs = log.pendingTabMs && Object.keys(log.pendingTabMs).length ? log.pendingTabMs : undefined;
  for (let m = fromMonth + 1; m <= toMonth; m++) {
    const first = m === fromMonth + 1;
    add.push({ month: m, activeMs: log.activeMs, actions: log.actions, ...(first && kinds ? { kinds } : {}), ...(first && fill ? { fill } : {}), ...(first && tabMs ? { tabMs } : {}), ...(advance ? { advance } : {}) });
  }
  const { pendingKinds: _done, pendingFill: _fill, pendingTabMs: _tabs, ...rest } = log;
  return { ...rest, turns: [...log.turns, ...add] };
}

/**
 * 최근 행동 횟수 (순수 함수) — `sinceMonth` 뒤로 넘어온 턴들의 행동 종류 기록(`kinds`) + 아직 턴으로 넘기지 않은 이번 달(`pendingKinds`).
 * 옛 기록(행동 종류가 없는 판)은 0. 화면 안내용(P-ARCH-65 — 손 통입이 잦으면 자동 통입 권유)
 */
export function recentActionCount(log: Pick<Playlog, 'turns' | 'pendingKinds'>, type: string, sinceMonth: number): number {
  return log.turns.filter((t) => t.month > sinceMonth).reduce((n, t) => n + (t.kinds?.[type] ?? 0), 0) + (log.pendingKinds?.[type] ?? 0);
}

/** 성공한 행동 하나 (순수 함수) — 누적 수와, 다음 턴 기록에 붙일 종류별 횟수 */
export function withAction(log: Playlog, type?: string): Playlog {
  if (!type) return { ...log, actions: log.actions + 1 };
  return { ...log, actions: log.actions + 1, pendingKinds: { ...log.pendingKinds, [type]: (log.pendingKinds?.[type] ?? 0) + 1 } };
}

/** 플레이 시계 한 칸 (순수 함수 · P-ARCH-98) — 누적 시간에 더하고, 탭을 알면 이번 턴 그 탭 몫에도 더한다 */
export function withTick(log: Playlog, ms: number, tab?: string): Playlog {
  const next = { ...log, activeMs: log.activeMs + ms };
  return tab ? { ...next, pendingTabMs: { ...log.pendingTabMs, [tab]: (log.pendingTabMs?.[tab] ?? 0) + ms } } : next;
}

/**
 * 손 통입 한 번의 결과 (순수 함수 · P-ARCH-88) — 고른 통 가운데 전에는 비었고 지금은 원액이 든 통 수, 그중 원액이 통 크기의 `PARTIAL_FILL_SHARE` 미만인 통 수.
 * 상태는 읽기만 한다(세이브 · sim 출력 불변)
 */
export function fillTally(before: Pick<GameState, 'inventory'>, after: Pick<GameState, 'inventory'>, caskIds: readonly string[]): FillTally {
  let casks = 0, partial = 0;
  for (const id of caskIds) {
    const was = before.inventory.casks.find((c) => c.id === id);
    const now = after.inventory.casks.find((c) => c.id === id);
    if (!was || was.contents || !now?.contents) continue;
    casks++;
    if (now.contents.volumeL < now.sizeL * PARTIAL_FILL_SHARE) partial++;
  }
  return { casks, partial };
}
export function withFill(log: Playlog, t: FillTally): Playlog {
  if (!t.casks) return log;
  const p = log.pendingFill ?? { casks: 0, partial: 0 };
  return { ...log, pendingFill: { casks: p.casks + t.casks, partial: p.partial + t.partial } };
}

/** 빌드가 바뀌었으면 기록한다 (순수 함수) — 마지막으로 남긴 빌드와 같으면 그대로 */
export function withBuild(log: Playlog, build: string, month: number, now = Date.now()): Playlog {
  if (log.builds?.at(-1)?.build === build) return log;
  return { ...log, builds: [...(log.builds ?? []), { build, month, at: now }] };
}

/**
 * 판 도중 빌드가 바뀌었나 (#241) — 기준 = 오너가 확인한 빌드 → 판 시작 빌드(세이브 `scenario.startBuild`) → 플레이 기록의 첫 빌드.
 * 다르면 { from: 기준, to: 지금, sinceMonth: 지금 빌드를 처음 기록한 달 }. 같거나 기준을 모르면 null (순수 함수)
 */
export function buildDrift(log: Pick<Playlog, 'builds' | 'buildAck'>, startBuild: string | undefined, current: string): { from: string; to: string; sinceMonth: number | null } | null {
  const base = log.buildAck ?? startBuild ?? log.builds?.[0]?.build;
  if (!base || base === current) return null;
  const since = [...(log.builds ?? [])].reverse().find((b) => b.build === current)?.month ?? null;
  return { from: base, to: current, sinceMonth: since };
}

/** 이 달에 처음 닿았을 때의 누적 플레이 시간(ms). 아직 못 닿았으면 null */
export const activeMsAt = (log: Playlog, month: number): number | null => log.turns.find((t) => t.month >= month)?.activeMs ?? null;

function load(): Playlog | null {
  try {
    const raw = localStorage.getItem(KEY);
    const l = raw ? (JSON.parse(raw) as Playlog) : null;
    return l?.v === 1 ? l : null;
  } catch {
    return null;
  }
}
function store(): void {
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* 기록은 부가 정보 — 실패해도 게임은 그대로 */ }
}

let log: Playlog = (typeof localStorage !== 'undefined' && load()) || freshPlaylog();
let lastInput = Date.now();
let clock: ReturnType<typeof setInterval> | null = null;

export const getPlaylog = (): Playlog => log;
export function resetPlaylog(): void { log = freshPlaylog(); store(); }
export function replacePlaylog(l: Playlog | null): void { log = l?.v === 1 ? l : freshPlaylog(); store(); }
/** 머리글 경고에서 "이 빌드로 계속" (#241) — 기록(builds)은 그대로 남는다 */
export function ackBuild(build: string): void { log = { ...log, buildAck: build }; store(); }
export function recordAction(type?: string): void { log = withAction(log, type); store(); }
/** 손 통입 결과를 이번 턴 합계에 더한다 (P-ARCH-88) */
export function recordFill(t: FillTally): void { const next = withFill(log, t); if (next !== log) { log = next; store(); } }
/** 다음 진행의 종류 — store가 엔진을 부르기 직전에 정하고, 달이 넘어간 기록에 붙인 뒤 비운다 */
let nextAdvance: AdvanceKind | undefined;
/** 지금 보고 있는 탭 (App이 알린다 · P-ARCH-98) — 시계가 한 칸 갈 때 이 탭에 시간을 단다 */
let currentTab: string | undefined;
export function setPlayTab(tab: string | undefined): void { currentTab = tab; }
export function setNextAdvance(k: AdvanceKind | undefined): void { nextAdvance = k; }
/** 여러 달 진행 한 번 (순수 함수 · #388 ① A1) — 1개월 진행은 남기지 않는다(턴 기록 `advance`로 이미 센다) */
export function withAdvance(log: Playlog, r: AdvanceRecord): Playlog {
  if (r.asked <= 1) return log;
  return { ...log, advances: [...(log.advances ?? []), r] };
}
/**
 * 운영 모드 진행 요약 (순수 함수 · #388 ① A1 — playlog-report가 쓴다): 운영 모드로 진행한 횟수 · 그 진행이 시작한 달들 ·
 * 분기 진행 시도 · 끝까지 간 수 · 중간 멈춤 사유별 수. 운영 모드 밖 분기 진행도 따로 센다(비교용)
 */
export function opsAdvanceSummary(advances: readonly AdvanceRecord[] = []): { opsRuns: number; opsFirstMonth: number | null; quarter: { ops: boolean; tried: number; full: number; stops: Record<string, number> }[] } {
  const ops = advances.filter((a) => a.ops);
  const quarter = [true, false].map((on) => {
    const q = advances.filter((a) => a.kind === 'quarter' && a.ops === on);
    const stops: Record<string, number> = {};
    for (const a of q) if (a.stop) stops[a.stop] = (stops[a.stop] ?? 0) + 1;
    return { ops: on, tried: q.length, full: q.filter((a) => a.went >= a.asked).length, stops };
  });
  return { opsRuns: ops.length, opsFirstMonth: ops.length ? Math.min(...ops.map((a) => a.month)) : null, quarter };
}
export function recordAdvance(r: AdvanceRecord): void { const next = withAdvance(log, r); if (next !== log) { log = next; store(); } }
export function recordTurns(fromMonth: number, toMonth: number): void { log = withBuild(withTurns(log, fromMonth, toMonth, nextAdvance), BUILD_ID, fromMonth); store(); }
/** 화면을 연 빌드를 남긴다 — 페이지를 다시 열어 빌드가 바뀌었으면 그 달로 (App 시작 때 한 번) */
export function recordBuild(month: number): void { const next = withBuild(log, BUILD_ID, month); if (next !== log) { log = next; store(); } }
/** 한 턴 되돌리기 — 되돌린 달 뒤의 턴 기록을 지우고 횟수를 센다. 플레이 시간은 그대로(실제로 쓴 시간이다) */
export function recordUndo(toMonth: number): void { log = { ...log, turns: log.turns.filter((t) => t.month <= toMonth), undos: (log.undos ?? 0) + 1 }; store(); }

/** 브라우저에서 한 번 부른다 — 입력을 보고, 화면이 보이며 최근에 입력이 있었던 동안만 시간을 더한다 */
export function startPlayClock(): void {
  if (clock || typeof window === 'undefined') return;
  const touch = () => { lastInput = Date.now(); };
  for (const ev of ['pointerdown', 'keydown', 'wheel'] as const) window.addEventListener(ev, touch, { passive: true });
  clock = setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - lastInput < IDLE_MS) { log = withTick(log, TICK_MS, currentTab); store(); }
  }, TICK_MS);
}

/** 세이브 + 플레이 기록을 파일로 내려받는다 */
export function exportPlayFile(s: GameState): void {
  const file: PlayFile = { kind: 'distillery-playtest', v: 1, exportedAt: new Date().toISOString(), build: BUILD_ID, playlog: log, save: s, ui: collectUiMarks(s.seed) };
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  // 파일 이름에 모드를 넣는다 (mvp / sandbox) — 첫 플레이테스트가 샌드박스였던 것을 파일만 보고도 알 수 있게 (할 일 ⓪)
  const mode = s.scenario ? `mvp-${s.scenario.tierId}` : 'sandbox';
  // 파일 이름은 ASCII만 — 한글이 섞이면 이름을 버리고 "download"로 받는 환경이 있다
  a.download = `distillery-${mode}-y${Math.floor(s.month / 12) + 1}m${(s.month % 12) + 1}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.json`;
  document.body.appendChild(a); // 문서에 붙여야 download 이름이 지켜지는 브라우저가 있다
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** 내보낸 파일(또는 세이브 JSON만)을 읽는다 — 옛 세이브는 마이그레이션 체인으로 올린다 */
export function parsePlayFile(text: string): { save: GameState; playlog: Playlog | null; ui: UiMarks | null } | { error: string } {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { error: 'JSON 파일이 아닙니다' }; }
  const wrapped = (data as Partial<PlayFile>)?.kind === 'distillery-playtest';
  const save = migrateSave(wrapped ? (data as PlayFile).save : data);
  if (!save) return { error: '이 게임의 세이브가 아니거나 읽을 수 없는 버전입니다' };
  const pl = wrapped ? (data as PlayFile).playlog : null;
  return { save, playlog: pl?.v === 1 ? pl : null, ui: wrapped ? parseUiMarks((data as PlayFile).ui, save.seed) : null };
}
