import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../store/playlog';
import { newScenarioGame, type GameState } from '../sim';
import { makeRetailOffer } from '../sim/deals';
import { rngFor } from '../sim/rng';
import { MID_NEWS, NEW_CHOICE_MONTHS, newChoices, OPS_MODE_FROM, opsOpenedMonth, refill12Outlook, RETAIL_OFFER_MONTHS } from './newChoices';
import { stageTarget } from './alerts';

// [결정 #416] 새 시설 · 새 선택 — 첫 화면 맨 위. 9차 판 세이브 두 개(133 · 159개월)와 새 판으로 본다
const load = (f: string): GameState => {
  const r = parsePlayFile(readFileSync(`docs/playtest/9/${f}`, 'utf8')); if ('error' in r) throw new Error(r.error);
  return r.save;
};
const s133 = () => load('distillery-mvp-standard-y12m2-202611241000.json');
const s159 = () => load('distillery-mvp-standard-y14m4-202611250055.json');
const keys = (s: GameState, opsOn = false) => newChoices(s, opsOn).map((c) => c.key);

describe('#416 newChoices', () => {
  it('새 판 첫 달: 리필 통 주문만(판 첫 해) — 옛 판(legacy)에는 없다', () => {
    const v16 = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed: 5, rules: 'v16' });
    expect(keys(v16)).toEqual(['refill']);
    expect(keys({ ...v16, month: NEW_CHOICE_MONTHS + 1 })).toEqual([]);
    const legacy = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed: 5, rules: 'legacy-v15' });
    expect(keys(legacy)).not.toContain('refill');
    expect(newChoices({ ...v16, scenario: undefined } as never, false)).toEqual([]);
  });

  // [결정 #462 R2] VIP 라운지는 새 단계 y7_vip(84개월)가 연다. 9차 세이브(133개월)는 그 단계가 생기기 전 판이라 `stagesDone`에 없다 — 다음 달 틱이 찍는 것을 여기서 흉내 낸다
  const withVip = (s: GameState): GameState => ({ ...s, scenario: { ...s.scenario!, stagesDone: [...(s.scenario!.stagesDone ?? []), 'y7_vip'] } });

  it('9차 판을 90개월로 돌려 보면: VIP 라운지 단계(시설 붙음)가 맨 앞 → 대형 유통 단계 → 라운지 목표(84개월부터)', () => {
    const s = withVip({ ...s133(), month: 90 });
    const list = newChoices(s, false);
    expect(list.map((c) => c.key)).toEqual(expect.arrayContaining(['stage:y7_vip', 'stage:y7_retail', 'late:lounge_3']));
    const vip = list.find((c) => c.facilities?.some((f) => f.id === 'visitor_vip'));
    expect(vip?.key).toBe('stage:y7_vip');
    expect(vip?.openedMonth).toBe(84);
    expect(list[0]).toBe(vip); // 맨 위 3줄 안에 시설이 든다(9차: VIP 라운지 "못봤다")
    expect(list.at(-1)!.key).toBe('late:lounge_3');
    expect(list.some((c) => c.key === 'ops')).toBe(false); // 운영 모드는 72개월에 열려([통합 목록 S4 · 잠정]) 90개월이면 「새로」가 아니다
  });

  it('9차 판을 120개월로 돌려 보면: 핵심 전문가 · IB 입찰 단계. VIP 단계(84) · 라운지 목표 · 운영 모드(72 — [통합 목록 S4 · 잠정])는 12개월이 지나 "새로"가 아니다', () => {
    const s = withVip({ ...s133(), month: 120 });
    const list = newChoices(s, false);
    expect(list.map((c) => c.key)).toEqual(expect.arrayContaining(['stage:y11_specialist', 'stage:y9_casks']));
    expect(list.map((c) => c.key)).not.toContain('ops');
    expect(list.some((c) => c.key === 'stage:y7_vip' || c.key === 'late:lounge_3')).toBe(false);
    expect(list.find((c) => c.key === 'stage:y9_casks')?.go?.target).toEqual({ tab: 'b2b' }); // IB 입찰은 원액 B2B 탭
    expect(list.find((c) => c.key === 'stage:y9_casks')?.facilities).toBeUndefined(); // VIP는 이제 y7_vip 몫
    // 72개월에 열린 띠 목표는 12개월이 지나 "새로"가 아니다
    expect(list.some((c) => c.key === 'late:ladder_mid')).toBe(false);
  });

  it('[통합 목록 S4 · 잠정] 운영 모드는 72개월에 열린다 — 72 ~ 84개월에 띠가 뜨고 시설 다음 · 단계/중반 소식 앞에 선다 · 켜면 빠진다', () => {
    const s = { ...s133(), month: 75 };
    expect(opsOpenedMonth({ ...s, month: 71 })).toBeNull();
    expect(opsOpenedMonth(s)).toBe(72);
    const list = newChoices(s, false);
    const ops = list.find((c) => c.key === 'ops')!;
    expect(ops.openedMonth).toBe(72);
    expect(ops.text).toContain('팔 제품이 하나도 안 남은 달');
    const at = (k: string) => list.findIndex((c) => c.key === k);
    if (at('mid:refill12') >= 0) expect(at('ops')).toBeLessThan(at('mid:refill12'));
    expect(list.filter((c) => c.key.startsWith('late:')).every((c) => list.indexOf(c) > at('ops'))).toBe(true);
    expect(newChoices(s, true).map((c) => c.key)).not.toContain('ops');
    expect(newChoices({ ...s, month: 72 + NEW_CHOICE_MONTHS + 1 }, false).map((c) => c.key)).not.toContain('ops');
  });

  it('한 것은 빠진다 — 운영 모드를 켬 · 라운지를 삼(단계 줄은 남고 시설만 빠짐) · 목표 결과', () => {
    expect(keys(withVip({ ...s133(), month: 120 }), true)).not.toContain('ops');
    const s = withVip({ ...s133(), month: 90 });
    const bought = { ...s, production: { ...s.production, equipment: [...s.production.equipment, { id: 'E-t', catalogId: 'visitor_vip', readyMonth: 90 } as never] } };
    const st = newChoices(bought, false).find((c) => c.title.includes('VIP'));
    expect(st).toBeDefined();
    expect(st!.facilities).toBeUndefined();
    const won = { ...s, progress: { ...s.progress, lateGoals: [...(s.progress.lateGoals ?? []), { id: 'lounge_3' as const, month: 89, result: 'done' as const }] } };
    expect(keys(won)).not.toContain('late:lounge_3');
  });

  it('9차 판 끝(159개월)을 불러와도 맨 위가 붐비지 않는다 — 승리(150)로 열린 15년 목표 하나', () => {
    const s = s159();
    expect(opsOpenedMonth(s)).toBe(OPS_MODE_FROM);
    expect(keys(s)).toEqual(['late:aged15_sold']);
    expect(keys(s133())).toEqual([]); // 133개월: 120 · 108에 열린 것은 12개월이 지났다
  });

  it('#412 직원 단계(MGT y1_staff — 행동 키만 연다)도 직원 탭으로 간다', () => {
    expect(stageTarget({ unlock: ['action:trainStaff', 'action:fire', 'action:assignStaffTask'] })).toEqual({ tab: 'staff', label: '직원' });
  });
});

