// [결정 #490] ① 증류기 1대일 때 증류기 고장 카드는 고르기 전에 진행하지 않는다 — 화면 진행만 막고 규칙 · 기본 고름 · 헤드리스 진행은 그대로
import { describe, expect, it } from 'vitest';
import { advanceUntil, blockingChoice, DEFAULT_STOPS, newGame, OPS_STOPS, SAFETY_STOPS, stopReasonOf, type GameState } from './index';
import { EVENTS } from './content/events';

const card = (s: GameState, id = 'P1') => {
  const def = EVENTS.find((e) => e.id === 'still_breakdown')!;
  s.events.pending.push({ id, defId: def.id, title: def.title, text: def.text, month: s.month, choices: def.choices!.map((c) => ({ label: c.label, detail: c.detail })), defaultChoice: def.defaultChoice ?? 0 });
  return s;
};
const stills = (s: GameState) => s.production.equipment.filter((e) => e.feintsLPA != null && e.readyMonth <= s.month);

describe('[결정 #490] ① blockingChoice', () => {
  it('새 판(증류기 1대) + 고장 카드 → 막는다 · 다른 카드는 막지 않는다', () => {
    const s = newGame({ seed: 3 });
    expect(stills(s)).toHaveLength(1);
    expect(blockingChoice(s)).toBeUndefined();
    s.events.pending.push({ id: 'X', defId: 'salary_review', title: '연봉', text: '', month: s.month, choices: [], defaultChoice: 0 });
    expect(blockingChoice(s)).toBeUndefined();
    card(s);
    expect(blockingChoice(s)?.defId).toBe('still_breakdown');
  });
  it('가동 중인 증류기가 2대면 막지 않는다 · 짓는 중인 2대째는 세지 않는다', () => {
    const s = card(newGame({ seed: 3 }));
    const st = stills(s)[0]!;
    s.production.equipment.push({ ...st, id: 'E-second', readyMonth: s.month + 3 });
    expect(blockingChoice(s)).toBeDefined();
    s.production.equipment.at(-1)!.readyMonth = s.month;
    expect(blockingChoice(s)).toBeUndefined();
  });
  it('여러 달 진행이 고장 카드가 생긴 달에 멈춘다 — 운영 모드 아님(SAFETY) · 운영 모드 · 다음 알림까지', () => {
    const prev = newGame({ seed: 3 });
    const next = card(structuredClone(prev));
    expect(stopReasonOf(prev, next, SAFETY_STOPS)).toBe('blockingChoice');
    expect(stopReasonOf(prev, next, OPS_STOPS)).toBe('pendingEvent');
    expect(stopReasonOf(prev, next, DEFAULT_STOPS)).toBe('pendingEvent');
    expect(stopReasonOf(next, structuredClone(next), SAFETY_STOPS)).toBeNull(); // 이미 떠 있던 카드로 다시 멈추지 않는다(진행 버튼이 막는다)
  });
  it('헤드리스 진행(advanceUntil · stopOn 없음)은 그대로 — 기본값(일반 수리)으로 처리된다', () => {
    const s = card(newGame({ seed: 3 }));
    const r = advanceUntil(s, { months: 1 });
    expect(r.months).toBe(1);
    expect(r.state.events.pending.some((p) => p.defId === 'still_breakdown' && p.id === 'P1')).toBe(false);
  });
});

describe('[결정 #490] ① 안내 문구', () => {
  it('받침에 맞는 조사', async () => {
    const { blockingChoiceText } = await import('./engine');
    expect(blockingChoiceText({ title: '증류기 고장' })).toMatch(/^「증류기 고장」을 먼저/);
    expect(blockingChoiceText({ title: '보일러' })).toMatch(/^「보일러」를 먼저/);
  });
});
