import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../store/playlog';
import { AGED3_TODO_MONTHS, aged3Todo, monthTodos, TODO_ORDER } from './alerts';
import type { GameState } from '../sim';

// [제안 P-ARCH-99 · 결정 #444 ②] 11차 판: 3년 통이 38개월부터 있었는데 3년 제품은 71개월(마감 한 달 전) — 오너 「까먹었다」(docs/playtest/11/arch.md ③)
const p11 = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
/** 11차 세이브를 「3년 제품을 아직 안 낸 60개월」로 되돌린다 — 목표 결과 · 3년 제품만 지운다 */
const before = (month = 60): GameState => {
  const s = p11();
  s.progress.midGoals = (s.progress.midGoals ?? []).filter((g) => g.id !== 'aged3_sold');
  s.commerce.products = s.commerce.products.filter((p) => (p.ageYears ?? 0) < 3);
  s.month = month;
  return s;
};

describe('할 일 「3년 숙성 위스키를 낼 수 있다」 (aged3 · P-ARCH-99)', () => {
  it('목표 전 · 마감 24개월 안 · 3년 넘은 통이 있고 3년 제품이 없으면 info 한 줄 — 통 수 · 남은 달 · 병입 탭으로', () => {
    const s = before(60);
    const a = aged3Todo(s);
    expect(a).not.toBeNull();
    expect(a!.left).toBe(12);
    expect(a!.casks).toBeGreaterThan(0);
    const t = monthTodos(s).filter((x) => x.id === 'aged3');
    expect(t).toHaveLength(1);
    expect(t[0]!.level).toBe('info');
    expect(t[0]!.target).toEqual({ tab: 'bottling' });
    expect(t[0]!.text).toContain(`통 ${a!.casks}개`);
    expect(t[0]!.text).toContain('12개월 남음');
  });
  it('뜨지 않는 때 — 목표를 이뤘다 · 마감 24개월 밖 · 마감 지남 · 3년 제품이 이미 있다 · 3년 넘은 통이 없다', () => {
    expect(aged3Todo(p11())).toBeNull(); // 72개월 세이브 그대로 — 71개월 달성
    expect(aged3Todo(before(72 - AGED3_TODO_MONTHS - 1))).toBeNull();
    expect(aged3Todo(before(72 - AGED3_TODO_MONTHS))).not.toBeNull();
    expect(aged3Todo(before(72))).toBeNull();
    const withProduct = before(60);
    withProduct.commerce.products = p11().commerce.products; // 「마스터스초이스」(3년 블렌디드)가 목록에 있다
    expect(aged3Todo(withProduct)).toBeNull();
    const young = before(60);
    for (const c of young.inventory.casks) if (c.contents) c.contents.oakMonths = Math.min(c.contents.oakMonths, 35);
    expect(aged3Todo(young)).toBeNull();
  });
  it('info 꼬리 — 「위스키 재고」 바로 뒤', () => {
    expect(TODO_ORDER.indexOf('aged3')).toBe(TODO_ORDER.indexOf('whisky') + 1);
  });
});
