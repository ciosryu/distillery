// [마 ③] 화면 숫자 맞추기 — 할 일 줄의 「남은 자리」가 숙성고 공간 카드처럼 도착 예정 통의 자리를 뺀다(10차 70개월: 12칸 대 8칸 · 도착 예정 4칸)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pendingOrderSlots, slotsUsed, warehouseCapacity, type GameState } from '../sim';
import { parsePlayFile } from '../store/playlog';
import { monthTodos } from './alerts';

const load = (p: string): GameState => {
  const r = parsePlayFile(readFileSync(p, 'utf8'));
  if ('error' in r) throw new Error(r.error);
  return r.save;
};
const freeIn = (text: string) => Number(/남은 자리 (\d+)/.exec(text)?.[1]);

describe('[마 ③] 「남은 자리」 = 숙성고 칸 − 쓰는 칸 − 도착 예정 칸', () => {
  it('통을 주문해 두면 fill 줄의 남은 자리가 그만큼 준다', () => {
    const s = load('docs/playtest/7/distillery-mvp-standard-y6m3-202611200601.json');
    const before = monthTodos(s).find((t) => t.id === 'fill')!;
    expect(freeIn(before.text)).toBe(Math.max(0, warehouseCapacity(s) - slotsUsed(s) - pendingOrderSlots(s)));
    const typeId = s.inventory.casks.find((c) => c.typeId)?.typeId ?? 'bourbon_barrel';
    const ordered = { ...s, inventory: { ...s.inventory, caskOrders: [...s.inventory.caskOrders, { id: 'O-test', typeId, qty: 2, arriveMonth: s.month + 2, source: 'cooperage' }] } } as GameState;
    const after = monthTodos(ordered).find((t) => t.id === 'fill')!;
    expect(freeIn(after.text)).toBe(Math.max(0, freeIn(before.text) - (pendingOrderSlots(ordered) - pendingOrderSlots(s))));
    expect(pendingOrderSlots(ordered)).toBeGreaterThan(pendingOrderSlots(s));
  });
  it('생산 감축 줄의 품절 수는 「위스키 품절」로 적는다(품절 줄의 전체 품절 수와 다른 셈이라 같은 화면에서 어긋나 보였다)', () => {
    const src = readFileSync('src/ui/alerts.ts', 'utf8');
    expect(src).toContain('· 위스키 품절 ${c.soldOut}종');
    expect(src).not.toContain('· 품절 ${c.soldOut}종');
  });
});
