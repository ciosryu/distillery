// [결정 #456] 되풀이 자동 납품 메모 접기 — 「쓸 원액이 없어 못 채웠다」 · 「원액이 모자라 목표의 n%까지만」(#452 통 다툼 메모와 같은 방식)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import {
  applyAutoRestock, AUTO_RESTOCK_NOTE_FOLD, autoRestockFillNote, autoRestockShortRecent, AUTO_RESTOCK_SHORT_WINDOW, autoRestockStarvedMonths, autoRestockStarvedNote, autoRestockStarvedRun, handRestockCount,
} from './economics';
import type { GameState, MonthReport } from './types';

const SAVE = 'docs/playtest/9/distillery-mvp-standard-y6m5-202611240759.json';
const report = (s: GameState): MonthReport => ({ month: s.month, notes: [], expenses: {} }) as unknown as MonthReport;

function soju() {
  const s = migrateSave(JSON.parse(readFileSync(SAVE, 'utf8')).save)!;
  const p = s.commerce.products.find((x) => x.name === '김포 소주')!;
  p.autoRestock = 1;
  return { s, p };
}
/** 지난 결산을 하나 더 붙인다(마지막 결산을 본뜬 꼴 — 판매 셈이 읽는 칸을 그대로 둔다) */
function pushReport(s: GameState, notes: string[]) {
  const last = s.history.reports.at(-1)!;
  s.history.reports.push({ ...structuredClone(last), month: last.month + 1, notes });
}

describe('[결정 #456] 「못 채웠다」 접기', () => {
  it('같은 까닭이 3달 이어진 뒤 넷째 달부터 짧은 한 줄 · 머리말이 같아 연달아 센 달 수는 그대로 늘어난다', () => {
    const { s, p } = soju();
    p.stockBottles = 0;
    s.inventory.lots = s.inventory.lots.filter((l) => l.kind !== 'soju');
    p.autoRestockSource = { vessel: 'onggi', months: 120 }; // 까닭이 긴 메모(옹기에서 쉰 통이 필요) — 11차 「김포 옹기소주」
    const notes: string[] = [];
    for (let m = 0; m < AUTO_RESTOCK_NOTE_FOLD + 2; m++) {
      const r = report(s);
      applyAutoRestock(s, r);
      const n = r.notes.find((x) => x.includes('쓸 원액이 없어 못 채웠다'))!;
      notes.push(n);
      pushReport(s, r.notes);
    }
    expect(notes.slice(0, AUTO_RESTOCK_NOTE_FOLD).every((n) => n === notes[0])).toBe(true);
    expect(notes[0]).toContain('(');
    expect(notes[AUTO_RESTOCK_NOTE_FOLD]).toBe(`자동 납품 「${p.name}」 — 쓸 원액이 없어 못 채웠다 (${AUTO_RESTOCK_NOTE_FOLD + 1}달째 · 같은 까닭 — 할 일 참고)`);
    expect(notes[AUTO_RESTOCK_NOTE_FOLD + 1]).toContain(`(${AUTO_RESTOCK_NOTE_FOLD + 2}달째 · `);
    expect(notes.at(-1)!.length).toBeLessThan(notes[0]!.length);
    expect(autoRestockStarvedMonths(s, p)).toBe(AUTO_RESTOCK_NOTE_FOLD + 2);
  });
  it('까닭이 바뀌면 다시 편다 — 접힌 달은 그 앞 전문의 까닭으로 센다', () => {
    const { s, p } = soju();
    const head = `자동 납품 「${p.name}」 — 쓸 원액이 없어 못 채웠다`;
    const a = `${head} (상한 36개월(3년) 안에 쓸 통이 없다 — 띠 정책 · 통 범위를 바꾸거나 손으로 병입하세요)`;
    const b = `${head} (섞는 비율대로 채울 「그레인 — 옥수수」 통이 없다 — 띠 정책 · 통 범위를 바꾸거나 손으로 병입하세요)`;
    for (const n of [a, a, a]) pushReport(s, [n]);
    pushReport(s, [autoRestockStarvedNote(s, p, a)]);
    expect(s.history.reports.at(-1)!.notes[0]).toContain('4달째');
    expect(autoRestockStarvedRun(s, p, a)).toBe(4);
    expect(autoRestockStarvedRun(s, p, b)).toBe(0);
    expect(autoRestockStarvedNote(s, p, b)).toBe(b);
    pushReport(s, [b]);
    expect(autoRestockStarvedRun(s, p, b)).toBe(1);
    expect(autoRestockStarvedMonths(s, p)).toBe(5);
  });
  it('한 달 끊기면 처음부터 센다', () => {
    const { s, p } = soju();
    const a = `자동 납품 「${p.name}」 — 쓸 원액이 없어 못 채웠다 (까닭 A)`;
    for (const n of [[a], [a], [a], [], [a]]) pushReport(s, n);
    expect(autoRestockStarvedRun(s, p, a)).toBe(1);
    expect(autoRestockStarvedNote(s, p, a)).toBe(a);
  });
  it('까닭이 짧아 접은 줄이 더 길면 전문 그대로(탱크 원액 필요)', () => {
    const { s, p } = soju();
    const a = `자동 납품 「${p.name}」 — 쓸 원액이 없어 못 채웠다 (탱크 원액 필요)`;
    for (let m = 0; m < 5; m++) pushReport(s, [autoRestockStarvedNote(s, p, a)]);
    expect(s.history.reports.slice(-5).every((r) => r.notes[0] === a)).toBe(true);
    expect(autoRestockStarvedRun(s, p, a)).toBe(5);
  });
});

