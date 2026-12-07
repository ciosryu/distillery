// 정보 비대칭 성질 시험 I2 (외부 검토 D1, 2026-11-24 · architecture §11 · F5d #338) — I1(infoLeak.test.ts)은 화면 파일이 `.quality`를
// "직접" 읽는지만 본다. 화면이 sim 함수를 거쳐 참 품질을 읽는 길은 못 잡는다(검토 재현: 대형 유통 납품 단가 `retailPriceBasis`).
// 성질: **공개 정보가 같고 참 품질만 다른 두 상태에서, 화면이 부르는 sim 읽기 함수의 출력이 같다.**
// 아직 시험으로 묶지 않은 후보(코드 읽기 — 2026-11-24 ARCH): L4 블렌딩 · 병입 화면 면세 한정판 미리보기의 「예상 면세 판매」가 `preview.evaluation.quality`(참)로
// `productDutyFreeDemand`를 부른다(Bottling.tsx — 병 재고 경고는 이미 masked) · L5 브랜드 럭셔리 지수 `productLuxury`가 `min(p.quality, …)`로 참 품질을 상한에 쓴다
// → **확인(2026-11-24): 누수 아님** — 럭셔리 지수는 화면에 나오지 않고(src/ui에 `.luxury` 표시 없음) 판매 셈에만 쓴다(판매는 참 품질이 맞다) · L6 이벤트 조건
// `highQualityProduct`(참 품질 72↑ 제품이 있을 때만 「품평회 수상」 `competition_medal`) — 이벤트가 뜨는 것 자체가 신호다. **[제안] 의도된 공개 신호로 본다**(수상은 바깥 평가가
// 품질을 드러내는 일 — 리뷰와 같은 결) — MGT 확인 · 그 밖의 이벤트 효과(events.ts 210 · 225 — 가장 좋은 제품 품질로 효과 크기)는 MGT가 화면 문구에 값이 드러나는지 본다 ·
// 결과 화면 연표의 플래그십 품질은 승리 뒤 공개(#344 HeritageReveal과 같은 자리)라 누수로 보지 않는다.
// L6 [결정 #376]: 품평회 수상 이벤트 조건이 참 품질 72↑ — 수상 자체가 참 품질 신호(앞서 "의도된 공개 신호"로 제안했으나 #376이 커뮤니티 품질로 바꾸기로 정함). 300달 같은 시드로 「수상」 달 목록을 비교한다
// L6′(MGT P-MGT-62 2026-11-24): 평론가 판정 문구의 품질 숫자(참값) — 판정 구간은 문턱 신호라 빼고 숫자만 시험한다. 오너 답(최소안 = 숫자만 뺌) 뒤 MGT 수리와 함께 it으로
// L7 [결정 #366]: 피드 글의 상위 향 이름 · 방향은 **의도된 공개 신호**(참 향 그대로 — 시트러스 대 열대처럼 향 이름이 다른 두 판은 글이 달라도 된다 · 2026-11-24 MKT 재현). 결함 신호인 잡내 문구만 추정 경로(커뮤니티 품질)를 거친다 → 시험은 잡내 축만 다른 두 판
// L8a · L8b (MKT 2026-11-24 · #388 — 수출 M1은 안 1 뒤 후보라 v16에서 잠겨 있다. 열 때 빠뜨리지 않게 목록에 둔다): 수입사 제안의 매입가 비율 `priceFactor`가 수출 가능 제품의
// 참 품질 최댓값으로 정해지고(exportDeals.ts makeExportOffer — 제안 카드에 비율이 보인다), 참 품질 70↑ 제품이 있으면 제안 확률이 ×1.5다(refreshExportOffers — 제안 빈도가 문턱 신호).
// 고치는 쪽은 MKT(수출을 여는 PR에서 `knownProductQuality(s, p).q`로). 잠금과 무관하게 함수를 직접 부른다
// 지금 새는 길은 `it.fails`로 적어 둔다 — 고치면 이 시험이 "통과해 버려서" 실패하므로, 고친 PR이 `it.fails`를 `it`으로 바꾼다(목록이 줄어들기만 한다)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { calendar, domesticDemands, knownState, knownView, newScenarioGame, priceOptions, type GameState, type Product } from '../sim';
import { feedFor } from '../sim/feed';
import { retailPriceBasis } from '../sim/deals';
import { monthTodos, stockoutSoon, unsoldStock } from './alerts';
import { sellThroughView } from './SellThroughNote';
import { labelShift } from '../sim/labelShift';
import { applyEffects, runEvents } from '../sim/events';
import { rngFor } from '../sim/rng';
import { makeExportOffer, refreshExportOffers } from '../sim/exportDeals';
import { EXPORT_MARKETS } from '../sim/content/exports';
import { exportEligible } from '../sim/market';