// [결정 #462 S1 · midgame.md M1] 중반 띠 G · D — 화면만. 10차 판 세이브(70개월)와 새 판으로 본다(시험 틀은 검토 세션 초안 #1342 `62374b7`에서 옮김 · I는 넣지 않는다)
describe('S1 — 중반 띠 G(리필 통) · D(대형 유통 제안)', () => {
  const s70 = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
  const v16 = (seed = 5) => newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed, rules: 'v16' });
  const mid = (s: GameState) => newChoices(s, false).map((c) => c.key).filter((k) => k.startsWith('mid:'));

  it('G 72개월: 첫 채움 vs 리필 12년 어림 — 10차 판 값(#1211 통 줄과 같은 식: 약 75 · 나무 맛 −15 · 리필 약 89)', () => {
    const g = refill12Outlook(s70())!;
    expect(Math.round(g.first.q)).toBe(75);
    expect(Math.round(g.first.woodLoss)).toBe(15);
    expect(Math.round(g.refill.q)).toBe(89);
    const c = newChoices({ ...s70(), month: MID_NEWS.refill12 }, false).find((x) => x.key === 'mid:refill12')!;
    expect(c.text).toContain('약 75점 — 나무 맛이 넘쳐 약 15점 깎인다 · 리필(한 번 쓴) 통이면 약 89점');
    expect(c.go?.target).toEqual({ anchor: 'mvp-space' });
  });

  it('G는 비교만 — 권고(「리필 통에」 · 「~하라」)도, 기다리면 n개월 뒤 S([결정 #439])도 말하지 않는다', () => {
    const c = newChoices({ ...s70(), month: MID_NEWS.refill12 }, false).find((x) => x.key === 'mid:refill12')!;
    expect(c.text).not.toMatch(/리필 통에|하라|권장|추천|S 등급|개월 뒤/);
  });

  it('G는 72개월부터 12개월만 · 옛 판(legacy)에는 없다 · 증류기 개조 소식(I)은 없다([결정 #462])', () => {
    const s = s70();
    expect(mid({ ...s, month: MID_NEWS.refill12 - 1 })).not.toContain('mid:refill12');
    expect(mid({ ...s, month: MID_NEWS.refill12 })).toContain('mid:refill12');
    expect(mid({ ...s, month: MID_NEWS.refill12 + NEW_CHOICE_MONTHS + 1 })).not.toContain('mid:refill12');
    for (let m = 60; m <= 84; m++) expect(mid({ ...s, month: m })).not.toContain('mid:still-refit');
    const legacy = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed: 5, rules: 'legacy-v15' });
    expect(mid({ ...legacy, month: MID_NEWS.refill12 })).toEqual([]);
  });

  it('G 새 판에도 몰트 레시피로 어림이 선다(통을 채운 적 없어도)', () => {
    const g = refill12Outlook(v16())!;
    expect(g.refill.q).toBeGreaterThan(g.first.q);
  });

  it('D: 대형 유통 제안이 와 있으면 「받을 제안」 한 줄 → 원액 B2B 탭 · 잠김 · 계약 중 · 제안 없음이면 없다', () => {
    const base = v16();
    const offer = { id: 'U-1', partner: '한빛마트', category: 'whisky' as const, bottlesPerMonth: 300, priceFactor: 0.8, termMonths: 12, paymentDelay: 2, penaltyPerBottle: 4_000, expiresMonth: 88 };
    const open = { ...base, month: 86, scenario: { ...base.scenario!, locked: base.scenario!.locked.filter((k) => k !== 'action:acceptRetail') }, commerce: { ...base.commerce, retailOffers: [offer, { ...offer, id: 'U-2' }] } };
    const c = newChoices(open, false).find((x) => x.key === 'mid:retail:U-1')!;
    expect(c.openedMonth).toBe(85);
    expect(c.text).toContain('한빛마트');
    expect(c.text).toContain('월 300병');
    expect(c.text).toContain('2개월 후 만료');
    expect(c.text).toContain('(외 1건)');
    expect(newChoices({ ...open, month: 88 }, false).find((x) => x.key === 'mid:retail:U-1')!.text).toContain('이번 달 만료'); // 「0개월 후」라고 쓰지 않는다
    expect(c.go?.target).toEqual({ tab: 'b2b' });
    expect(mid({ ...open, scenario: base.scenario })).toEqual([]); // 아직 잠김(84개월 전)
    expect(mid({ ...open, commerce: { ...open.commerce, retailOffers: [] } })).toEqual([]);
    expect(mid({ ...open, commerce: { ...open.commerce, retailContracts: [{ ...offer, startMonth: 80, monthsDone: 6, delivered: 0, shortfall: 0 }] } } as never)).toEqual([]);
  });

  it('D의 열린 달 = 만료 − RETAIL_OFFER_MONTHS — deals.ts 제안 기간과 같다', () => {
    const s = { ...newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'standard', loanAmount: 0, seed: 5, rules: 'legacy-v15' }), month: 90 };
    const o = makeRetailOffer(s, rngFor(5, 90, 'test'))!;
    expect(o.expiresMonth - RETAIL_OFFER_MONTHS).toBe(s.month);
  });

  it('화면만 — 상태를 바꾸지 않는다', () => {
    const s = { ...s70(), month: MID_NEWS.refill12 };
    const snap = JSON.stringify(s);
    newChoices(s, false); refill12Outlook(s);
    expect(JSON.stringify(s)).toBe(snap);
  });
});