describe('[결정 #456 · P-PROD-94] 「목표의 n%까지만」 접기 — 최근 12달에 3번', () => {
  const arg = { added: 120, target: 400, months: 2, used: 'K12, 탱크', pct: 30, relabel: '' };
  const fullOf = (p: { name: string }) => `자동 납품 「${p.name}」 +120병 (목표 400병 = 2개월분, 원액 K12, 탱크) — 원액이 모자라 목표의 30%까지만`;
  it('모자란 달이 3달 이어진 뒤 「목표 …병 = n개월분」 풀이를 빼고 n번째 — 통 번호(원액)와 보충 머리말은 남는다', () => {
    const { s, p } = soju();
    expect(autoRestockFillNote(s, p, arg)).toBe(fullOf(p));
    for (let m = 0; m < AUTO_RESTOCK_NOTE_FOLD; m++) pushReport(s, [autoRestockFillNote(s, p, arg)]);
    expect(s.history.reports.slice(-AUTO_RESTOCK_NOTE_FOLD).every((r) => r.notes[0] === fullOf(p))).toBe(true);
    const folded = autoRestockFillNote(s, p, { ...arg, pct: 45 });
    expect(folded).toBe(`자동 납품 「${p.name}」 +120병 (원액 K12, 탱크) — 원액이 모자라 목표의 45%까지만 (최근 ${AUTO_RESTOCK_SHORT_WINDOW}달 ${AUTO_RESTOCK_NOTE_FOLD + 1}번째)`);
    pushReport(s, [folded]);
    expect(autoRestockShortRecent(s, p)).toBe(AUTO_RESTOCK_NOTE_FOLD + 1);
    expect(handRestockCount(s, p)).toBeGreaterThanOrEqual(0); // 머리말 「자동 납품 「제품」 +」 그대로 — 자동 보충으로 센다
    expect(s.history.reports.at(-1)!.notes[0]!.startsWith(`자동 납품 「${p.name}」 +`)).toBe(true);
  });
  it('띄엄띄엄 와도 접힌다(11차 옹기소주 116 · 119 · 122 · 123개월 꼴) — 창을 벗어나면 다시 편다', () => {
    const { s, p } = soju();
    const ok = autoRestockFillNote(s, p, { ...arg, pct: null });
    // 모자람 · 다 채움 · 다 채움 · 모자람 · 다 채움 · 모자람 → 이번 달이 최근 12달의 4번째
    for (const short of [true, false, false, true, false, true]) pushReport(s, [short ? autoRestockFillNote(s, p, arg) : ok]);
    expect(s.history.reports.slice(-6).filter((r) => r.notes[0] === fullOf(p))).toHaveLength(3);
    expect(autoRestockFillNote(s, p, arg)).toContain(`(최근 ${AUTO_RESTOCK_SHORT_WINDOW}달 4번째)`);
    // 다 채운 달이 이어져 창(12달) 안의 모자란 달이 3번 아래로 줄면 다시 전문
    for (let m = 0; m < AUTO_RESTOCK_SHORT_WINDOW - 2; m++) pushReport(s, [ok]);
    expect(autoRestockShortRecent(s, p)).toBe(1);
    expect(autoRestockFillNote(s, p, arg)).toBe(fullOf(p));
  });
  it('표기가 바뀐 달은 접지 않는다', () => {
    const { s, p } = soju();
    for (let m = 0; m < AUTO_RESTOCK_NOTE_FOLD; m++) pushReport(s, [autoRestockFillNote(s, p, arg)]);
    const relabel = ' — 표기 「2년」 → 「1년」';
    expect(autoRestockFillNote(s, p, { ...arg, relabel })).toContain('목표 400병');
    expect(autoRestockFillNote(s, p, { ...arg, relabel })).toContain(relabel);
  });
});
