// [결정 #455 ①] 안 팔리는 재고의 까닭 후보 — MKT 함수(`unsoldCause.ts`). 사람 판 세이브로 본다(11차 163 · 9차 159 · 133 · 10차 153 · 12차 27)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { calendar, domesticDemands, knownState, type GameState } from '../sim';
import { currentSuggested } from '../sim/economics';
import { advanceMonth } from '../sim/step';
import { UNSOLD_PRICE_OVER, unsoldMonths, unsoldStock } from './alerts';
import { siblingCrowding, siblingCrowdingText, UNSOLD_CAUSE, unsoldCauses, usualShelf } from './unsoldCause';

const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(`docs/playtest/${f}`, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const p163 = () => load('11/distillery-mvp-standard-y14m8-202612051456.json');
const p159 = () => load('9/distillery-mvp-standard-y14m4-202611250055.json');
const p133 = () => load('9/distillery-mvp-standard-y12m2-202611241000.json');
const p153 = () => load('10/distillery-mvp-standard-y13m10-202611270816.json');
const p27 = () => load('12/distillery-mvp-micro-y3m4-202612070457.json');
const byName = (s: GameState, n: string) => s.commerce.products.find((p) => p.name === n)!;
const crowd = (s: GameState, n: string) => siblingCrowding(knownState(s), byName(knownState(s), n), calendar(s).monthOfYear);

describe('평소 진열 — 지금 품절이어도 최근에 판 제품은 진열에 있다고 본다', () => {
  it('11차 163: 「더 퍼스트」 · 「싱글그레인」(자동 납품 · 결산 안에서 채워져 팔리고 바닥남)이 들어온다 — 화면 수요 12병이 0병이 된다', () => {
    const s = p163(), ks = knownState(s), moy = calendar(s).monthOfYear;
    const shelf = usualShelf(ks);
    expect(byName(ks, '김포 더 퍼스트').stockBottles).toBe(0);
    expect(byName(shelf, '김포 더 퍼스트').stockBottles).toBe(1);
    expect(byName(shelf, '김포 싱글그레인').stockBottles).toBe(1);
    // 6개월 안에 판 적이 없는 품절 제품 · 재고 있는 제품은 그대로
    expect(byName(shelf, '김포 옹기소주').stockBottles).toBe(0);
    expect(byName(shelf, '김포 포트캐스크').stockBottles).toBe(byName(ks, '김포 포트캐스크').stockBottles);
    const id = byName(ks, '김포 포트캐스크').id;
    expect(domesticDemands(ks, moy).get(id)!.demandBottles).toBeGreaterThan(10);
    expect(domesticDemands(shelf, moy).get(id)!.demandBottles).toBeLessThan(0.1);
  });
  it('품절 제품이 없으면 같은 객체(12차 27)', () => {
    const ks = knownState(p27());
    expect(usualShelf(ks)).toBe(ks);
  });
});

describe('③ 형제에 손님이 쏠림 — 같은 범주 나눔 몫', () => {
  it('11차 163 네 제품: 몰트 둘은 「더 퍼스트」, 그레인 둘은 「싱글그레인」 — 둘 다 지금 품절', () => {
    const s = p163();
    for (const [n, sib] of [['김포 포트캐스크', '김포 더 퍼스트'], ['김포 마스터스초이스', '김포 더 퍼스트'], ['김포 스위트', '김포 싱글그레인'], ['김포 싱글그레인 셰리캐스크', '김포 싱글그레인']] as const) {
      const c = crowd(s, n)!;
      expect(c, n).not.toBeNull();
      expect(c.sibling.name, n).toBe(sib);
      expect(c.siblingOut, n).toBe(true);
      expect(c.split, n).toBeLessThan(0.002);
      expect(c.alone, n).toBeGreaterThan(10);
      expect(c.together, n).toBeLessThan(0.1);
    }
    expect(siblingCrowdingText(byName(s, '김포 포트캐스크'), crowd(s, '김포 포트캐스크')!)).toBe(
      '같은 종류(몰트 위스키)에서 손님이 「김포 더 퍼스트」(80,000원 · 지금 품절) 쪽으로 쏠린다 — 그 제품이 다시 진열되면 이 제품 수요는 월 약 0병(혼자면 약 15병 · 지금 값 · 어림). 같은 종류는 수요를 나누고, 혼자서도 많이 팔리는 쪽이 거의 다 가져간다');
  });
  it('11차 163에서 두 달 진행(「더 퍼스트」가 채워져 진열에 남은 달): 「같이 진열된 동안」으로 말한다', () => {
    const s = advanceMonth(advanceMonth(p163()));
    expect(byName(s, '김포 더 퍼스트').stockBottles).toBeGreaterThan(0);
    const c = crowd(s, '김포 포트캐스크')!;
    expect(c.sibling.name).toBe('김포 더 퍼스트');
    expect(c.siblingOut).toBe(false);
    expect(siblingCrowdingText(byName(s, '김포 포트캐스크'), c)).toContain('(80,000원) 쪽으로 쏠린다 — 같이 진열된 동안 이 제품 수요는 월 약 0병');
  });
  it('9차 159 「셰리캐스크 피니시 12년」(550,000원 · 몫 0.017): 진열에 있는 「퍼스트 배치」', () => {
    const c = crowd(p159(), '김포 셰리캐스크 피니시 12년')!;
    expect(c.sibling.name).toBe('김포 퍼스트 배치');
    expect(c.siblingOut).toBe(false);
    expect(c.split).toBeLessThan(UNSOLD_CAUSE.splitUnder);
    // 최근에 팔고 품절된 「싱글몰트 셰리 6년」(손 병입)이 평소 진열에서는 더 크지만, 지금 진열에서 이미 몫이 작으면 지금 진열의 형제를 짚는다
    expect(byName(usualShelf(knownState(p159())), '김포 싱글몰트 셰리 6년').stockBottles).toBe(1);
  });
  it('적게나마 팔리는 제품은 꼽지 않는다 — 9차 159 「싱글그레인 3년」(몫 0.07) · 12차 「오크소주 진」(0.08) · 10차 153은 하나도 없음', () => {
    expect(crowd(p159(), '김포 싱글그레인 3년')).toBeNull();
    expect(crowd(p27(), '김포 오크소주 진')).toBeNull();
    const s = p153();
    for (const p of s.commerce.products) expect(crowd(s, p.name), p.name).toBeNull();
  });
  it('문턱 바로 아래(9차 133 「3년 셰리 캐스크」 몫 0.0499)는 꼽힌다 — 문턱은 `[튜닝]`', () => {
    const c = crowd(p133(), '김포 3년 셰리 캐스크')!;
    expect(c.split).toBeGreaterThan(0.045);
    expect(c.sibling.name).toBe('김포 퍼스트 배치');
  });
  it('재고 0 · 같은 종류에 혼자인 제품은 null', () => {
    expect(crowd(p163(), '김포 더 퍼스트')).toBeNull();
    expect(crowd(p133(), '김포 소주')).toBeNull();
  });
});

describe('까닭 후보 — ① · ②는 지금 할 일과 같은 문구, ③만 바뀐다', () => {
  it('문턱이 ARCH 상수와 같다(ARCH 상수는 이제 이 값의 별칭이다)', () => {
    expect(UNSOLD_CAUSE.priceOver).toBe(UNSOLD_PRICE_OVER);
  });
  it('11차 163: 네 제품 모두 ② 값(판매 카드 「내릴 값」) + ③ 형제 — 지금 할 일의 ② 문구와 글자까지 같다', () => {
    const s = p163(), ks = knownState(s), moy = calendar(s).monthOfYear;
    const todo = unsoldStock(s);
    expect(todo.map((u) => u.p.name).sort()).toEqual(['김포 마스터스초이스', '김포 스위트', '김포 싱글그레인 셰리캐스크', '김포 포트캐스크']);
    for (const u of todo) {
      const cs = unsoldCauses(s, ks, u.p, moy, u.months);
      expect(cs.map((c) => c.kind), u.p.name).toEqual(['price', 'sibling']);
      expect(cs[0]!.text, u.p.name).toBe(u.reasons.find((r) => r.startsWith('값이 기준가의'))!);
      expect(cs[0]!.text, u.p.name).toContain('판매 카드 「내릴 값」');
    }
    // 옛 ③은 「스위트」 · 「싱글그레인 셰리캐스크」에 아무 말도 하지 않았다(지난달 「싱글그레인」이 진열에 없었다) — 새 ③은 넷 다 짚는다.
    // 할 일(`unsoldStock`)이 이 함수를 부르게 된 뒤(ARCH 2026-12-07)에는 할 일도 넷 다 짚는다
    expect(todo.filter((u) => u.reasons.some((r) => r.startsWith('같은 종류'))).map((u) => u.p.name).sort()).toEqual(['김포 마스터스초이스', '김포 스위트', '김포 싱글그레인 셰리캐스크', '김포 포트캐스크']);
  });
  it('① 표기 — 0병 구간의 자동 납품 메모에서 읽는다', () => {
    const s0 = p163(), p = byName(s0, '김포 마스터스초이스');
    const months = unsoldMonths(s0, p);
    const reports = s0.history.reports.map((r, i, a) => (i === a.length - 2 ? { ...r, notes: [...r.notes, `자동 납품 「${p.name}」 +120병 — 「5년」 → 「1년」 표기 · 국내 수요 약 −96%(어림)`] } : r));
    const s = { ...s0, history: { ...s0.history, reports } };
    const cs = unsoldCauses(s, knownState(s), p, calendar(s).monthOfYear, months);
    expect(cs[0]).toEqual({ kind: 'label', text: '보충으로 숙성 표기가 내려갔다(「5년」 → 「1년」)' });
    expect(cs.map((c) => c.kind)).toEqual(['label', 'price', 'sibling']);
  });
  it('값이 기준가 근처이고 몫이 넉넉하면 까닭이 없다(12차 「김포소주」를 기준가로) · 기준가 × 1.1을 넘으면 ②만', () => {
    const s0 = p27(), p0 = byName(s0, '김포소주'), moy = calendar(s0).monthOfYear;
    expect(unsoldCauses(s0, knownState(s0), p0, moy, 3).map((c) => c.kind)).toEqual(['price']); // 6,000원 = 기준가 × 1.22
    const s = { ...s0, commerce: { ...s0.commerce, products: s0.commerce.products.map((x) => (x.id === p0.id ? { ...x, price: currentSuggested(knownState(s0), byName(knownState(s0), '김포소주')) } : x)) } };
    expect(unsoldCauses(s, knownState(s), byName(s, '김포소주'), moy, 3)).toEqual([]);
  });
});