/** 위스키 제품 하나(아는 품질 60 ±8 · 리뷰 3)를 진열한 v16 캠페인 판 — 참 품질만 인자로 */
function withProduct(trueQuality: number, flavor: Product['flavor'] = {}): { s: GameState; p: Product } {
  const s = newScenarioGame({ scenarioId: 'mvp_kr', tierId: 'micro', loanAmount: 0, seed: 5, rules: 'v16' });
  s.month = 40;
  const p: Product = {
    id: 'P1', name: '싱글 몰트 1', category: 'whisky', ageYears: 3, oakMonths: 36, abv: 0.46, bottleMl: 700, chillFiltered: false, packagingId: 'standard',
    flavor, quality: trueQuality, typicity: 70, style: null, sourcedShare: 0, stockBottles: 400, price: 60_000, unitCost: 20_000,
    createdMonth: 30, lastMonthSold: 30, totalSold: 300,
    qualityKnown: { est: 60, sigma: 8, reviews: 3, month: 39 },
  } as Product;
  s.commerce.products.push(p);
  // 지난달 결산 — 피드 · 판매 신호가 읽는 판매 한 줄(두 상태에서 같다)
  s.history.reports.push({ month: 39, sales: [{ productId: 'P1', name: p.name, bottles: 30, revenue: 1_800_000, demandBottles: 40 }], notes: [], expenses: {} } as never);
  return { s, p };
}
const low = withProduct(40);
const high = withProduct(80);
const moy = calendar(low.s).monthOfYear;

