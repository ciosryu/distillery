// [결정 #537] 「원액 수지」 화면 수리 (MKT · PROD 합의 — docs/playtest/final/owner-1/mkt.md §3 A1 · A2).
// 오너 최종 시험 1판: 자동 납품 13개 제품이 5년 차부터 통 유입(생산)보다 원액을 많이 가져가 2 ~ 4년 통이 0이 됐는데,
// 그것을 말하는 줄이 없었다(첫 경고는 59 · 68개월). 셈은 화면 전용 — 상태를 바꾸지 않는다(sim 출력 · 세이브 그대로).
// - 사용 쪽(MKT): 자동 납품을 켠 제품의 판매 평균(`salesEma` — 결산에서 보이는 값) × 병 LPA. `productMonthlyPace`는 쓰지 않는다 —
//   품절 제품은 「혼자 팔 때 수요」라 과대하다(오너 판 「3년」 목표 938병 · 판매 평균 월 7병). 품절 제품은 「다시 채우면」(자동 납품 목표 재고)으로 따로 보인다.
//   방문객 뉴메이크 소포장(tourism.ts)도 탱크 몰트 · 그레인을 쓴다(오너 판 85개월 상한 약 2,590 LPA — 자동 납품 뉴본 2,066 LPA보다 컸다).
// - 통 · 생산 쪽(PROD): `maltCaskOutlook` · `lpaToCasks`(economics.ts)
import { autoRestockTarget, blendedRestock, lpaToCasks, maltCaskOutlook, newmakeRestock } from '../sim/economics';
import { orderPlan } from '../sim/production';
import { rulesVersionOf } from '../sim/rules';
import { GIFT_SHOP } from '../sim/content/market';
import { NEW_MAKE_BOTTLE, visitorTiers } from '../sim/tourism';
import { knownView, type GameState, type Product } from '../sim';

/** 한 제품의 원액 사용(LPA) — `monthly`는 매달(판매 평균), `refill`은 품절 제품을 다시 채울 때 한 번에(자동 납품 목표 재고) */
export interface SpiritUse {
  malt: number;
  grain: number;
  /** 탱크 원액(통입 전)을 쓰는가 — 뉴본 */
  tank: boolean;
  /** 품절이라 판매 평균 대신 「다시 채우면」 양인가 */
  refill: boolean;
}

const bottleLpa = (p: Pick<Product, 'bottleMl' | 'abv'>) => (p.bottleMl / 1000) * p.abv;

/** 레시피 id들의 몰트 몫(0 ~ 1) — 레시피 주종으로. 모르면 null */
function maltShareOf(s: GameState, mix: readonly { recipeId: string; share: number }[]): number | null {
  let malt = 0;
  let known = 0;
  for (const x of mix) {
    const k = s.production.recipes.find((r) => r.id === x.recipeId)?.kind;
    if (k === 'malt') { malt += x.share; known += x.share; } else if (k === 'grain') known += x.share;
  }
  return known > 0 ? malt / known : null;
}

/**
 * 자동 납품을 켠 위스키 · 블렌디드 · 뉴본 제품이 쓰는 몰트 · 그레인(LPA). 자동 납품이 꺼졌거나 소주 등이면 null.
 * 재고가 있으면 매달 판매 평균만큼, 품절이면 자동 납품 목표 재고만큼(한 번에). `ks`는 아는 품질 상태(목표 재고의 수요 셈 — F5d)
 */
