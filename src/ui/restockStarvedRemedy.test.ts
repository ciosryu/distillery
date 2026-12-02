// [P1 점검 · PM 2026-12-02] 자동 납품 연달아 못 채움(restock-starved) — 처방이 제품 범주 · 채울 원액에 맞는다 (10차 153개월 세이브)
// 예전: 소주 「김포 오크소주」에도 「띠 정책 · 통 범위를 바꾸거나 몰트 생산을 늘리세요」
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from '../sim/migrate';
import { autoRestockRemedy } from '../sim/economics';
import type { GameState, Product } from '../sim';
import { monthTodos } from './alerts';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json', 'utf8')).save)!;
const prod = (s: GameState, name: string): Product => s.commerce.products.find((p) => p.name === name)!;

describe('[P1 점검] 자동 납품 처방 — 범주에 맞게', () => {
  it('위스키 · 그레인 · 블렌디드는 띠 정책 · 통 범위와 그 원액 생산, 소주는 용기 · 생산 지시', () => {
    const s = load();
    expect(autoRestockRemedy(s, prod(s, '김포 더 퍼스트'))).toBe('띠 정책 · 통 범위를 바꾸거나 몰트 생산을 늘리세요');
    expect(autoRestockRemedy(s, prod(s, '김포 싱글그레인 12년'))).toMatch(/그레인 생산을 늘리세요$/);
    expect(autoRestockRemedy(s, prod(s, '김포 블렌디드'))).toMatch(/몰트 · 그레인 생산을 늘리세요/);
    const oak = autoRestockRemedy(s, prod(s, '김포 오크소주'));
    expect(oak).toMatch(/^탱크 소주를 오크 통에 넣으세요 — 오크에서 \d+개월 이상 쉰 통이라야 쓴다$/);
    expect(oak).not.toMatch(/몰트|띠 정책/);
    expect(autoRestockRemedy(s, prod(s, '김포 옹기소주'))).toMatch(/옹기에 넣으세요/);
    expect(autoRestockRemedy(s, prod(s, '김포 소주'))).toBe('소주 생산 지시를 늘리세요');
  });
  it('할 일: 「김포 오크소주」가 3달 연달아 못 채우면 오크 통 처방 — 「몰트 생산」은 없다', () => {
    const s = load();
    for (const p of s.commerce.products) if (p.name !== '김포 오크소주') delete p.autoRestock;
    const oak = prod(s, '김포 오크소주');
    for (const r of s.history.reports.slice(-3)) r.notes.push(`자동 납품 「${oak.name}」 — 쓸 원액이 없어 못 채웠다`);
    const t = monthTodos(s).find((x) => x.id === 'restock-starved')!;
    expect(t.text).toMatch(/「김포 오크소주」 자동 납품이 \d+달째 못 채웠다/);
    expect(t.text).toMatch(/탱크 소주를 오크 통에 넣으세요/);
    expect(t.text).not.toMatch(/몰트 생산|띠 정책/);
    expect(t.target).toEqual({ anchor: 'mvp-fill' }); // 처방(통입)과 같은 곳 — ARCH
    expect(t.action).toBe('통입');
  });
});
