import { applyAction, type Action, type ActionResult } from './actions';
import { advanceMonth } from './step';
import type { GameState, MonthReport, PendingEvent } from './types';
import { campaignWon, caskEligibility } from './ledger';
import { rulesVersionOf } from './rules';
import { autoRestockStarvedMonths } from './economics';

// 엔진 계약 (docs/design/architecture.md §3.2) — 명령이 들어가고 스냅샷이 나온다.
// 지금은 같은 스레드 구현(createLocalEngine). 월 처리가 무거워지면 Web Worker 구현(단계 E),
// Godot 이식(Phase G)에서는 C# 라이브러리가 같은 모양을 구현한다. 화면·store는 이 계약만 안다.

/** 자동 진행이 멈추는 이유 (PRD §2.1 "다음 이벤트·알림까지 진행") */
export type StopReason = 'pendingEvent' | 'cashWarning' | 'bankrupt' | 'gameOver' | 'verdict' | 'equipmentReady' | 'forecast' | 'commission' | 'flagshipReady' | 'caskBid' | 'goalDone' | 'stockout' | 'restockStarved' | 'retailOffer' | 'offerExpiring' | 'blockingChoice' | 'maxMonths';

export const DEFAULT_STOPS: StopReason[] = ['pendingEvent', 'cashWarning', 'bankrupt', 'gameOver', 'verdict', 'equipmentReady', 'forecast', 'commission', 'flagshipReady'];

/**
 * [#388 ① A1] 종반 운영 모드의 여러 달 진행 — 안전 정지(현금 · 파산 · 끝 · 판정 · 12년 적격)에 더해 **결정이 필요한 것**에서 멈춘다:
 * 선택 이벤트 · 블렌딩 의뢰(6개월 마감) · IB 입찰 제안(2개월 안에 답) · 중반 · 후반 목표 달성. 9차 판: 133번 모두 1개월 진행 — 분기 진행은 이것들을 지나쳤다(endgame.md §7.4)
 */
// [통합 목록 S4 · `[잠정]`] 운영 모드 멈춤에 셋을 더한다 — 새 대형 유통 제안 · 팔 제품이 하나도 안 남음(진열이 통째로 빔) · 자동 납품이 (6달 만에) 처음 못 채움. 모두 「새로 생긴 달」에만 멈춘다.
// 「제품 하나가 0병이 될 때마다」는 넣지 않았다 — 40시드 측정에서 그런 달이 53%라 분기 진행이 0 ~ 2%만 끝까지 갔다(`ui-volume.md` 8절)
export const OPS_STOPS: StopReason[] = ['cashWarning', 'bankrupt', 'gameOver', 'verdict', 'flagshipReady', 'pendingEvent', 'commission', 'caskBid', 'goalDone', 'retailOffer', 'stockout', 'restockStarved'];
/** [결정 #471] 운영 모드가 아닌 여러 달 진행의 멈춤 — 안전 멈춤 + 「받을 제안이 이번 달까지」(`EXPIRY_STOP_KINDS`). 운영 모드는 제안이 도착한 달에 이미 멈춘다 — 두 번 멈추지 않게 여기에만 둔다 */
// [결정 #490] ① 'blockingChoice' — 증류기 1대의 고장 카드가 생긴 달에 멈춘다(운영 모드 · 다음 알림까지는 'pendingEvent'로 이미 멈춘다)
export const SAFETY_STOPS: StopReason[] = ['cashWarning', 'bankrupt', 'gameOver', 'verdict', 'flagshipReady', 'offerExpiring', 'blockingChoice'];

/**
 * [결정 #490] ① 진행 전에 답해야 하는 선택 카드 — **증류기가 1대(가동 중)일 때의 증류기 고장**(`still_breakdown`). 고르지 않고 넘기면 기본값 「일반 수리」가
 * 하나뿐인 증류기를 2개월 멈춘다 — 사람 판 고장 4번 모두 카드를 안 누르고 기본값을 먹었다(PROD playlog). 화면의 모든 진행(1개월 · 분기 · 1년 · 다음 알림까지)이 이것을 읽고 막는다.
 * 규칙 · 기본 고름은 그대로다 — 봇 · 헤드리스(`advanceUntil` · `advanceMonth`)는 읽지 않는다(출력 불변)
 */
export function blockingChoice(s: Pick<GameState, 'events' | 'production' | 'month'>): PendingEvent | undefined {
  const stills = s.production.equipment.filter((e) => e.feintsLPA != null && e.readyMonth <= s.month).length;
  return stills <= 1 ? s.events.pending.find((p) => p.defId === 'still_breakdown') : undefined;
}
/** 막힌 진행 버튼 · 알림 글 */
// 받침이 있으면 「을」(최종판 점검: 「증류기 고장」를 → 을)
const objParticle = (w: string): string => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 !== 0 ? '을' : '를'; };
export const blockingChoiceText = (p: Pick<PendingEvent, 'title'>) => `「${p.title}」${objParticle(p.title)} 먼저 고른다 — 증류기가 1대라 고르지 않고 넘기면 기본값(일반 수리)으로 하나뿐인 증류기가 멈춘다`;

