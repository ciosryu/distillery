// [P-PROD-87 · 결정 #444 ②] 제품 사다리 — 표기는 보충으로 오르지 않는다 · 한 해 높은 표기를 낼 통이 있나 (11차 72개월 세이브)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { labelLadder } from './restockAutoPick';
import { reserveCaskIds } from './tags';
import type { GameState } from './types';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')).save)!;

describe('[P-PROD-87] 제품 사다리', () => {
  it('「김포 더 퍼스트」(1년 표기): 2년 이상 몰트 통이 있으면 다음 표기 2년 · 통 수 · 병 수를 보인다 — 플래그십 예비는 세지 않는다', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.name === '김포 더 퍼스트')!;
    expect(p.ageYears).toBe(1);
    const up = labelLadder(s, p)!;
    expect(up).toMatchObject({ label: 1, next: 2 });
    expect(up.casks).toBeGreaterThan(0);
    expect(up.bottles).toBeGreaterThan(0);
    const reserve = reserveCaskIds(s);
    const n = s.inventory.casks.filter((c) => c.contents?.kind === 'malt' && c.contents.oakMonths >= 24 && !c.contaminationKnown && !c.handfill && !c.owner && !reserve.has(c.id)).length;
    expect(up.casks).toBeLessThanOrEqual(n);
  });
  it('한 해 높은 통이 없으면 null · 소주 · 뉴본은 대상 아님', () => {
    const s = load();
    const p = s.commerce.products.find((x) => x.name === '김포 더 퍼스트')!;
    expect(labelLadder(s, { ...p, ageYears: 30 })).toBeNull();
    expect(labelLadder(s, s.commerce.products.find((x) => x.name === '김포 소주')!)).toBeNull();
  });
});
