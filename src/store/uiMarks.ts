// [결정 #462 R6] 판(시드)별 「닫기 · 본 적 있음」 표시 — 닫은 할 일(#448) · 닫은 「새로 열림」 띠(#416) · 본 새 시설(#388).
// 평소에는 브라우저 저장소에 두고(시뮬레이션 상태 밖 — 봇 · 결정성 · 마이그레이션에 닿지 않는다), **내보내는 파일**(`PlayFile.ui`)에 같이 실어
// 다른 기기에서 불러와도 닫은 것이 다시 뜨지 않게 한다. 저장소 키와 꼴은 옛 그대로라 이미 닫아 둔 것은 그대로 읽힌다

export type UiMarkKind = 'closedTodos' | 'seenChoices' | 'seenFacilities' | 'todoSeen';
/** `todoSeen`([통합 목록 S3 3차]) — 할 일 줄을 처음 · 마지막으로 본 달(`ui/alerts.ts todoAges`). 이 칸이 생기기 전 파일에는 없다(비어 있으면 싣지 않는다) */
export interface UiMarks { seed: number; closedTodos: string[]; seenChoices: string[]; seenFacilities: string[]; todoSeen?: string[] }

const SLOT: Record<UiMarkKind, { key: string; field: 'ids' | 'keys' }> = {
  closedTodos: { key: 'distillery-tycoon/todo-closed', field: 'ids' },
  seenChoices: { key: 'distillery-tycoon/seen-choices', field: 'keys' },
  seenFacilities: { key: 'distillery-tycoon/seen-facilities', field: 'ids' },
  todoSeen: { key: 'distillery-tycoon/todo-seen', field: 'keys' },
};
const KINDS = Object.keys(SLOT) as UiMarkKind[];
/** 파일에서 받아들이는 한 종류의 최대 개수 — 손상 · 조작된 파일이 저장소를 채우지 못하게 */
export const UI_MARK_MAX = 2_000;
/** 파일에서 표시를 되살린 뒤 쏘는 신호 — 화면이 다시 읽는다 */
export const UI_MARKS_EVENT = 'distillery-tycoon:ui-marks';

const strings = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((v): v is string => typeof v === 'string' && v.length <= 200))].slice(0, UI_MARK_MAX) : []);

/** 이 판(시드)의 표시 한 종류 — 다른 판 것이거나 저장소가 막혀 있으면 빈 목록 */
export function readMark(kind: UiMarkKind, seed: number): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SLOT[kind].key) ?? 'null') as Record<string, unknown> | null;
    return v && v.seed === seed ? strings(v[SLOT[kind].field]) : [];
  } catch { return []; }
}

/** 표시 한 종류를 적는다 — 저장소가 막혀 있으면 false(화면은 이번 화면 동안만 기억한다) */
export function writeMark(kind: UiMarkKind, seed: number, list: readonly string[]): boolean {
  try { localStorage.setItem(SLOT[kind].key, JSON.stringify({ seed, [SLOT[kind].field]: [...list] })); return true; } catch { return false; }
}

/** 내보낼 파일에 실을 묶음 */
export const collectUiMarks = (seed: number): UiMarks => {
  const todoSeen = readMark('todoSeen', seed);
  return { seed, closedTodos: readMark('closedTodos', seed), seenChoices: readMark('seenChoices', seed), seenFacilities: readMark('seenFacilities', seed), ...(todoSeen.length ? { todoSeen } : {}) };
};

/** 파일의 `ui` 칸을 읽는다 — 꼴이 아니거나 다른 판(시드) 것이면 null(문자열이 아닌 항목 · 너무 긴 목록은 버린다) */
export function parseUiMarks(x: unknown, seed: number): UiMarks | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (o.seed !== seed) return null;
  const todoSeen = strings(o.todoSeen);
  return { seed, closedTodos: strings(o.closedTodos), seenChoices: strings(o.seenChoices), seenFacilities: strings(o.seenFacilities), ...(todoSeen.length ? { todoSeen } : {}) };
}

/** 파일에서 읽은 표시로 **바꾼다**(합치지 않는다 — 파일을 내보낸 때의 화면으로 돌아간다). 옛 파일(`ui` 없음)은 부르지 않는다 — 이 기기의 표시가 그대로 남는다 */
export function restoreUiMarks(m: UiMarks): void {
  for (const k of KINDS) writeMark(k, m.seed, m[k] ?? []); // `todoSeen`이 없는 파일 → 본 줄 기록을 비운다(줄이 모두 「새 줄」로 돌아갈 뿐 — 접힌 줄은 「외 n줄」로 그대로 보인다)
  try { window.dispatchEvent(new CustomEvent(UI_MARKS_EVENT)); } catch { /* 창이 없는 환경(시험 · 스크립트) */ }
}
