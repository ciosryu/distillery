import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { migrateSave } from './index';
import { lpaToCasks, maltCaskOutlook } from './economics';

// [결정 #537] 원액 수지 — 몰트 통 전망 (오너 최종 시험 1판 85개월 세이브)
describe('lpaToCasks · maltCaskOutlook', () => {
  it('LPA → 200L 63.5% 통 몫', () => {
    expect(lpaToCasks(127)).toBeCloseTo(1, 6);
    expect(lpaToCasks(0)).toBe(0);
    expect(lpaToCasks(-5)).toBe(0);
    expect(lpaToCasks(250, 500, 0.5)).toBeCloseTo(1, 6);
  });
  it('오너 1판: 12개월 넘은 몰트 통은 예비 셋뿐 · 생산은 월 1통 남짓', () => {
    const j = JSON.parse(readFileSync('docs/playtest/final/owner-1/distillery-mvp-standard-y8m2-202612140225.json', 'utf8'));
    const s = migrateSave(j.save ?? j)!;
    const o = maltCaskOutlook(s);
    expect(o.over12).toBe(5); // K18 · K59 · K222(예비) + K153 · K224(13개월)
    expect(o.reserved).toBe(4);
    expect(o.prodCasksPerMonth).toBeGreaterThan(0.5);
    expect(o.prodCasksPerMonth).toBeLessThan(3);
  });
});