const doneGoals = (s: GameState) => (s.progress.midGoals ?? []).filter((g) => g.result === 'done').length + (s.progress.lateGoals ?? []).filter((g) => g.result === 'done').length;

/**
 * [결정 #471] 여러 달 진행을 멈추는 「이번 달까지」 제안의 종류 — **이 한 줄로 켜고 끈다.**
 * 유통 제안만 멈춘다. 통 입찰('caskBid')은 뒤로 갈수록 상시 사건이라 멈추지 않고(1년 진행이 끝까지 가는 비율 100 → 11% · `ui-volume.md` 8절), 진행이 끝난 뒤 「그동안 만료된 입찰 n건」으로 알린다(`AdvanceResult.expiredBids`)
 */
export const EXPIRY_STOP_KINDS: readonly ('retail' | 'caskBid')[] = ['retail'];

/** 이번 달이 답할 마지막 달인 제안 — 대형 유통 납품 제안 · IB 입찰(결산이 `expiresMonth <= month`인 것을 지운다 → 그 달 화면까지는 받을 수 있다) */
export function offersExpiringNow(s: GameState): { kind: 'retail' | 'caskBid'; id: string }[] {
  return [
    ...s.commerce.retailOffers.filter((o) => o.expiresMonth === s.month).map((o) => ({ kind: 'retail' as const, id: o.id })),
    ...s.b2b.caskBids.filter((b) => b.expiresMonth === s.month).map((b) => ({ kind: 'caskBid' as const, id: b.id })),
  ];
}

/** 지난달에는 팔 제품이 있었는데 이번 달 **진열이 통째로 비었다**(재고 있는 제품 0개) — 면세 한정판은 국내 진열이 아니라 뺀다 */
export function shelfEmptied(prev: GameState, next: GameState): boolean {
  const any = (s: GameState) => s.commerce.products.some((p) => !p.dutyFreeOnly && p.stockBottles > 0);
  return any(prev) && !any(next);
}

/** 자동 납품 「못 채웠다」 멈춤이 다시 걸리기까지의 달 수 `[잠정 · 튜닝]` — 채웠다 못 채웠다를 오가는 제품으로 달마다 멈추지 않게 */
export const STARVED_QUIET_MONTHS = 6;

/** 자동 납품이 이번 달 처음 「쓸 원액이 없어 못 채웠다」인 제품 — 앞선 `STARVED_QUIET_MONTHS`달에 같은 일이 없던 제품만. 둘째 달부터는 할 일 `restock-starved`가 맡는다 */
export function newlyStarved(s: GameState): string[] {
  const reps = s.history.reports;
  const at = (n: number): GameState => ({ ...s, history: { ...s.history, reports: reps.slice(0, n) } });
  return s.commerce.products.filter((p) => {
    if (autoRestockStarvedMonths(s, p) !== 1) return false;
    for (let back = 2; back <= STARVED_QUIET_MONTHS + 1 && back <= reps.length; back++) if (autoRestockStarvedMonths(at(reps.length - back + 1), p) > 0) return false;
    return true;
  }).map((p) => p.id);
}

/**
 * 새 캠페인(v16) 승리 전 — 승리 적격 통(승리 판정과 같은 `caskEligibility`)이 하나라도 있는가.
 * 자동 진행 멈춤 `flagshipReady`가 "없다 → 있다"로 바뀐 달만 본다(6차 판: 146개월에 적격이 됐는데 [1년 진행]이 지나쳐 158개월에 병입 — [결정 #333])
 */
export function hasWinReadyCask(s: GameState): boolean {
  if (!s.scenario || rulesVersionOf(s) !== 'v16' || campaignWon(s)) return false;
  return s.inventory.casks.some((c) => caskEligibility(s, c).eligible);
}

export interface AdvanceOptions {
  /** 최대 진행 개월 */
  months: number;
  /** 이 중 하나가 생기면 그 달에서 멈춘다 (없으면 months만큼) */
  stopOn?: StopReason[];
}

export interface AdvanceResult {
  state: GameState;
  /** 실제로 진행한 개월 */
  months: number;
  stoppedBy: StopReason;
  reports: MonthReport[];
  /** [결정 #471] 이번 진행 동안 답 없이 만료된 IB 입찰 — 건수 · 제안가 합. 멈추지 않는 대신 진행 뒤에 알린다 */
  expiredBids: { count: number; total: number };
}

