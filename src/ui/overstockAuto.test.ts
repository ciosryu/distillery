import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import type { GameState } from '../sim';
import { autoRestockTarget } from '../sim/economics';
import { overstock } from './MvpHome';

// [결정 #525] 대리 판 표 #6(MKT 안 ②) — 자동 납품이 스스로 채운 양(목표 안)은 「재고 과잉」으로 세지 않는다. 손 병입으로 쌓인 재고는 그대로 센다
const load = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/stage3/proxy/proxy-standard-m024.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };

describe('overstock — 자동 납품 목표 안의 재고', () => {
  it('같은 재고라도 자동 납품 목표 안이면 과잉이 아니고, 자동 납품을 끄면 과잉으로 센다', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.category === 'soju_distilled')!; // 대리 판 24개월 — 「한빛소주」 자동 납품 3개월분
    expect(p.autoRestock).toBe(3);
    p.autoRestock = 12; // 목표 = 수요 × 12개월 — 최근 판매로 나누면 6개월치를 넘는 양을 목표 안에 둔다
    // 목표는 재고에 따라 조금 움직인다(수요 어림이 재고를 본다) — 목표 안에 머무는 재고로 맞춘다
    p.stockBottles = autoRestockTarget(s, p);
    for (let i = 0; i < 8 && p.stockBottles > autoRestockTarget(s, p); i++) p.stockBottles = Math.floor(Math.min(p.stockBottles, autoRestockTarget(s, p)) * 0.95);
    expect(p.stockBottles).toBeLessThanOrEqual(autoRestockTarget(s, p));
    const sold = s.history.reports.slice(-3).reduce((t, r) => t + r.sales.filter((x) => x.productId === p.id).reduce((a, x) => a + x.bottles, 0), 0);
    expect(p.stockBottles / (sold / 3)).toBeGreaterThan(6);
    expect(overstock(s).some((x) => x.category === 'soju_distilled')).toBe(false);
    p.autoRestock = undefined;
    expect(overstock(s).some((x) => x.category === 'soju_distilled')).toBe(true);
  });
});
