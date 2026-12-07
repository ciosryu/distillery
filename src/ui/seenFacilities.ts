import { useEffect, useMemo, useState } from 'react';
import type { GameState } from '../sim';
import { readMark, UI_MARKS_EVENT, writeMark } from '../store/uiMarks';
import { newFacilities } from './alerts';

// [#388 ① A3] 새로 열린 시설 — 「본 적 있음」은 판(시드)별로 localStorage에 둔다(#373 briefTodos와 같은 틀 · sim 상태 밖 · 내보내는 파일에는 같이 실린다 — [결정 #462 R6] `store/uiMarks.ts`).
// 설비 목록(홈 접힘 묶음 안 `#mvp-equipment`)이 화면에 보이면 본 것으로 친다. 사면 `newFacilities`에서 저절로 빠진다
const EVENT = 'distillery-tycoon:seen-facilities';

const read = (seed: number): string[] => readMark('seenFacilities', seed);

/** 이 시설들을 본 것으로 적는다 — 다른 화면(상단 메뉴 점)도 같은 신호로 다시 읽는다 */
export function markFacilitiesSeen(seed: number, ids: readonly string[]): void {
  const have = read(seed);
  const next = [...new Set([...have, ...ids])];
  if (next.length === have.length) return;
  writeMark('seenFacilities', seed, next);
  window.dispatchEvent(new CustomEvent(EVENT));
}

/** 아직 사지도 보지도 않은 새 시설 */
export function useUnseenFacilities(s: GameState): ReturnType<typeof newFacilities> {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const on = () => setTick((n) => n + 1);
    window.addEventListener(EVENT, on);
    window.addEventListener(UI_MARKS_EVENT, on); // 파일을 불러오면 그 파일의 표시로 바뀐다([결정 #462 R6])
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener(UI_MARKS_EVENT, on); };
  }, []);
  return useMemo(() => {
    const seen = new Set(read(s.seed));
    return newFacilities(s).filter((f) => !seen.has(f.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, tick]);
}