/** 한 달 진행 뒤 멈춰야 하는지 — prev → next 사이에 새로 생긴 것만 본다 */
export function stopReasonOf(prev: GameState, next: GameState, stopOn: StopReason[]): StopReason | null {
  const on = new Set(stopOn);
  if (next.status === 'bankrupt') return 'bankrupt';
  // 면허 취소·해임 (S-9 자리) — 끝나면 항상 멈춘다
  if (next.status !== 'running') return 'gameOver';
  // 목표 판정이 막 나왔다 (S-9) — 결과 화면
  if (on.has('verdict') && next.progress.verdict && !prev.progress.verdict) return 'verdict';
  if (on.has('pendingEvent') && next.events.pending.some((p) => !prev.events.pending.some((q) => q.id === p.id))) return 'pendingEvent';
  if (on.has('blockingChoice') && blockingChoice(next) && !blockingChoice(prev)) return 'blockingChoice';
  if (on.has('cashWarning') && next.finance.negativeCashMonths > prev.finance.negativeCashMonths) return 'cashWarning';
  if (on.has('equipmentReady') && next.production.equipment.some((e) => e.readyMonth === next.month && e.readyMonth > prev.month)) return 'equipmentReady';
  if (on.has('forecast') && next.events.forecasts.some((f) => !prev.events.forecasts.some((g) => g.id === f.id))) return 'forecast';
  // 블렌딩 의뢰는 6개월 마감이라 놓치지 않게 (결정 #124)
  if (on.has('commission') && next.commerce.commissions.some((c) => !prev.commerce.commissions.some((d) => d.id === c.id))) return 'commission';
  // 12년 적격 통이 처음 생긴 달 — 판에서 가장 큰 소식(승리 출고 재료). 상태는 읽기만 해 출력 불변
  if (on.has('flagshipReady') && hasWinReadyCask(next) && !hasWinReadyCask(prev)) return 'flagshipReady';
  // [#388 ① A1] IB 입찰 제안(2개월 안에 답) · 목표 달성 — 읽기만 한다(출력 불변)
  if (on.has('caskBid') && next.b2b.caskBids.some((b) => !prev.b2b.caskBids.some((c) => c.id === b.id))) return 'caskBid';
  if (on.has('goalDone') && doneGoals(next) > doneGoals(prev)) return 'goalDone';
  // [통합 목록 S4 · 결정 #471] 받을 제안 — 새 대형 유통 제안(3개월 안에 답) / 답하지 않은 유통 제안이 「이번 달까지」가 된 달(11차 판: 답 없이 지나간 제안)
  if (on.has('retailOffer') && next.commerce.retailOffers.some((o) => !prev.commerce.retailOffers.some((p) => p.id === o.id))) return 'retailOffer';
  if (on.has('offerExpiring') && offersExpiringNow(next).some((o) => EXPIRY_STOP_KINDS.includes(o.kind))) return 'offerExpiring';
  // [통합 목록 S4 · `[잠정]`] 팔 제품이 하나도 안 남았다 · 자동 납품이 (6달 만에) 처음 못 채웠다 — 이어지는 달에는 멈추지 않는다
  if (on.has('stockout') && shelfEmptied(prev, next)) return 'stockout';
  if (on.has('restockStarved') && newlyStarved(next).length > 0) return 'restockStarved';
  return null;
}

/** 조건이 생길 때까지 한 달씩 진행 (순수 함수) */
export function advanceUntil(s: GameState, opts: AdvanceOptions): AdvanceResult {
  const stopOn = opts.stopOn ?? [];
  const reports: MonthReport[] = [];
  const expiredBids = { count: 0, total: 0 };
  let cur = s;
  for (let i = 0; i < opts.months; i++) {
    if (cur.status !== 'running') return { state: cur, months: i, stoppedBy: cur.status === 'bankrupt' ? 'bankrupt' : 'gameOver', reports, expiredBids };
    const next = advanceMonth(cur);
    reports.push(next.history.reports.at(-1)!);
    // 만료 = 결산이 `expiresMonth <= 그 달`인 입찰을 지운 것(bulk.ts refreshCaskBids). 통이 비워져 사라진 입찰은 세지 않는다
    for (const b of cur.b2b.caskBids) if (b.expiresMonth <= cur.month && !next.b2b.caskBids.some((c) => c.id === b.id)) { expiredBids.count++; expiredBids.total += b.price; }
    const why = stopReasonOf(cur, next, stopOn);
    cur = next;
    if (why) return { state: cur, months: i + 1, stoppedBy: why, reports, expiredBids };
  }
  return { state: cur, months: opts.months, stoppedBy: 'maxMonths', reports, expiredBids };
}

export interface GameEngine {
  snapshot(): Readonly<GameState>;
  dispatch(cmd: Action): ActionResult;
  advance(opts: AdvanceOptions): AdvanceResult;
  /** 새 게임·불러오기 */
  load(s: GameState): void;
  subscribe(fn: (s: Readonly<GameState>) => void): () => void;
}

/** 같은 스레드 엔진 — 상태는 불변 스냅샷으로만 바뀐다 */
export function createLocalEngine(initial: GameState): GameEngine {
  let state = initial;
  const subs = new Set<(s: Readonly<GameState>) => void>();
  const emit = () => { for (const fn of subs) fn(state); };
  return {
    snapshot: () => state,
    dispatch: (cmd) => {
      const res = applyAction(state, cmd);
      if (!res.error) { state = res.state; emit(); }
      return res;
    },
    advance: (opts) => {
      const res = advanceUntil(state, opts);
      state = res.state;
      emit();
      return res;
    },
    load: (s) => { state = s; emit(); },
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
  };
}