describe('I2 — 같은 공개 정보 · 다른 참 품질이면 화면 읽기 함수의 출력이 같다 (외부 검토 D1)', () => {
  it('판매 화면 가격 비교 `priceOptions`(F5d — 아는 품질로 본다)', () => {
    expect(priceOptions(high.s, high.p, moy)).toEqual(priceOptions(low.s, low.p, moy));
  });
  it('판매 화면 수요 `domesticDemands(knownState(s))` · 제품 투영 `knownView`', () => {
    expect([...domesticDemands(knownState(high.s), moy)]).toEqual([...domesticDemands(knownState(low.s), moy)]);
    expect(knownView(high.s, high.p).quality).toBe(knownView(low.s, low.p).quality);
  });
  // ── 지금 새는 길(목록) — 고치는 PR이 it.fails → it ──
  it('[누수 L1 · D1 — 고침 #364 · MKT #935] 대형 유통 납품 단가 `retailPriceBasis`(원액 B2B 화면 · 정산 같은 함수) — 상한을 참 품질 기준가로 센다', () => {
    expect(retailPriceBasis(high.s, high.p)).toEqual(retailPriceBasis(low.s, low.p));
  });
  it('[누수 L2 — 고침] 할 일 「결품」 `stockoutSoon` — 판매 화면처럼 `domesticDemands(knownState(s))`로 센다', () => {
    // 참 수요는 품질 40이면 약 3병 · 80이면 약 10병(소규모 · 인지도 낮음) — 재고 5병이면 결품 판정이 참 품질로 갈린다
    high.p.stockBottles = low.p.stockBottles = 5;
    expect(stockoutSoon(high.s)).toEqual(stockoutSoon(low.s));
  });
  it('[누수 L3 — 고침 MKT #935 · 커뮤니티 품질] 커뮤니티 피드 `feedFor` — 위스키베이스 점수 밖의 글 분위기 · 비교 글이 참 품질을 읽는다(feed.ts 68 · 283)', () => {
    expect(feedFor(high.s, 3, 40).map((x) => x.text)).toEqual(feedFor(low.s, 3, 40).map((x) => x.text));
  });
  it('[결정 #400] 피드 v4 — 새 글 종류(질문 · 인증 · 품절 · 재입고 · 계절 · 다섯 줄 노트 …)까지 글 전체(채널 · 글쓴이 · 분위기 · 본문 · 댓글)가 참 품질을 읽지 않는다', () => {
    // 여러 시드 · 여러 달(출시 · 품절 · 재입고 · 가격 변동 · 리뷰)을 돌려 새 종류가 고루 나오게 한다. 두 판은 참 품질만 다르다
    const mk = (q: number, seed: number) => {
      const { s } = withProduct(q);
      s.seed = seed;
      s.month = 46;
      s.history.reports = [
        { month: 41, sales: [{ productId: 'P1', name: '싱글 몰트 1', bottles: 30, revenue: 1_800_000, demandBottles: 30 }], notes: [], expenses: {}, events: [] },
        { month: 42, sales: [{ productId: 'P1', name: '싱글 몰트 1', bottles: 40, revenue: 2_400_000, demandBottles: 90 }], notes: [], expenses: {}, events: ['국제 품평회 수상'] },
        { month: 43, sales: [{ productId: 'P1', name: '싱글 몰트 1', bottles: 35, revenue: 2_450_000, demandBottles: 36 }], notes: [], expenses: {}, events: [], reviews: [{ productId: 'P1', scores: [82] }] },
        { month: 44, sales: [{ productId: 'P1', name: '싱글 몰트 1', bottles: 50, revenue: 2_500_000, demandBottles: 52 }], notes: [], expenses: {}, events: [] },
        { month: 45, sales: [{ productId: 'P1', name: '싱글 몰트 1', bottles: 45, revenue: 2_700_000, demandBottles: 120 }], notes: [], expenses: {}, events: [], reviews: [{ productId: 'P1', scores: [80, 85] }] },
      ] as never;
      return s;
    };
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 25; seed++) {
      const a = feedFor(mk(40, seed), 5, 200);
      const b = feedFor(mk(85, seed), 5, 200);
      expect(b).toEqual(a);
      for (const x of a) kinds.add(x.text.match(/^\[[^\]]+\]/)?.[0] ?? x.style);
    }
    expect(kinds.size).toBeGreaterThanOrEqual(5); // 시험이 헛돌지 않게 — 말머리 · 채널이 여럿 나온다
  });
  it('[누수 L7 — 고침 #366 · MKT #935] 피드 잡내 문구 — 위스키베이스 시음 글의 「옅은 {잡내}」가 참 잡내 축(퓨젤 · 자극 등)을 읽는다(feed.ts offNote). #366 수리(MKT #862) 뒤 it', () => {
    // 품질 · 아는 품질 · 향 이름이 같고 잡내 축만 다르다. 가리는 판의 시음 글은 틱이 남긴 리뷰 점수로만 써지므로 지난달 결산에 리뷰를 둔다(MKT 재현 2026-11-24 —
    // 깨끗 「Palate: 여운.」 대 잡내 「Palate: 여운, 옅은 퓨젤(후류취).」). 향 이름 차이는 #366에서 의도된 공개 신호(위 주석)라 시험하지 않는다
    const mk = (flavor: Product['flavor']) => { const { s } = withProduct(60, flavor); (s.history.reports.at(-1) as { reviews?: unknown }).reviews = [{ productId: 'P1', scores: [83, 84] }]; return s; };
    const base = { fresh_fruit: 30 };
    expect(feedFor(mk({ ...base, feinty: 20, harshness: 60 }), 3, 40).map((x) => x.text)).toEqual(feedFor(mk(base), 3, 40).map((x) => x.text));
  });
  it('[누수 L6 — 고침 #376 · MGT #926] 품평회 수상 이벤트 조건 `highQualityProduct` — 가리는 판은 커뮤니티 품질(`communityQuality`)로 72를 본다(참 품질 72↑가 아니다)', () => {
    // 아는 품질 60 ±8은 같고 참 품질만 60 대 80 — 60 ~ 359개월째 300달을 같은 시드로 돌려 「수상」 기록이 뜬 달의 목록이 같아야 한다
    const medals = (q: number) => {
      const out: number[] = [];
      for (let m = 60; m < 360; m++) {
        const { s } = withProduct(q);
        s.month = m;
        const report = { month: m, events: [], notes: [], sales: [], expenses: {} } as never;
        const before = s.events.log.length;
        runEvents(s, report, calendar(s).monthOfYear);
        if (s.events.log.slice(before).some((e) => e.title.includes('수상'))) out.push(m);
      }
      return out;
    };
    expect(medals(80)).toEqual(medals(60));
  });
  it('[누수 L6′ — 고침 #375 · MGT #926] 평론가 판정 문구 — 가리는 판은 `criticVerdict` 문구에 품질 숫자를 쓰지 않는다(판정 말만)', () => {
    // 판정(극찬 · 무난 · 혹평)은 문턱 신호라 빼고 **숫자만** 본다 — 두 품질 모두 「무난」 구간(murray_visit 문턱 rave 80 · pan 62)
    const effect = { type: 'criticVerdict', rave: 80, pan: 62, raveEffects: [], panEffects: [], mildEffects: [] } as const;
    const say = (q: number) => { const { s } = withProduct(q); return applyEffects(s, [effect as never], rngFor(s.seed, s.month, 'event:test'), '평론가').join(' '); };
    expect(say(65)).toContain('무난한 평가');
    expect(say(75)).toContain('무난한 평가');
    expect(say(75)).toEqual(say(65));
  });
  // L8: 두 판의 시장 · 수출 자격(숙성 규정)은 같다 — 참 품질만 다르다
  const JP = EXPORT_MARKETS.JP;
  it('L8 전제: 시험 제품은 일본 시장 수출 자격이 있다(자격이 없으면 아래 두 시험이 헛돈다)', () => {
    expect(exportEligible(low.p, JP)).toBe(true);
  });
  it.fails('[누수 L8a — MKT 수출 열 때] 수입사 제안 매입가 비율 `makeExportOffer(...).priceFactor` — 참 품질 최댓값으로 정한다(exportDeals.ts 31)', () => {
    const a = withProduct(55), b = withProduct(85);
    const offer = (s: GameState) => makeExportOffer(s, 'JP', rngFor(s.seed, s.month, 'l8a')).priceFactor;
    expect(offer(b.s)).toBe(offer(a.s));
  });
  it.fails('[누수 L8b — MKT 수출 열 때] 수입사 제안이 오는 달 `refreshExportOffers` — 참 품질 70↑ 제품이 있으면 확률 ×1.5(exportDeals.ts 56)', () => {
    const months = (q: number) => {
      const { s } = withProduct(q);
      const out: number[] = [];
      for (let m = 40; m < 340; m++) {
        s.month = m;
        s.commerce.exportOffers = [];
        refreshExportOffers(s);
        if (s.commerce.exportOffers.some((o) => o.marketId === 'JP')) out.push(m);
      }
      return out;
    };
    expect(months(75)).toEqual(months(65));
  });
});

