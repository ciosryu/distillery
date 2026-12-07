// [결정 #469] 자동 납품이 지금 병보다 1년 넘게 어린 원액으로 채운 달 — 그 달 보충 메모 꼬리에 S2와 같은 말(새 결산 메모 줄 없음)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { advanceMonth } from './step';
import { autoRestockFillNote, RESTOCK_YOUNGER_MARK, restockYoungerTail } from './economics';
import type { GameState } from './types';

/** 11차 72개월 세이브 — 「김포 마스터스초이스」(블렌디드 · 표기 3년 · 목재 39개월 · 자동 납품 하한 36개월) */
const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')).save)!;
const NAME = '김포 마스터스초이스';
const prod = (s: GameState) => s.commerce.products.find((p) => p.name === NAME)!;
const fillNotes = (s: GameState) => s.history.reports.at(-1)!.notes.filter((n) => n.startsWith(`자동 납품 「${NAME}」 +`));

describe('[결정 #469] 자동 납품 어린 원액 — 보충 메모 꼬리', () => {
  it('꼬리 글 — 12개월 이상 어릴 때만 · 「→」 · 「표기」 · 통 번호를 쓰지 않는다(표기 메모 · 후보 통 메모를 찾는 쪽과 섞이지 않게)', () => {
    expect(restockYoungerTail({ oakMonths: 47 }, 36)).toBe('');
    expect(restockYoungerTail({ oakMonths: undefined }, 36)).toBe('');
    expect(restockYoungerTail({ oakMonths: 60 }, undefined)).toBe('');
    const t = restockYoungerTail({ oakMonths: 60 }, 36);
    expect(t).toBe(` · 지금 병보다 2년 ${RESTOCK_YOUNGER_MARK}(목재 60개월 병에 36개월 원액) — 품질 숫자는 이전 병 기준이라 실제는 낮을 수 있다`);
    expect(t).not.toMatch(/→|표기|K\d|⚠/); // ⚠는 [결정 #451] 「표기가 내려갔는데 값이 그대로」의 표지다
  });

  it('접힌 꼴(최근 12달 n번째)에도 꼬리가 남는다 · 꼬리가 없으면 메모는 그대로', () => {
    const s = load();
    const p = { name: NAME };
    const a = { added: 10, target: 100, months: 3, used: 'K1', pct: 10, relabel: '' };
    for (let i = 0; i < 4; i++) s.history.reports.at(-1 - i)!.notes.push(`자동 납품 「${NAME}」 +1병 (원액 K1) — 원액이 모자라 목표의 1%까지만`);
    const folded = autoRestockFillNote(s, p, a);
    expect(folded).toMatch(/\(최근 12달 \d+번째\)$/);
    const tail = restockYoungerTail({ oakMonths: 60 }, 36);
    expect(autoRestockFillNote(s, p, { ...a, younger: tail })).toBe(folded + tail);
    expect(autoRestockFillNote(s, p, { ...a, younger: '' })).toBe(folded);
  });

  it('진행 — 지금 병(목재 60개월)보다 2년 어린 통으로 채운 달: 보충 메모 한 줄에 꼬리 · 다음 보충에는 없다(제품 목재 개월이 내려갔다)', () => {
    let s = load();
    prod(s).oakMonths = 60; // 오래된 통으로 처음 병입한 제품 꼴 — 자동 납품 하한은 36개월 그대로
    prod(s).stockBottles = 0;
    s = advanceMonth(s);
    const first = fillNotes(s);
    expect(first).toHaveLength(1);
    expect(first[0]).toContain(`지금 병보다 2년 ${RESTOCK_YOUNGER_MARK}(목재 60개월 병에 3`);
    expect(prod(s).oakMonths!).toBeLessThan(48);
    prod(s).stockBottles = 0;
    s = advanceMonth(s);
    const second = fillNotes(s);
    expect(second.length).toBeLessThanOrEqual(1);
    expect(second.some((n) => n.includes(RESTOCK_YOUNGER_MARK))).toBe(false);
  });

  it('어리지 않은 보충에는 꼬리가 없다 — 세이브 그대로 12달', () => {
    let s = load();
    let fills = 0;
    for (let i = 0; i < 12; i++) {
      s = advanceMonth(s);
      const notes = s.history.reports.at(-1)!.notes.filter((n) => /^자동 납품 「.*」 \+/.test(n));
      fills += notes.length;
      expect(notes.some((n) => n.includes(RESTOCK_YOUNGER_MARK))).toBe(false);
    }
    expect(fills).toBeGreaterThan(0);
  });
});
