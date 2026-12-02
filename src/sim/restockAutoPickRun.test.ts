// [P1 점검 · PM 2026-12-02] 「자동으로 골라 담기」가 병입 행동이 거절할 조합을 내놓지 않는다 — 10차 70개월 세이브 · 30개월 · 위스키 제품 전부
// 재현: 93개월부터 「김포 블렌디드」에 그레인 통만 담겨 「싱글 그레인이라 보충할 수 없다」로 거절됐다(몰트 통이 띠 정책 · 예비로 모두 걸러짐)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { applyAction } from './actions';
import { advanceMonth } from './step';
import { previewBlend } from './blending';
import { restockAutoPick, restockAutoPickSupported, restockBottleOptions, restockLabelMonths, restockPickDefaultBottles } from './restockAutoPick';
import type { GameState } from './types';

describe('[P1 점검] 자동으로 골라 담기 — 담은 조합은 늘 병입된다', () => {
  it('10차 70개월부터 30개월: 재고 150병 아래 위스키 제품마다 골라 담아 병입 — 거절 0', () => {
    let s: GameState = migrateSave(JSON.parse(readFileSync('docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json', 'utf8')).save)!;
    const rejected: string[] = [];
    let picked = 0;
    let blendedMiss = 0;
    for (let m = 0; m < 30; m++) {
      for (const p of s.commerce.products.filter((x) => restockAutoPickSupported(s, x) && x.stockBottles < 150)) {
        const r = restockAutoPick(s, p, { minMonths: restockLabelMonths(s, p), flavor: { kind: 'keep' }, bottles: restockPickDefaultBottles(s, p) });
        if (!r.components.length) { if (p.category === 'blended_whisky' && r.error) blendedMiss++; continue; }
        picked++;
        const comps = r.components.map((x) => ({ source: 'cask' as const, id: x.caskId, liters: x.liters }));
        const pv = previewBlend(s, comps, restockBottleOptions(p));
        if (!pv.ok) rejected.push(`${s.month} ${p.name}: ${pv.errors[0]}`);
        const res = applyAction(s, { type: 'bottle', components: comps, options: restockBottleOptions(p) });
        if (res.error) rejected.push(`${s.month} ${p.name}: ${res.error}`);
        else s = res.state;
      }
      s = advanceMonth(s);
    }
    expect(rejected).toEqual([]);
    expect(picked).toBeGreaterThan(10);
    expect(blendedMiss).toBeGreaterThan(0); // 블렌디드가 몰트를 못 대는 달은 담지 않고 까닭을 말한다
  });
});
