// [P-PROD-86 (나)] 자동 통입 빈손 까닭 메모 — 손 통입이 탱크를 먼저 비운 달만 한 줄 (11차 판: 빈손이던 통입 달 69 · 144개월 모두 간격 안에 손 통입)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyAction } from './index';
import { migrateSave } from './migrate';
import { advanceMonth } from './step';
import { AUTO_FILL_IDLE_HEAD, autoFillPlan, handFilledSince } from './autoFill';
import type { GameState } from './types';

/** 9차 세이브(탱크 몰트 · 그레인 대기 · 빈 나무 통 있음) — 생산 지시는 꺼 탱크가 다시 차지 않게 한다 */
function load(): GameState {
  const s = migrateSave(JSON.parse(readFileSync('docs/playtest/9/distillery-mvp-standard-y6m5-202611240759.json', 'utf8')).save)!;
  for (const o of s.production.orders) o.batchesPerMonth = 0;
  return s;
}
/** 자동 통입이 넣을 통을 손으로 먼저 채운다 — 채운 통 수 */
function handFill(s0: GameState): { s: GameState; n: number } {
  let s = s0;
  let n = 0;
  for (const x of autoFillPlan(s, {})) {
    if (!x.caskIds.length || x.lot.kind === 'soju') continue;
    const r = applyAction(s, { type: 'fillCasks', lotId: x.lot.id, caskIds: x.caskIds, entryAbv: 0.635 });
    expect(r.error).toBeUndefined();
    s = r.state;
    n += x.caskIds.length;
  }
  return { s, n };
}
const fillNotes = (s: GameState) => s.history.reports.at(-1)!.notes.filter((x) => x.startsWith('자동 통입'));

describe('[P-PROD-86 (나)] 자동 통입 빈손 까닭 메모', () => {
  it('매달 통입 · 진행 전에 손으로 다 채웠다 → 「자동 통입 쉼 — 이번 달 손 통입 n통이 탱크를 먼저 비워 …」 한 줄 · 「자동 통입 n통」 · 「못 함」은 없다', () => {
    const h = handFill(load());
    expect(h.n).toBeGreaterThan(0);
    let s = applyAction(h.s, { type: 'setAutoFill', settings: {} }).state;
    expect(handFilledSince(s, {})).toBe(h.n);
    s = advanceMonth(s);
    const notes = fillNotes(s);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(new RegExp(`^${AUTO_FILL_IDLE_HEAD}이번 달 손 통입 ${h.n}통이 탱크를 먼저 비워 (남은 원액 [\\d,]+L가 한 통을 꽉 채우지 못했다\\(탱크에 두고 다음 통입 때 합친다\\)|넣을 원액이 없었다)$`));
    // 읽는 쪽(playlog-report `^자동 통입 \d+통` · TurnBrief `자동 통입 못 함`)과 겹치지 않는다
    expect(notes[0]).not.toMatch(/^자동 통입 (\d+통|못 함)/);
    // 다음 달: 손 통입이 없으면 빈손이어도 말하지 않는다(정상 운영 — 소음)
    s = advanceMonth(s);
    expect(fillNotes(s)).toEqual([]);
  });

  it('손 통입이 없던 빈손(탱크에 끝자리만)은 적지 않는다', () => {
    let s = applyAction(load(), { type: 'setAutoFill', settings: {} }).state;
    s = advanceMonth(s); // 자동 통입이 꽉 차는 통을 다 넣는다
    expect(fillNotes(s)[0]).toMatch(/^자동 통입 \d+통/);
    s = advanceMonth(s); // 끝자리만 남았다
    expect(fillNotes(s)).toEqual([]);
  });

  it('3개월마다 · 지난 자동 통입이 넣은 통은 다음 통입 달에 손 통입으로 세지 않는다', () => {
    let s = load();
    while (s.month % 3 !== 0) s = advanceMonth(s);
    s = applyAction(s, { type: 'setAutoFill', settings: { everyMonths: 3 } }).state;
    s = advanceMonth(s); // 통입 달 — 자동 통입이 넣는다
    expect(fillNotes(s)[0]).toMatch(/^자동 통입 \d+통/);
    s = advanceMonth(advanceMonth(s));
    expect(s.month % 3).toBe(0);
    expect(handFilledSince(s, { everyMonths: 3 })).toBe(0);
    s = advanceMonth(s);
    expect(fillNotes(s)).toEqual([]);
  });

  it('3개월마다 · 간격 사이(통입 달 두 달 전)에 손으로 채웠다 → 통입 달에만 「최근 3개월 손 통입 n통」', () => {
    let s = load();
    while (s.month % 3 !== 1) s = advanceMonth(s);
    s = applyAction(s, { type: 'setAutoFill', settings: { everyMonths: 3 } }).state;
    const h = handFill(s);
    expect(h.n).toBeGreaterThan(0);
    s = advanceMonth(h.s);
    expect(fillNotes(s)).toEqual([]); // 통입 달이 아니면 말하지 않는다
    s = advanceMonth(s);
    expect(fillNotes(s)).toEqual([]);
    expect(s.month % 3).toBe(0);
    s = advanceMonth(s);
    expect(fillNotes(s)).toHaveLength(1);
    expect(fillNotes(s)[0]).toContain(`${AUTO_FILL_IDLE_HEAD}최근 3개월 손 통입 ${h.n}통이 탱크를 먼저 비워 `);
  });
});
