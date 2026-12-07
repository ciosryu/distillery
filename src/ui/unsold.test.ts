import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../store/playlog';
import type { GameState, MonthReport } from '../sim';
import { monthTodos, TODO_ORDER, UNSOLD_TODO_MONTHS, unsoldMonths, unsoldStock } from './alerts';

// [결정 #455] ① 안 팔리는 재고 할 일(ARCH). 11차 163개월 세이브: 네 제품 1,885병이 6 ~ 11달 0병인데 할 일이 없었다
const load = (): GameState => {
  const r = parsePlayFile(readFileSync('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json', 'utf8')); if ('error' in r) throw new Error(r.error);
  return r.save;
};
const byName = (s: GameState, name: string) => s.commerce.products.find((p) => p.name === name)!;

describe('[결정 #455] unsold 할 일', () => {
  it('11차 163개월 — 네 제품 · 가장 큰 재고 금액이 줄에 · 값 까닭(기준가 배수) · 같은 종류 쏠림 · 닫기 · 판매 탭', () => {
    const s = load();
    expect(unsoldMonths(s, byName(s, '김포 포트캐스크'))).toBe(11);
    expect(unsoldMonths(s, byName(s, '김포 마스터스초이스'))).toBe(6);
    const list = unsoldStock(s);
    expect(list.map((x) => x.p.name).sort()).toEqual(['김포 마스터스초이스', '김포 스위트', '김포 싱글그레인 셰리캐스크', '김포 포트캐스크']);
    const t = monthTodos(s).find((x) => x.id.startsWith('unsold:'))!;
    expect(t.level).toBe('warn');
    expect(t.closable).toBe(true);
    expect(t.target).toEqual({ tab: 'sales' });
    expect(t.id).toBe(`unsold:${list[0]!.p.id}`);
    expect(t.text).toContain('11달째 한 병도 안 팔렸다');
    expect(t.text).toContain('기준가의 6.6배');
    expect(t.text).toContain('「김포 더 퍼스트」'); // ③ 같은 범주 몫(MKT `siblingCrowding` · #1449) — 옛 문구 「더 싼 …이 팔린다」에서 바뀜
    expect(t.text).toContain('쏠려');
    expect(t.text.length).toBeLessThan(220); // 할 일 줄 길이 — MKT 긴 문구(판매 화면용)를 그대로 쓰면 276자
    expect(t.text).toContain('외 3개 제품');
    // 같은 제품은 재고 과잉 줄에서 뺀다
    expect(monthTodos(s).filter((x) => x.id === 'overhang').every((x) => !list.some((u) => x.text.includes(`「${u.p.name}」`)))).toBe(true);
    expect(TODO_ORDER.indexOf('unsold')).toBe(TODO_ORDER.indexOf('overhang') + 1);
  });
  it('판매 카드가 「내릴 값」을 보이는 제품(자동 납품)은 까닭 ②가 그 숫자로 말한다 — 기준가 수요 어림 대신(MKT #441 같은 숫자)', () => {
    const s = load();
    const u = unsoldStock(s).find((x) => x.p.name === '김포 마스터스초이스')!;
    expect(u.reasons[0]).toMatch(/^값이 기준가의 6\.9배 — 판매 카드 「내릴 값」 ≈ [\d,]+원\(공급 1,021병을 12개월에 다 팔 값\)$/); // [결정 #464] 병 579 + 12개월 안에 범위에 들어올 통 442병분(MKT R7)
  });
  it('표기가 내려간 자동 납품 메모가 0병 구간에 있으면 까닭 ①이 맨 앞', () => {
    const s = load();
    const p = byName(s, '김포 스위트');
    const r = s.history.reports.at(-3)! as MonthReport;
    r.notes.push(`자동 납품 「${p.name}」 +372병 (목표 400병 = 2개월분, 원액 K617) — ⚠ 「5년」 → 「1년」 표기 · 국내 수요 약 −90%(어림) · 지금 값은 새 기준가 × 5.9`);
    const u = unsoldStock(s).find((x) => x.p.id === p.id)!;
    expect(u.reasons[0]).toBe('보충으로 숙성 표기가 내려갔다(「5년」 → 「1년」)');
    expect(u.reasons[1]).toContain('값이 기준가의');
  });
  it(`${UNSOLD_TODO_MONTHS - 1}달이면 없다 · 재고가 없으면 없다`, () => {
    const s = load();
    const keep = new Set(['김포 포트캐스크']);
    for (const p of s.commerce.products) if (!keep.has(p.name)) p.stockBottles = 0;
    const p = byName(s, '김포 포트캐스크');
    const reps = s.history.reports;
    // 앞쪽 0병 달을 팔린 달로 바꿔 연속을 2달로 줄인다
    const r = reps[reps.length - 1 - (UNSOLD_TODO_MONTHS - 1)]!;
    r.saleEvents = [...(r.saleEvents ?? []), { month: r.month, productId: p.id, lotId: `${p.id}:0:0`, bottles: 1, unitPrice: p.price, settlement: 'cash', kind: 'domestic', eligibleAtSale: false }];
    expect(unsoldMonths(s, p)).toBe(UNSOLD_TODO_MONTHS - 1);
    expect(monthTodos(s).some((x) => x.id.startsWith('unsold:'))).toBe(false);
    const s2 = load();
    for (const q of s2.commerce.products) q.stockBottles = 0;
    expect(unsoldStock(s2)).toEqual([]);
  });
});
