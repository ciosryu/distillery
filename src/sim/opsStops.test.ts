import { describe, expect, it } from 'vitest';
import { DEFAULT_STOPS, EXPIRY_STOP_KINDS, OPS_STOPS, SAFETY_STOPS, advanceUntil, newGame, newlyStarved, shelfEmptied, STARVED_QUIET_MONTHS, newScenarioGame, offersExpiringNow, stopReasonOf } from './index';
import type { GameState } from './types';

// [#388 ① A1] 운영 모드 여러 달 진행 — 결정이 필요한 것(IB 입찰 · 목표 달성 · 선택 이벤트 · 의뢰)에서 멈춘다. 상태는 읽기만 한다
const base = (): GameState => newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 5, rules: 'v16' });
const clone = (s: GameState): GameState => structuredClone(s);

describe('#388 ① A1 OPS_STOPS', () => {
  it('새 IB 입찰 제안에서 멈춘다 — 기본 멈춤(DEFAULT_STOPS · 다음 알림까지)에는 없다', () => {
    const prev = base();
    const next = clone(prev);
    next.b2b.caskBids.push({ id: 'B1', caskId: 'K1', expiresMonth: 3 } as never);
    expect(stopReasonOf(prev, next, OPS_STOPS)).toBe('caskBid');
    expect(stopReasonOf(prev, next, DEFAULT_STOPS)).toBeNull();
  });
  it('중반 · 후반 목표 달성에서 멈춘다(놓침은 아님)', () => {
    const prev = base();
    const done = clone(prev);
    done.progress.midGoals = [{ id: 'aged3_sold', month: 0, result: 'done' }];
    expect(stopReasonOf(prev, done, OPS_STOPS)).toBe('goalDone');
    const late = clone(prev);
    late.progress.lateGoals = [{ id: 'lounge_3', month: 0, result: 'done' }];
    expect(stopReasonOf(prev, late, OPS_STOPS)).toBe('goalDone');
    const missed = clone(prev);
    missed.progress.lateGoals = [{ id: 'lounge_3', month: 0, result: 'missed' }];
    expect(stopReasonOf(prev, missed, OPS_STOPS)).toBeNull();
  });
  it('선택 이벤트에서 멈춘다(지금 분기 진행 SAFETY_STOPS는 지나친다)', () => {
    const prev = base();
    const next = clone(prev);
    next.events.pending.push({ id: 'EV1' } as never);
    expect(stopReasonOf(prev, next, OPS_STOPS)).toBe('pendingEvent');
  });
});