// ── B3(1단계 통합 목록 · 2026-12-07) — 2026-12 화면 읽기 함수가 I2에 드는지: 「다 팔 값」 카드 · 표기 하락 셈 · 안 팔리는 재고 · 「이번 달 할 일」 전체 ──
describe('I2 — 2026-12에 더한 화면 읽기 함수도 참 품질을 읽지 않는다 (B3)', () => {
  /** 위 `withProduct`에 더 싼 같은 범주 제품 하나 + 0병 석 달 결산([결정 #455] 조건)을 더한 판 — 참 품질만 인자로 */
  const stuck = (q: number) => {
    const { s, p } = withProduct(q);
    p.price = 150_000; p.stockBottles = 600; // 기준가보다 한참 높은 손 값 · 재고 넉넉 → 「내릴 값」 · 까닭 ②
    const cheap = { ...p, id: 'P2', name: '싱글 몰트 2', price: 45_000, quality: q - 5, stockBottles: 300, qualityKnown: { est: 58, sigma: 8, reviews: 3, month: 39 } } as Product;
    s.commerce.products.push(cheap);
    s.history.reports.length = 0;
    for (const m of [37, 38, 39]) s.history.reports.push({ month: m, sales: [{ productId: 'P1', name: p.name, bottles: 0, revenue: 0, demandBottles: 0 }, { productId: 'P2', name: cheap.name, bottles: 20, revenue: 900_000, demandBottles: 25 }],
      saleEvents: [{ productId: 'P2', channel: 'domestic', bottles: 20, revenue: 900_000 }], notes: [], expenses: {}, production: [] } as never);
    return { s, p };
  };
  it('전제: 시험 판에서 「안 팔리는 재고」가 실제로 잡히고 까닭이 하나 이상 나온다(헛도는 시험 방지)', () => {
    const u = unsoldStock(stuck(40).s);
    expect(u.map((x) => x.p.id)).toEqual(['P1']);
    expect(u[0]!.reasons.length).toBeGreaterThan(0);
    // 참 상태로 세면 두 판이 갈린다 — 아래 시험들이 「같다」고 나오는 것이 참 품질이 셈에 안 닿아서가 아님을 보인다
    expect([...domesticDemands(stuck(80).s, moy)]).not.toEqual([...domesticDemands(stuck(40).s, moy)]);
  });
  it('[결정 #455] 안 팔리는 재고 `unsoldStock` — 달 수 · 까닭 문구(기준가 · 「내릴 값」 · 수요 어림)', () => {
    const f = (q: number) => unsoldStock(stuck(q).s).map((x) => ({ id: x.p.id, months: x.months, reasons: x.reasons }));
    expect(f(80)).toEqual(f(40));
  });
  it('[결정 #447] 판매 카드 「다 팔 값」 `sellThroughView` — 12 · 24개월', () => {
    const f = (q: number, months: number) => { const { s, p } = stuck(q); return sellThroughView(s, knownState(s), p, moy, months); };
    expect(f(40, 12)).not.toBeNull();
    for (const months of [6, 12, 24]) expect(f(80, months)).toEqual(f(40, months));
  });
  it('[결정 #451] 표기 하락 셈 `labelShift` — 수요 전후 · 기준가 전후', () => {
    const f = (q: number) => { const { s, p } = stuck(q); return labelShift(knownState(s), p, moy, { ageYears: 1, oakMonths: 20 }); };
    expect(f(40)).not.toBeNull();
    expect(f(80)).toEqual(f(40));
  });
  it('「이번 달 할 일」 전체 `monthTodos` — id · 문구 · 단계가 같다(할 일이 하나라도 참 품질을 읽으면 여기서 갈린다)', () => {
    const f = (q: number) => monthTodos(stuck(q).s).map((t) => ({ id: t.id, level: t.level, text: t.text, action: t.action }));
    expect(f(40).some((t) => t.id.startsWith('unsold'))).toBe(true);
    expect(f(80)).toEqual(f(40));
  });
});