export function productSpiritUse(s: GameState, ks: GameState, p: Product): SpiritUse | null {
  if (!p.autoRestock || p.dutyFreeOnly || rulesVersionOf(s) === 'legacy-v15') return null;
  let maltShare: number | null;
  let tank = false;
  if (p.category === 'whisky') maltShare = 1;
  else if (p.category === 'grain_whisky') maltShare = 0;
  else if (blendedRestock(p, s)) maltShare = maltShareOf(s, p.restockMix!);
  else if (newmakeRestock(p, s)) { maltShare = maltShareOf(s, p.recipeIds!.map((recipeId) => ({ recipeId, share: 1 }))); tank = true; }
  else return null;
  if (maltShare == null) return null;
  const refill = p.stockBottles <= 0;
  const bottles = refill ? autoRestockTarget(ks, knownView(s, p)) : (p.salesEma ?? 0);
  const lpa = bottles * bottleLpa(p);
  return { malt: lpa * maltShare, grain: lpa * (1 - maltShare), tank, refill };
}

/** 방문객 뉴메이크 소포장이 매달 쓰는 탱크 몰트 · 그레인(LPA) 어림 — 지난달 방문객 × 구매율(기프트 샵이면 높다) × 병당 LPA. 몰트 몫은 지금 탱크(없으면 생산 지시)의 몰트 비율 */
export function visitorNewmakeUse(s: GameState): { malt: number; grain: number } {
  const tiers = visitorTiers(s);
  const visitors = s.history.reports.at(-1)?.visitors ?? 0;
  if (!tiers.length || visitors <= 0) return { malt: 0, grain: 0 };
  const rate = tiers.some((t) => t.id === GIFT_SHOP.id) ? GIFT_SHOP.newMakeBuyRate : NEW_MAKE_BOTTLE.buyRate;
  const lpa = Math.floor(visitors * rate) * NEW_MAKE_BOTTLE.lpa;
  const lots = s.inventory.lots.filter((l) => l.kind === 'malt' || l.kind === 'grain');
  const sum = (k: 'malt' | 'grain') => lots.filter((l) => l.kind === k).reduce((t, l) => t + l.volumeL * l.abv, 0);
  let share: number;
  if (sum('malt') + sum('grain') > 0) share = sum('malt') / (sum('malt') + sum('grain'));
  else {
    const plan = orderPlan(s, { steady: true }).filter((x) => x.feasible > 0 && (x.kind === 'malt' || x.kind === 'grain'));
    if (!plan.length) return { malt: 0, grain: 0 }; // 탱크도 지시도 없으면 방문객이 살 뉴메이크가 없다
    share = plan.filter((x) => x.kind === 'malt').reduce((t, x) => t + x.feasible, 0) / plan.reduce((t, x) => t + x.feasible, 0);
  }
  return { malt: lpa * share, grain: lpa * (1 - share) };
}

/** 할 일 「몰트 통」 한 줄의 재료 — 매달 쓰는 몰트(자동 납품 판매 평균 + 방문객 뉴메이크) > 몰트 생산일 때만. 품절 제품의 「다시 채우면」 양은 매달 사용에 넣지 않는다 */
export interface MaltBudget {
  /** 12개월 넘은 자가 몰트 통(예비 빼고) · 예비 통 수 */
  over12: number;
  reserved: number;
  /** 매달 쓰는 몰트 · 생산(통 몫) */
  useCasks: number;
  prodCasks: number;
  /** 12개월 넘은 통(예비 빼고)이 바닥나는 어림 개월 — 통 수 ÷ (사용 − 몰트 지시, 통 몫). 이미 0이면 0 */
  monthsLeft: number;
  /** 방문객 뉴메이크가 사용에 들었는가(문구에 이름을 붙인다) */
  visitors: boolean;
}