// [통합 목록 S4 · `[잠정]`] 운영 모드 멈춤 셋(진열이 통째로 빔 · 자동 납품이 처음 못 채움 · 새 대형 유통 제안) + [결정 #471] 안전 멈춤 하나(유통 제안이 이번 달까지 — 통 입찰은 멈추지 않고 진행 뒤에 건수를 알린다). 상태는 읽기만 한다
describe('S4 — 새 멈춤 사유', () => {
  const product = (id: string, stock: number, extra: object = {}) => ({ id, name: `제품 ${id}`, category: 'soju_distilled', stockBottles: stock, ...extra }) as never;
  const offer = (id: string, expiresMonth: number) => ({ id, partner: '한빛마트', category: 'whisky', bottlesPerMonth: 300, priceFactor: 0.8, termMonths: 12, paymentDelay: 2, penaltyPerBottle: 4_000, expiresMonth }) as never;

  it('팔 제품이 하나도 안 남은 달에만 멈춘다 — 제품 하나가 0병이 된 것 · 이어지는 품절 · 면세 한정판은 아니다', () => {
    const prev = base();
    prev.commerce.products = [product('P1', 40), product('P2', 5), product('P3', 10, { dutyFreeOnly: true })];
    const one = clone(prev);
    one.commerce.products = [product('P1', 0), product('P2', 5), product('P3', 10, { dutyFreeOnly: true })];
    expect(shelfEmptied(prev, one)).toBe(false); // 하나만 0병 — 40시드에서 달의 53%라 멈춤으로 쓰지 않는다
    expect(stopReasonOf(prev, one, OPS_STOPS)).toBeNull();
    const all = clone(prev);
    all.commerce.products = [product('P1', 0), product('P2', 0), product('P3', 10, { dutyFreeOnly: true })];
    expect(shelfEmptied(one, all)).toBe(true);
    expect(stopReasonOf(one, all, OPS_STOPS)).toBe('stockout');
    expect(stopReasonOf(all, clone(all), OPS_STOPS)).toBeNull(); // 다음 달도 비어 있다 — 다시 멈추지 않는다
    expect(stopReasonOf(one, all, SAFETY_STOPS)).toBeNull(); // 운영 모드가 아니면 지나친다
  });

  it('자동 납품이 처음 못 채운 달에만 멈춘다 — 둘째 달 · 최근 6달 안에 이미 있던 제품은 아니다', () => {
    const prev = base();
    prev.commerce.products = [product('P1', 5, { autoRestock: 2 })];
    const note = '자동 납품 「제품 P1」 — 쓸 원액이 없어 못 채웠다';
    const rep = (month: number, notes: string[]) => ({ month, notes }) as never;
    const first = clone(prev);
    first.history.reports = [rep(1, []), rep(2, [note])];
    expect(newlyStarved(first)).toEqual(['P1']);
    expect(stopReasonOf(prev, first, OPS_STOPS)).toBe('restockStarved');
    const second = clone(first);
    second.history.reports = [rep(1, []), rep(2, [note]), rep(3, [`${note} (2달째 · 같은 까닭 — 할 일 참고)`])];
    expect(newlyStarved(second)).toEqual([]);
    expect(stopReasonOf(first, second, OPS_STOPS)).toBeNull();
    // 채웠다 못 채웠다를 오가는 제품 — 3달 전에 못 채운 적이 있으면 다시 멈추지 않는다
    const flap = clone(prev);
    flap.history.reports = [rep(1, [note]), rep(2, []), rep(3, []), rep(4, [note])];
    expect(newlyStarved(flap)).toEqual([]);
    // 조용한 달이 STARVED_QUIET_MONTHS를 채우면 다시 멈춘다
    const quiet = clone(prev);
    quiet.history.reports = [rep(1, [note]), ...Array.from({ length: STARVED_QUIET_MONTHS }, (_, i) => rep(2 + i, [])), rep(2 + STARVED_QUIET_MONTHS, [note])];
    expect(newlyStarved(quiet)).toEqual(['P1']);
  });

  it('새 대형 유통 제안이 온 달에 멈춘다(운영 모드) — 이미 있던 제안으로는 멈추지 않는다', () => {
    const prev = base();
    const next = clone(prev);
    next.commerce.retailOffers = [offer('U1', next.month + 3)];
    expect(stopReasonOf(prev, next, OPS_STOPS)).toBe('retailOffer');
    expect(stopReasonOf(next, clone(next), OPS_STOPS)).toBeNull();
  });

  it('[결정 #471] 유통 제안이 「이번 달까지」가 된 달에 한 번 멈춘다(운영 모드가 아닌 여러 달 진행) — IB 입찰은 멈추지 않는다 · 운영 모드는 도착 때 멈췄으므로 다시 멈추지 않는다', () => {
    const prev = base();
    prev.commerce.retailOffers = [offer('U1', prev.month + 1)];
    const next = clone(prev);
    next.month = prev.month + 1;
    expect(offersExpiringNow(next)).toEqual([{ kind: 'retail', id: 'U1' }]);
    expect(stopReasonOf(prev, next, SAFETY_STOPS)).toBe('offerExpiring');
    expect(stopReasonOf(prev, next, OPS_STOPS)).toBeNull();
    const bid = clone(prev);
    bid.commerce.retailOffers = [];
    bid.b2b.caskBids = [{ id: 'B1', caskId: 'K1', expiresMonth: prev.month + 1 } as never];
    const bidNext = clone(bid);
    bidNext.month = bid.month + 1;
    expect(offersExpiringNow(bidNext)).toEqual([{ kind: 'caskBid', id: 'B1' }]); // 「이번 달까지」로는 잡히지만
    expect(EXPIRY_STOP_KINDS).toEqual(['retail']); // 멈춤은 유통 제안만 — 이 한 줄로 켜고 끈다
    expect(stopReasonOf(bid, bidNext, SAFETY_STOPS)).toBeNull();
    const later = clone(next);
    later.month = next.month + 1; // 만료 달이 지나면(결산이 지우기 전이라도) 멈추지 않는다
    expect(offersExpiringNow(later)).toEqual([]);
  });

  it('실제 진행: 만료를 한 달 앞둔 제안이 있으면 1년 진행이 1개월에서 멈추고, 다시 누르면 지나간다', () => {
    const s = base();
    s.commerce.retailOffers = [offer('U1', s.month + 1)];
    const r = advanceUntil(s, { months: 12, stopOn: SAFETY_STOPS });
    expect(r.stoppedBy).toBe('offerExpiring');
    expect(r.months).toBe(1);
    const again = advanceUntil(r.state, { months: 3, stopOn: SAFETY_STOPS });
    expect(again.stoppedBy).not.toBe('offerExpiring'); // 만료 달이 지났다 — 한 번만 멈춘다
  });

  it('[결정 #471] 진행 동안 답 없이 만료된 IB 입찰을 센다 — 건수 · 제안가 합. 통이 비워져 사라진 입찰은 세지 않는다', () => {
    const s = newGame({ seed: 5 }); // 자유 판 — IB 입찰이 처음부터 열려 있다(MVP는 단계 해금)
    // 통 K1은 없다 — 결산이 둘 다 지운다. 기한이 지난 것(expiresMonth <= 그 달)만 만료로 센다
    s.b2b.caskBids = [
      { id: 'B1', buyerName: '가', caskId: 'K1', price: 3_000_000, expiresMonth: s.month },
      { id: 'B2', buyerName: '나', caskId: 'K1', price: 5_000_000, expiresMonth: s.month + 5 },
    ];
    const r = advanceUntil(s, { months: 3, stopOn: SAFETY_STOPS });
    expect(r.stoppedBy).toBe('maxMonths'); // 입찰 만료로는 멈추지 않는다
    expect(r.months).toBe(3);
    expect(r.expiredBids).toEqual({ count: 1, total: 3_000_000 });
    expect(advanceUntil(newGame({ seed: 5 }), { months: 2 }).expiredBids).toEqual({ count: 0, total: 0 });
  });

  it('멈춤 판정은 상태를 바꾸지 않는다', () => {
    const prev = base();
    prev.commerce.products = [product('P1', 40, { autoRestock: 2 })];
    const next = clone(prev);
    next.commerce.products = [product('P1', 0, { autoRestock: 2 })];
    const a = JSON.stringify(prev), b = JSON.stringify(next);
    stopReasonOf(prev, next, [...OPS_STOPS, ...SAFETY_STOPS]);
    expect(JSON.stringify(prev)).toBe(a);
    expect(JSON.stringify(next)).toBe(b);
  });
});