// ── B3 — 사람 판 세이브에서: 가려진 제품의 참 품질 · 참 향미만 흔들어도 화면 읽기가 같다 ──
// 위 시험은 손으로 지은 판이라 할 일 몇 종류만 지난다. 사람 판 네 세이브(10차 70 · 153개월 · 11차 72 · 163개월)는 재고 적체 · 자동 납품 부족 · 통 입찰 · 핸드필이 실제로 있는 상태다(할 일 35종 가운데 17종이 뜬다 · 2026-12-07).
// 흔드는 것: `qualityKnown`이 있는 제품(= 화면이 추정으로 보는 제품)의 `quality` ±12 · `hex` 삭제 없이 그대로. 통 · 탱크 원액은 건드리지 않는다(원액 평가액은 참 품질 합계 A — #167).
describe('I2 — 사람 판 세이브: 가려진 제품의 참 품질을 흔들어도 「이번 달 할 일」 · 「다 팔 값」 · 안 팔리는 재고가 같다 (B3)', () => {
  const SAVES = [
    'docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json', 'docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json',
    'docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json',
  ];
  const load = (f: string, shift: number): GameState => {
    const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(r.error);
    for (const p of r.save.commerce.products) if (p.qualityKnown) p.quality = Math.max(1, Math.min(99, p.quality + shift));
    return r.save;
  };
  const view = (s: GameState) => {
    const ks = knownState(s); const m = calendar(s).monthOfYear;
    return {
      todos: monthTodos(s).map((t) => ({ id: t.id, level: t.level, text: t.text, action: t.action })),
      unsold: unsoldStock(s).map((x) => ({ id: x.p.id, months: x.months, reasons: x.reasons })),
      cards: s.commerce.products.map((p) => [p.id, sellThroughView(s, ks, p, m), priceOptions(s, p, m)]),
      demand: [...domesticDemands(ks, m)],
    };
  };
  for (const f of SAVES) it(f.split('/').slice(-2).join('/').replace(/distillery-mvp-standard-|-\d{12}\.json/g, ''), () => {
    const lo = load(f, -12), hi = load(f, +12);
    // 헛돌지 않게: 가려진 제품이 있고, 참 상태로 세면 두 판의 수요가 갈린다
    expect(lo.commerce.products.some((p) => p.qualityKnown)).toBe(true);
    expect([...domesticDemands(hi, calendar(hi).monthOfYear)]).not.toEqual([...domesticDemands(lo, calendar(lo).monthOfYear)]);
    expect(view(hi)).toEqual(view(lo));
  });
});
