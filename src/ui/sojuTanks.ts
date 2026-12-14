// [결정 #536] 통입 카드의 소주 탱크 — 레시피마다 「전체 nL」 한 줄 (오너 시험 판 2026-12-14: 「탱크 3개 중 1개 이딴 식으로 하지 말고 전체 xxxL에서」)
// 소주는 달마다 탱크가 따로 쌓인다(#161 — `TANK_MERGE_KINDS`는 몰트·그레인만 합친다). 화면은 같은 레시피 탱크를 한 줄로 묶고,
// 통입하면 sim(`fillCasks`의 `lotIds`)이 오래된 탱크부터 이어 써서 통을 꽉 채운다 — 끝자리는 가장 새 탱크에 남는다
import { TANK_MERGE_KINDS, type GameState, type SpiritLot } from '../sim';

export interface SojuTankGroup {
  /** 화면 선택 키 — 자사 레시피 묶음은 `tanks:<레시피>`(탱크 수와 상관없이), 매입 · 레시피 없는 원액은 그 원액 id */
  id: string;
  /** 오래된 순 */
  lots: SpiritLot[];
  /** 통입 카드가 미리 보기에 쓰는 묶음 원액 — 액량은 합계, 도수는 가장 낮은 탱크(이어 통입의 통입 도수 상한과 같다) */
  lot: SpiritLot;
  /** 쉰 개월(가장 짧은 · 가장 긴) */
  restRange: [number, number];
}

/** 합치지 않는 주종(소주 등)의 자사 탱크를 레시피마다 묶는다 — 매입 원액 · 레시피 없는 원액은 따로 한 줄씩 */
export function sojuTankGroups(s: GameState): SojuTankGroup[] {
  const groups = new Map<string, SpiritLot[]>();
  for (const l of s.inventory.lots) {
    if (l.kind !== 'soju') continue;
    const k = !l.sourced && l.recipeId ? `r:${l.recipeId}` : `x:${l.id}`;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  return [...groups.entries()].map(([k, g]) => {
    const lots = [...g].sort((a, b) => a.createdMonth - b.createdMonth || a.id.localeCompare(b.id));
    const ages = lots.map((l) => s.month - l.createdMonth);
    const restRange: [number, number] = [Math.min(...ages), Math.max(...ages)];
    // 레시피 묶음은 탱크가 하나로 줄어도 같은 키 — 이어 쓰기로 줄어든 뒤에도 선택이 같은 레시피 줄에 머문다(ARCH 대조 nit: 원액 id로 바뀌면 B1 대체로 다른 레시피 줄로 갈 수 있었다)
    const id = k.startsWith('r:') ? `tanks:${k.slice(2)}` : lots[0]!.id;
    if (lots.length === 1) return { id, lots, lot: { ...lots[0]!, id }, restRange };
    const volumeL = lots.reduce((t, l) => t + l.volumeL, 0);
    const abv = Math.min(...lots.map((l) => l.abv));
    const newest = lots[lots.length - 1]!;
    return { id, lots, lot: { ...newest, id, name: newest.name.split(' · ')[0]!, volumeL, abv }, restRange };
  });
}

/** 통입 행동 — 탱크가 둘 이상이면 오래된 순 `lotIds`로 이어 쓴다 */
export function sojuFillAction(g: SojuTankGroup, caskIds: string[], entryAbv: number) {
  return g.lots.length > 1
    ? { type: 'fillCasks' as const, lotId: g.lots[0]!.id, lotIds: g.lots.map((l) => l.id), caskIds, entryAbv }
    : { type: 'fillCasks' as const, lotId: g.lots[0]!.id, caskIds, entryAbv };
}

/** 끝자리 안내 꼬리 — 탱크에 남은 몫이 다음 통입 때 어떻게 쓰이나(몰트·그레인은 합친다 · 소주는 이어 쓴다) */
export const leftoverTail = (kind: SpiritLot['kind']): string =>
  TANK_MERGE_KINDS.includes(kind) ? '다음 통입 때 합칠 수 있다' : '다음 통입 때 함께 쓴다(소주 탱크는 합치지 않지만, 통입 칸의 「전체」 한 줄이 오래된 탱크부터 이어 쓴다)';