export function maltBudget(s: GameState, ks: GameState): MaltBudget | null {
  if (!s.scenario || rulesVersionOf(s) === 'legacy-v15') return null;
  let use = 0;
  let any = false;
  for (const p of s.commerce.products) {
    const u = productSpiritUse(s, ks, p);
    if (!u || u.malt <= 0) continue;
    any = true;
    if (!u.refill) use += u.malt;
  }
  if (!any) return null; // 몰트를 쓰는 자동 납품이 없으면 이 줄의 일이 아니다
  const vis = visitorNewmakeUse(s).malt;
  use += vis;
  const o = maltCaskOutlook(s); // PROD: over12는 예비를 포함한 수 — 자동 납품이 쓸 수 있는 통은 over12 − reserved
  const useCasks = lpaToCasks(use);
  if (!(useCasks > o.prodCasksPerMonth)) return null; // 생산 ≥ 사용이면 「바닥」이 없다(PROD 권고 — 띄우지 않는다)
  const free = Math.max(0, o.over12 - o.reserved);
  return {
    over12: free, reserved: o.reserved, useCasks, prodCasks: o.prodCasksPerMonth,
    monthsLeft: free / (useCasks - o.prodCasksPerMonth), visitors: vis > 0,
  };
}

/** 통 몫 표기(단위 「통」 포함) — 0.1 미만은 「0.1통 미만」, 10 미만은 소수 한 자리, 그 위는 정수 */
export const casksText = (n: number): string => (n < 0.1 ? '0.1통 미만' : n < 10 ? `${(Math.round(n * 10) / 10).toFixed(1)}통` : `${Math.round(n)}통`);

/** 12개월 넘은 통이 매달 사용의 이 개월치보다 적으면 「바로 가져간다」로 쓴다(화면 문구 — `[튜닝]` 아님) */
export const LOW_STOCK_MONTHS = 3;

/** 할 일 한 줄 문구 — PROD · MKT 합의 꼴 */
export function maltBudgetText(b: MaltBudget): string {
  const head = `몰트 통: 12개월 넘은 통 ${b.over12}개(예비 ${b.reserved}개 빼고)`;
  const flow = `자동 납품${b.visitors ? ' · 방문객 뉴메이크' : ''}가 매달 약 ${casksText(b.useCasks)} 몫을 쓰고 몰트 지시는 ${casksText(b.prodCasks)} 몫`;
  // 12개월 넘은 통이 매달 쓰는 양의 3개월치보다 적으면 「바닥까지 n개월」이 아니라 「바로 가져간다」 — 오너 2판 164개월: 3통 · 사용 2.9 · 지시 2.8통이면 「23개월 뒤」로 읽혀 늦다
  const thin = b.over12 < b.useCasks * LOW_STOCK_MONTHS;
  const end = b.over12 <= 0 ? '12개월이 되는 통을 바로 가져간다 — 2 ~ 4년 통이 쌓이지 않는다'
    : thin ? `12개월 넘은 통이 사용 약 ${Math.max(1, Math.round(b.over12 / b.useCasks))}개월치뿐 — 12개월이 되는 통을 바로 가져가 2 ~ 4년 통이 쌓이지 않는다`
    : `약 ${Math.max(1, Math.round(b.monthsLeft))}개월 뒤 바닥`;
  return `${head} — ${flow} → ${end}. 자동 납품 개월(판매 탭)을 줄이거나 몰트 지시를 늘린다`;
}

/** 판매 탭 자동 납품 줄 — 이 제품이 가져가는 몰트 · 그레인(통 몫). 몰트를 쓰면 몰트 생산 몫을 함께 */
export function productUseText(s: GameState, ks: GameState, p: Product): string | null {
  const u = productSpiritUse(s, ks, p);
  if (!u || u.malt + u.grain <= 0) return null;
  const parts = [u.malt > 0 ? `${u.tank ? '탱크 ' : ''}몰트 약 ${casksText(lpaToCasks(u.malt))}` : '', u.grain > 0 ? `${u.tank ? '탱크 ' : ''}그레인 약 ${casksText(lpaToCasks(u.grain))}` : ''].filter(Boolean).join(' · ');
  const prod = u.malt > 0 ? ` (몰트 지시 월 ${casksText(maltCaskOutlook(s).prodCasksPerMonth)})` : '';
  return u.refill ? `품절 — 다시 채우면 ${parts} 몫을 한 번에${prod}` : `한 달에 ${parts} 몫을 가져간다${prod}`;
}
