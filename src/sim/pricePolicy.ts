// 자동 가격 3정책 (AUTO-PRICE-3) — 결정 #291 · #288 · REQ-MKT-9 (docs/design/mkt-stage-t.md 「AUTO-PRICE-3」 · architecture.md §10.9)
// MKT 몫 = 정책마다 "이번 달 이 제품의 값"을 정하는 순수 함수. 그릇(Product.pricePolicy)·명령(setPricePolicy)·틱 연결·형제 공유 스냅샷(S6)·
// 사유 기록 저장(priceLog)은 ARCH 엔진 몫이다 — 엔진은 판매 전 진열 스냅샷 s로 decidePolicyPrice를 부르고, 돌려받은 값·배수·사유를 적용한다.
//   A 현금회전(turnover) = 지금 자동 가격 #200 그대로(이번 달 진열 공헌 최대 — bestAutoPrice)
//   B 이익 극대화(profit) = 다기간 공헌 최대(지평 h = 3개월) + 한 달 한 단계 가드(기준 = lastFactor)
//   C 프리미엄 유지(premium) = 목표 배수 유지(기본 n = 1.3), 분기 경계에서만 맞춘다. 적체면 분기에 한 단계 내림, 판매 0이 3개월이면 하한을 낮춘다
//   D 원액 소화(drain, [결정 #441]) = 공급(병 재고 + 표기에 맞는 통 원액, 같은 원액을 쓰는 제품 수로 나눔)이 기간 H(기본 12개월)에 팔리는 값 + 한 달 한 단계 가드
// 모든 배수는 기준가(currentSuggested — 권장가 식 그대로) 대비 한 가지 뜻이다(PROD AP3-PROD-1, P-PROD-53). 값은 100원 단위로 반올림한다(#200과 같다)
import { AUTO_PRICE_FACTORS, autoRestockCeiling, autoRestockFloor, autoRestockSources, autoRestockVesselNeed, bestAutoPrice, blendedLimit, blendedRestock, currentSuggested, newmakeRestock, recipeFilter, RESTOCK_KIND, whiskyRange } from './economics';
import { isWhiskyCategory } from './blending';
import { vesselMaterial } from './maturation';
import { bottleMargin, knownState, priceOptions, SELL_THROUGH_MONTHS, sellOutPrice, STOCKOUT_LOOKBACK_MONTHS } from './market';
import { outboundLogistics } from './sites';
import { DEFAULT_POLICY_N, defaultPolicyPrice } from './content/market';
import type { GameState, Product } from './types';

export type PriceMode = 'turnover' | 'profit' | 'premium' | 'drain';

/** 정책 그릇의 값(ARCH §10.9 ① (b) 안과 같은 모양 — 코어 타입이 들어오면 그쪽을 쓴다) */
export interface PolicySpec {
  mode: PriceMode;
  /** C의 목표 배수(기준가 대비). 없으면 n */
  target?: number;
  /** 범위(기준가 배수) — 없으면 [0.6, 2](지금 자동 가격 후보 범위) */
  min?: number;
  max?: number;
  /** 정책이 마지막으로 정한 배수 — 가드 기준(재고 보충으로 값이 기준가로 돌아간 달에도 흔들리지 않게, MKT 0a182d1) */
  lastFactor?: number;
  /** D의 기간(개월) — 없으면 PRICE_POLICY.drainHorizon */
  horizon?: number;
}

/** 정책 결정 — price가 null이면 값을 바꾸지 않는다(why에 이유) */
export interface PolicyDecision {
  price: number | null;
  /** 고른 값의 기준가 배수 — 엔진이 lastFactor로 저장한다(값을 안 바꾸면 null) */
  factor: number | null;
  /** 사유 한 줄(priceLog) */
  why: string;
}

/** 손잡이 — 모두 `[튜닝]`(결정 #291: 구조만 확정, 수치는 단계 T) */
export const PRICE_POLICY = {
  /** 세 정책 공통 시작 배수 = C 기본 목표(P-PROD-53) — 한 곳(content/market.ts DEFAULT_POLICY_N) */
  n: DEFAULT_POLICY_N,
  /** B 지평(개월) — 2차 측정에서 3이 가장 고르다(6은 현금 부족에서, 12는 거의 모든 조건에서 무너짐) */
  profitHorizon: 3,
  /** `[튜닝]` [결정 #441] ②-1 B 목표 고르기 — 최대 이익의 이 몫 안에 드는 후보 중 지금 값에 가장 가까운 것(지그재그 줄이기) */
  profitNearShare: 0.95,
  /** `[튜닝]` [결정 #441] ②-3 B는 이 제품의 지평 판매(병)를 지금 값 대비 이 몫 아래로 줄이는 후보를 고르지 않는다(형제 몫 때문에 이 제품을 굶기지 않게 — 10차 소주 277 → 21병) */
  profitOwnSalesFloor: 0.7,
  /** 한 단계(배수) */
  step: 0.1,
  /** 범위 기본값 */
  min: 0.6,
  max: 2,
  /** C: 적체 판정(재고 ÷ 판매 EMA, 개월) · 하한(목표 배수의 비율) · 판매 0 고착 */
  premiumOverstockMonths: 9,
  premiumFloor: 0.9,
  premiumStuckFloor: 0.8,
  premiumStuckMonths: 3,
  /** `[튜닝]` D: 기간 고르기 · 기본(12 — 6은 원액이 계속 들어오는 소주에서 너무 높게 나와 흔들린다, mkt-pricing-postrun §6.7) · 범위(D만 상한 ×4 — 원액이 없을 때 ×2 위로 가는 것이 D의 뜻, 153 세이브 시그니처 블랜드 ×3.62) */
  drainHorizons: [6, 12, 24, 36] as readonly number[],
  drainHorizon: 12,
  /** `[튜닝]` [결정 #464] 「들어올 원액」 — 탱크 원액 제품의 생산 흐름을 보는 달 수(이 기간 생산이 0이면 세지 않는다) · 「탱크에 남는 몫」을 보는 달 수(`[잠정]` — 통입은 몇 달에 한 번 몰아서 한다) */
  inflowMonths: 3,
  inflowShareMonths: 12,
  drainMin: 0.6,
  drainMax: 4, // `[튜닝]` D 상한(기준가 배수) — 코어 POLICY_FACTOR_LIMITS(0.6 ~ 2)와 따로 둔다(ARCH (나) 안)
  /**
   * [결정 #502] 측정용 스위치(P-MKT-66 (가)) — 「들어올 어린 통」을 무엇으로 나누나. **기본 'h' = 지금 방식**(기간 H 안에 범위에 드는 진열 제품 수) · 'future' = 상한이
   * 그 통 개월 이상인(앞으로 쓸 수 있는) 진열 제품 수. 규칙 · 수치가 아니다 — 실험 실행에서 덮을 때만 바뀐다(`scripts/experiments/mktKnobs.ts` `YOUNG_SPLIT=future`) ·
   * 화면에서 고를 수 없고 세이브에 적지 않는다. 'h'면 셈이 바이트 같다(`youngSplit.test.ts`)
   */
  youngSplit: 'h' as 'h' | 'future',
} as const;

/** 정책별 가드(공통 가드 장치의 값 — ARCH §10.9 ⑥3): A 없음(#200 그대로) · B 한 달 한 단계 · C는 분기 한 단계(내림만, premiumTarget 안에서) */
export const POLICY_GUARD: Record<PriceMode, { step: number; period: 'month' | 'quarter' } | null> = {
  turnover: null,
  profit: { step: PRICE_POLICY.step, period: 'month' },
  premium: { step: PRICE_POLICY.step, period: 'quarter' },
  drain: { step: PRICE_POLICY.step, period: 'month' },
};

const round100 = (v: number) => Math.max(100, Math.round(v / 100) * 100);
const fx = (f: number) => `×${f.toFixed(2)}`;
/** 재고 개월 — 판매 EMA가 아직 없으면 0(적체 아님). retail.overhangFactor와 같은 잣대 */
export const stockMonths = (p: Pick<Product, 'stockBottles' | 'salesEma'>) => (p.salesEma == null ? 0 : p.stockBottles / Math.max(1, p.salesEma));
/** 병당 공헌 > 0 */
const profitable = (s: GameState, p: Product, price: number) => bottleMargin({ ...p, price }, outboundLogistics(s)).perBottle > 0;
/** 최근 국내 판매가 0인 달이 몇 달 이어졌나(지난 결산부터 거꾸로, 최대 limit) */
export function zeroSalesRun(s: GameState, productId: string, limit = 12): number {
  let n = 0;
  for (const r of [...s.history.reports].reverse().slice(0, limit)) {
    const sold = r.sales.filter((x) => x.productId === productId).reduce((t, x) => t + x.bottles, 0);
    if (sold > 0) break;
    n++;
  }
  return n;
}

/**
 * [결정 #441] D의 「맞는 원액」(병) — 자동 납품이 이 제품에 쓸 수 있는 원액(`autoRestockSources` — 표기 · 레시피 · 스타일이 맞는 통 · 탱크, 자동 납품을 켜지 않아도)을 병으로 바꾼 값.
 * **같은 원액을 쓸 수 있는 다른 진열 제품이 있으면 그 수로 나눈다**(겹쳐 세지 않게 — 단순한 안, PROD 자동 납품 우선순위와 맞추는 것은 뒤). 「진열 제품」 = 재고가 있거나
 * 최근 6개월(`STOCKOUT_LOOKBACK_MONTHS` — T8과 같은 잣대) 안에 판 제품 · 면세 전용 제외. 원액 양은 보이는 값이라 품질을 읽지 않는다(I2)
 *
 * [P-MKT-57 · 결정 #444 ①] **기간 H 안에 이 제품의 통 범위 상한(`autoRestockCeiling`)을 넘을 통은 넘기 전 개월만큼만 센다** — 몫 = min(1, (상한 − 통 개월 + 1) ÷ H).
 * 상한을 넘은 통은 이 제품이 더는 쓸 수 없다(더 높은 연수 제품의 원액이 되거나 남는다). 11차 「더 퍼스트」(12 ~ 24개월)는 23개월 통까지 12개월 공급으로 셌다.
 * 상한이 없는 제품(소주 용기 · 뉴본 탱크 · 상한을 두지 않은 위스키)은 그대로다
 *
 * [결정 #464 · P-MKT-65 · R7] **「기간 안에 들어올 원액」도 센다** — 지금 맞는 원액만 세면 계속 만드는 제품은 늘 「빠듯 → 올려라」가 된다(11차 72: 길잡이를 따르면 20달 −17%).
 *  - **통 · 용기 원액**(위스키 · 블렌디드 · 옹기/오크에서 쉰 소주): 지금은 하한보다 어리지만 기간 안에 범위에 들어올 통. 몫 = 범위 안에 있는 개월 ÷ H
 *    (들어오는 달 = 하한 − 통 개월 · 나가는 달 = 상한 − 통 개월 + 1 — 지금 맞는 통의 P-MKT-57 몫과 한 식). 레시피 · 피니시 · 통 종류 · 아는 품질 하한 · 띠 정책은
 *    `autoRestockSources`가 그대로 거른다(개월만 H − 1달 앞으로 돌린 판에서 다시 부른다 — 거름을 여기 베끼지 않는다). 띠 정책은 그때의 띠로 본다. 줄어들 양(천사의 몫)은 빼지 않는다
 *  - **탱크 원액**(탱크 소주 · 진 · 백주 · 뉴본): 최근 `inflowMonths`(3)달 생산 흐름(LPA ÷ 3) × **탱크에 남는 몫** × H. 탱크에 남는 몫 = 1 − (최근 `inflowShareMonths`(12)달 안에
 *    통 · 용기에 담긴 같은 레시피 원액 ÷ 같은 기간 생산) — 몰트는 거의 다 통으로 가므로 뉴본에 생산을 통째로 세면 반대로 값을 너무 내린다. **최근 3달 생산이 0이면 세지 않는다**
 *    (생산을 끊은 제품). 원액 계약 납품 · 현물 판매로 나갈 몫은 빼지 않는다
 * 나눔은 그대로 — 같은 통(지금 맞든 곧 들어오든) · 같은 레시피 흐름을 쓰는 진열 제품 수로 나눈다. 공개 값(개월 · 양 · 생산 기록)만 읽는다(I2). H = 1이면 들어올 통은 없다
 */
export function matchingCaskBottles(s: GameState, p: Product, horizon: number): number {
  const perBottle = p.abv * (p.bottleMl / 1000);
  if (perBottle <= 0) return 0;
  const h = Math.max(1, horizon);
  const aged = h > 1 ? agedVessels(s, h - 1) : null;
  const mine = supplySources(s, aged, p, h);
  const flow = tankFlowOf(s, p);
  if (!mine.length && !flow) return 0;
  const sold = new Set(s.history.reports.slice(-STOCKOUT_LOOKBACK_MONTHS).flatMap((r) => r.sales.filter((x) => x.bottles > 0).map((x) => x.productId)));
  const users = new Map<string, number>();
  const flowUsers = new Map<string, number>();
  for (const x of s.commerce.products) {
    if (x.id === p.id || x.dutyFreeOnly || (x.stockBottles <= 0 && !sold.has(x.id))) continue;
    for (const y of supplySources(s, aged, x, h)) users.set(y.key, (users.get(y.key) ?? 0) + 1);
    if (flow) for (const r of tankFlowOf(s, x)?.keys() ?? []) flowUsers.set(r, (flowUsers.get(r) ?? 0) + 1);
  }
  // [결정 #502] 측정용 — 'future'면 들어올 어린 통만 「앞으로 쓸 수 있는 진열 제품 수」로 나눈다(지금 맞는 원액 · 탱크 흐름은 그대로). 'h'(기본)면 이 블록은 아무것도 하지 않는다
  const later = PRICE_POLICY.youngSplit === 'future' && mine.some((x) => x.young) ? new Map<string, number>() : null;
  if (later) {
    for (const x of s.commerce.products) {
      if (x.id === p.id || x.dutyFreeOnly || (x.stockBottles <= 0 && !sold.has(x.id))) continue;
      for (const k of laterKeys(s, x)) later.set(k, (later.get(k) ?? 0) + 1);
    }
  }
  const part = (x: (typeof mine)[number]) => (x.lpa * x.share) / (1 + ((later && x.young ? later : users).get(x.key) ?? 0));
  // [결정 #482 `[잠정]`] 블렌디드(비율 길)는 자동 납품과 같게 가장 모자란 레시피에 맞춘다 — 셈은 PROD `blendedLimit` 하나(autoRestockPlan · restockableNow와 같이 씀 · 목표 상한 없음).
  // 레시피 하나라도 원액이 없으면 0병(대리 판 ② · 11차 163 「김포 블랜디드」: 그레인 통만 1,107병으로 셌는데 자동 납품은 몰트 통이 없어 0병). 갈라짐 막는 시험 `blendedSupply.test.ts`
  const total = mine.reduce((t, x) => t + part(x), 0);
  const byRecipe = new Map<string, number>();
  if (blendedRestock(p, s)) for (const x of mine) if (x.recipeId) byRecipe.set(x.recipeId, (byRecipe.get(x.recipeId) ?? 0) + part(x));
  const limit = blendedRestock(p, s) ? blendedLimit(p.restockMix!, byRecipe) : Infinity; // 몫 > 0인 레시피가 없으면 Infinity — 그때는 합 그대로
  const now = Number.isFinite(limit) ? limit : total;
  const incoming = flow ? [...flow].reduce((t, [r, perMonth]) => t + (perMonth * h) / (1 + (flowUsers.get(r) ?? 0)), 0) : 0;
  return Math.floor((now + incoming) / perBottle);
}

/** [결정 #464] 통 · 용기 원액의 개월만 k달 앞으로 돌린 판(나무 통은 목재 개월 · 옹기는 쉰 개월 — 숙성 단계와 같은 쪽) — 양 · 도수 · 맛은 그대로 둔다 */
function agedVessels(s: GameState, k: number): GameState {
  return { ...s, inventory: { ...s.inventory, casks: s.inventory.casks.map((c) => (!c.contents ? c
    : { ...c, contents: vesselMaterial(c) === 'wood' ? { ...c.contents, oakMonths: c.contents.oakMonths + k } : { ...c.contents, restMonths: (c.contents.restMonths ?? 0) + k } })) } };
}

/**
 * 이 제품의 공급 원액 — 지금 맞는 원액(`autoRestockSources` · 상한을 넘을 통은 P-MKT-57 몫) + [결정 #464] 기간 안에 범위에 들어올 통 · 용기(`aged` = H − 1달 뒤의 판).
 * `share` = 기간 H 중 범위 안에 있는 개월의 몫
 */
const srcKey = (y: { comp: { source: string; id: string } }) => `${y.comp.source}:${y.comp.id}`;
type SupplySource = { key: string; lpa: number; share: number; recipeId?: string; young?: true };
function supplySources(s: GameState, aged: GameState | null, x: Product, h: number): SupplySource[] {
  const key = srcKey;
  const ceil = autoRestockCeiling(s, x);
  const out: SupplySource[] = autoRestockSources(s, x).map((y) => ({ key: key(y), lpa: y.lot.volumeL * y.lot.abv, recipeId: y.lot.recipeId,
    share: y.comp.source === 'cask' && Number.isFinite(ceil) ? Math.max(0, Math.min(1, (ceil - y.lot.oakMonths + 1) / h)) : 1 }));
  if (!aged || newmakeRestock(x, s)) return out;
  // 하한 — 위스키 · 블렌디드는 통 하한(목재 개월), 용기에서 쉰 소주는 그 용기의 개월. 탱크 원액 제품은 들어올 통이 없다(생산 흐름 — `tankFlowOf`)
  const whisky = blendedRestock(x, s) || (!!RESTOCK_KIND[x.category] && isWhiskyCategory(x.category));
  const vn = whisky ? null : autoRestockVesselNeed(s, x);
  if (!whisky && !vn) return out;
  const floor = vn ? vn.months : autoRestockFloor(s, x);
  const range = whiskyRange(s, x);
  const open = range?.maxMonths != null ? { ...x, autoRestockSource: { ...range, maxMonths: undefined } } : x; // 상한은 아래 몫으로 센다(돌린 판에서는 이미 넘었을 수 있다)
  const have = new Set(out.map((y) => y.key));
  for (const y of autoRestockSources(aged, open)) {
    if (y.comp.source !== 'cask' || have.has(key(y))) continue;
    const months = (vn?.vessel === 'onggi' ? y.lot.restMonths ?? 0 : y.lot.oakMonths) - (h - 1); // 지금 개월
    const enter = floor - months;
    if (enter <= 0) continue; // 개월은 지금도 맞는데 다른 거름(띠 정책 · 품질 하한)에 걸린 통 — 「들어올 통」이 아니다
    const exit = Number.isFinite(ceil) ? Math.min(h, ceil - months + 1) : h;
    if (exit > enter) out.push({ key: key(y), lpa: y.lot.volumeL * y.lot.abv, recipeId: y.lot.recipeId, share: (exit - enter) / h, young: true });
  }
  return out;
}

/**
 * [결정 #502 · P-MKT-66 (가)] 측정용(`PRICE_POLICY.youngSplit = 'future'`에서만 부름) — 이 제품이 **앞으로 쓸 수 있는** 통 · 용기의 키: 지금 맞는 원액 +
 * 지금 개월이 이 제품의 상한 이하이고 하한에 닿으면 거름(레시피 · 피니시 · 통 종류 · 품질 하한 · 띠 정책)을 지나는 통. 기간 H를 보지 않는다 —
 * 하한만큼 개월을 돌린 판에서 `autoRestockSources`를 다시 부른다(supplySources와 같은 거름 · 띠 정책은 그때의 띠). 탱크 원액 제품은 지금 원액뿐
 */
function laterKeys(s: GameState, x: Product): Set<string> {
  const keys = new Set(autoRestockSources(s, x).map(srcKey));
  if (newmakeRestock(x, s)) return keys;
  const whisky = blendedRestock(x, s) || (!!RESTOCK_KIND[x.category] && isWhiskyCategory(x.category));
  const vn = whisky ? null : autoRestockVesselNeed(s, x);
  if (!whisky && !vn) return keys;
  const floor = Math.max(0, vn ? vn.months : autoRestockFloor(s, x));
  const ceil = autoRestockCeiling(s, x);
  const range = whiskyRange(s, x);
  const open = range?.maxMonths != null ? { ...x, autoRestockSource: { ...range, maxMonths: undefined } } : x;
  for (const y of autoRestockSources(agedVessels(s, floor), open)) {
    if (y.comp.source !== 'cask') continue;
    const months = (vn?.vessel === 'onggi' ? y.lot.restMonths ?? 0 : y.lot.oakMonths) - floor; // 지금 개월
    if (months <= ceil) keys.add(srcKey(y));
  }
  return keys;
}

/**
 * [결정 #464] 탱크 원액 제품(탱크 소주 · 진 · 백주 · 뉴본)에 들어올 생산 흐름 — 레시피 id → LPA/월. 탱크 원액 제품이 아니거나 최근 `inflowMonths`달 생산이 0이면 null.
 * 레시피 · 종류는 `autoRestockSources`의 탱크 갈래와 같은 잣대(같은 종류 · 제품 레시피 기록 · [결정 #422] 스타일 — 그 레시피의 가장 새 탱크 원액이 이 제품과 스타일이 다르면 세지 않는다)
 */
function tankFlowOf(s: GameState, x: Product): Map<string, number> | null {
  const newmake = newmakeRestock(x, s);
  const kind = RESTOCK_KIND[x.category];
  if (!newmake && (blendedRestock(x, s) || !kind || isWhiskyCategory(x.category) || autoRestockVesselNeed(s, x))) return null;
  const kindOk = (k: string) => (newmake ? k === 'malt' || k === 'grain' : k === kind);
  const same = recipeFilter(x);
  const sum = (months: number) => {
    const m = new Map<string, number>();
    for (const r of s.history.reports.slice(-months)) for (const y of r.production) m.set(y.recipeId, (m.get(y.recipeId) ?? 0) + y.lpa);
    return m;
  };
  const made = sum(PRICE_POLICY.inflowShareMonths);
  const out = new Map<string, number>();
  for (const [rid, lpa] of sum(PRICE_POLICY.inflowMonths)) {
    const recipe = s.production.recipes.find((r) => r.id === rid);
    if (lpa <= 0 || !recipe || !kindOk(recipe.kind)) continue;
    const tank = s.inventory.lots.filter((l) => l.recipeId === rid && l.kind === recipe.kind && l.oakMonths === 0 && !l.sourced).sort((a, b) => b.createdMonth - a.createdMonth)[0];
    if (!same(tank ?? { recipeId: rid, kind: recipe.kind })) continue;
    // 탱크에 남는 몫 — 최근 통 · 용기에 담긴 같은 레시피 원액(담긴 지 inflowShareMonths달 안)을 같은 기간 생산에서 뺀 비율
    const filled = s.inventory.casks.reduce((t, c) => (c.contents && !c.contents.sourced && c.contents.recipeId === rid
      && c.contents.oakMonths + (c.contents.restMonths ?? 0) < PRICE_POLICY.inflowShareMonths ? t + c.contents.volumeL * c.contents.abv : t), 0);
    const stay = 1 - Math.min(1, filled / Math.max(1e-9, made.get(rid) ?? lpa));
    if (stay > 0) out.set(rid, (lpa / PRICE_POLICY.inflowMonths) * stay);
  }
  return out.size ? out : null;
}

/** D의 바닥 배수 — drainMin과 「병당 공헌 > 0」 중 높은 쪽(0.05 간격으로 찾는다, drainMax까지). 없으면 null */
function drainFloor(s: GameState, p: Product, sug: number): number | null {
  for (let f: number = PRICE_POLICY.drainMin; f <= PRICE_POLICY.drainMax + 1e-9; f += 0.05) if (profitable(s, p, round100(sug * f))) return f;
  return null;
}
/** D가 값을 찾는 범위(원) — [바닥, 기준가 × drainMax]. 한 화면 가격표도 같은 범위로 찾는다(같은 숫자). 기준가 · 이익 나는 값이 없으면 null */
export function drainBounds(s: GameState, p: Product): { lo: number; hi: number } | null {
  const sug = currentSuggested(s, p);
  if (sug <= 0) return null;
  const floor = drainFloor(s, p, sug);
  return floor == null ? null : { lo: sug * floor, hi: sug * PRICE_POLICY.drainMax };
}

/**
 * D 원액 소화(가드 전) — 공급(병 재고 + 맞는 원액)이 기간 H에 국내에서 팔리는 값(아는 품질 · `sellOutPrice` — 한 화면 가격표와 같은 셈).
 * 범위는 D 기본 [바닥, drainMax](플레이어 범위 칸을 쓰지 않는다). 재고 0이면 null(진열에 없으면 팔 수 없다)
 */
export function drainTarget(s: GameState, p: Product, monthOfYear: number, horizon: number = PRICE_POLICY.drainHorizon): { price: number; factor: number; at: 'cap' | 'floor' | null; stock: number; cask: number } | null {
  if (p.dutyFreeOnly || p.stockBottles <= 0 || p.price <= 0) return null;
  const sug = currentSuggested(s, p);
  const b = drainBounds(s, p);
  if (sug <= 0 || b == null) return null;
  const cask = matchingCaskBottles(s, p, horizon);
  const r = sellOutPrice(knownState(s), p.id, monthOfYear, horizon, p.stockBottles + cask, b.lo, b.hi);
  if (!r) return null;
  return { price: r.price, factor: r.price / sug, at: r.at, stock: p.stockBottles, cask };
}

/** A 현금회전 — #200 그대로 */
export function turnoverTarget(s: GameState, p: Product, monthOfYear: number): { price: number | null; why: string } {
  const v = bestAutoPrice(s, p, monthOfYear);
  return { price: v, why: v == null ? '현금회전 — 이익 나는 값이 없어 그대로' : '현금회전 — 이번 달 진열 공헌 최대' };
}

/**
 * B 이익 극대화(가드 전) — 후보 격자(기준가 × 0.6~2) + **「다 팔 값」**([결정 #441] ③ — 판매 카드 줄과 같은 셈: 6개월 · 자동 납품이면 병 + 맞는 원액(나눔),
 * 아니면 병만 · 양쪽 찾기 · [이익 나는 바닥, 기준가 × 4]) + 지금 값마다 h개월 누적 공헌.
 * 팔 수 있는 양 = 재고 + 판매 EMA × h(지금 판매 속도로 보충된다고 본다 — 리드타임 근사), 형제 공헌 변화 × h를 더한다(엣지 ③ 형제 잠식).
 * h개월 동안 형제 값이 그대로라고 가정한다(근사 — architecture §10.9 ⑥2).
 * [결정 #441] ② 고르기:
 *   ②-3 이 제품의 h개월 판매(병)를 지금 값 대비 `profitOwnSalesFloor`(0.7) 아래로 줄이는 후보는 뺀다(형제 몫 때문에 이 제품을 굶기지 않게).
 *   ②-1 남은 후보 중 최대 이익의 `profitNearShare`(95%) 안에 드는 것 가운데 **지금 값에 가장 가까운** 값(지그재그 줄이기).
 */
export function profitPlan(s: GameState, p: Product, monthOfYear: number, h: number = PRICE_POLICY.profitHorizon): { price: number; sellThrough: number | null; best: number } | null {
  if (p.dutyFreeOnly || p.stockBottles <= 0 || p.price <= 0) return null;
  const sug = currentSuggested(s, p);
  if (sug <= 0) return null;
  const ks = knownState(s);
  const kp = ks.commerce.products.find((x) => x.id === p.id) ?? p;
  const b = drainBounds(ks, kp);
  const supply = p.stockBottles + (p.autoRestock ? matchingCaskBottles(s, p, SELL_THROUGH_MONTHS) : 0);
  const st = b ? sellOutPrice(ks, p.id, monthOfYear, SELL_THROUGH_MONTHS, supply, b.lo, b.hi)?.price ?? null : null;
  const prices = [...AUTO_PRICE_FACTORS.map((f) => sug * f), ...(st != null ? [st] : []), p.price];
  const opts = priceOptions(s, p, monthOfYear, prices.map((v) => v / p.price));
  const logistics = outboundLogistics(s);
  const cap = p.stockBottles + (p.salesEma ?? 0) * h;
  const now = opts.at(-1)!;
  const soldNow = Math.min(cap, now.demandBottles * h);
  const scored: { price: number; v: number }[] = [];
  for (const o of opts) {
    const per = bottleMargin({ ...p, price: o.price }, logistics).perBottle;
    if (per <= 0) continue;
    const sold = Math.min(cap, o.demandBottles * h);
    if (soldNow > 0 && sold < soldNow * PRICE_POLICY.profitOwnSalesFloor) continue; // ②-3
    scored.push({ price: o.price, v: sold * per + (o.lineupContribution - o.contribution) * h });
  }
  if (!scored.length) return null;
  const top = Math.max(...scored.map((x) => x.v));
  const near = top - Math.abs(top) * (1 - PRICE_POLICY.profitNearShare);
  const pick = scored.filter((x) => x.v >= near).sort((a, b) => Math.abs(a.price - p.price) - Math.abs(b.price - p.price) || b.v - a.v)[0]!; // ②-1
  return { price: pick.price, sellThrough: st, best: scored.find((x) => x.v === top)!.price };
}
/** B 목표 값(가드 전) — `profitPlan`의 값 */
export function profitTarget(s: GameState, p: Product, monthOfYear: number, h: number = PRICE_POLICY.profitHorizon): number | null {
  return profitPlan(s, p, monthOfYear, h)?.price ?? null;
}

/** 가드 — lastFactor(없으면 지금 배수)에서 ±step 안으로 자른다 */
export function guardFactor(target: number, base: number, step: number): number {
  return Math.min(base + step, Math.max(base - step, target));
}

/**
 * 이번 달 이 제품의 값 — 정책 → (B) 한 달 가드 → 범위 → 병당 공헌 > 0.
 * s는 판매 전 진열 스냅샷(형제 동시 결정 — 엔진이 같은 s를 모든 제품에 준다). 면세 한정판·재고 0은 바꾸지 않는다
 */
export function decidePolicyPrice(s: GameState, p: Product, spec: PolicySpec, monthOfYear: number): PolicyDecision {
  if (p.dutyFreeOnly) return { price: null, factor: null, why: '면세 한정판 — 정책 없음' };
  if (p.stockBottles <= 0 || p.price <= 0) return { price: null, factor: null, why: '재고 없음 — 그대로' };
  const sug = currentSuggested(s, p);
  if (sug <= 0) return { price: null, factor: null, why: '기준가 없음 — 그대로' };
  // D는 플레이어 범위 칸을 쓰지 않는다 — 다른 정책에서 남은 min/max가 그릇에 있어도 D 기본 범위(바닥은 drainTarget이 공헌 > 0으로 올린다)
  const min = spec.mode === 'drain' ? PRICE_POLICY.drainMin : spec.min ?? PRICE_POLICY.min;
  let max: number = spec.mode === 'drain' ? PRICE_POLICY.drainMax : spec.max ?? PRICE_POLICY.max;
  if (min > max) return { price: null, factor: null, why: `범위가 틀렸다(${fx(min)} > ${fx(max)}) — 그대로` };
  const now = p.price / sug;
  const base = spec.lastFactor ?? now;
  let factor: number;
  let why: string;

  if (spec.mode === 'turnover') {
    const t = turnoverTarget(s, p, monthOfYear);
    if (t.price == null) return { price: null, factor: null, why: t.why };
    // 범위를 따로 정하지 않았으면 #200과 바이트까지 같게 그 값을 그대로 쓴다(후보에 지금 값이 끼어 있어 [0.6, 2] 밖일 수 있다 — 지금 동작)
    if (spec.min == null && spec.max == null) return { price: t.price, factor: t.price / sug, why: t.why };
    factor = t.price / sug;
    why = t.why;
  } else if (spec.mode === 'profit') {
    const plan = profitPlan(s, p, monthOfYear);
    if (plan == null) return { price: null, factor: null, why: '이익 — 이익 나는 값이 없어 그대로' };
    const v = plan.price;
    const want = v / sug;
    // [결정 #441] ③ 격자는 그대로(×2) — **고른 값이 「다 팔 값」 후보일 때만** 그 위로 갈 수 있다(플레이어가 상한을 정하지 않았을 때 · D 상한 ×4까지).
    // 지금 값 후보(②-1)가 범위 밖이면 범위로 자른다 — 손 값 ×2.42 「김포 블렌디드」에 B를 켜면 그 자리에서 ×2.00(#1302에서는 지금 값이 그대로 남았다)
    if (spec.max == null && want > max && plan.sellThrough != null && v === plan.sellThrough) max = Math.min(PRICE_POLICY.drainMax, want);
    factor = guardFactor(want, base, POLICY_GUARD.profit!.step);
    why = Math.abs(factor - want) > 1e-9 ? `이익 — ${PRICE_POLICY.profitHorizon}개월 이익 최대 ${fx(want)}, 가드로 한 단계(${fx(factor)})` : `이익 — ${PRICE_POLICY.profitHorizon}개월 이익 최대 ${fx(want)}`;
  } else if (spec.mode === 'drain') {
    const h = spec.horizon ?? PRICE_POLICY.drainHorizon;
    const d = drainTarget(s, p, monthOfYear, h);
    if (d == null) return { price: null, factor: null, why: '원액 소화 — 이익 나는 값이 없어 그대로' };
    const want = d.factor;
    factor = guardFactor(want, base, POLICY_GUARD.drain!.step);
    const edge = d.at === 'cap' ? ` — 상한 ${fx(PRICE_POLICY.drainMax)}에서도 다 팔린다` : d.at === 'floor' ? ' — 바닥 값에서도 남는다' : '';
    const what = `원액 소화 — 병 ${d.stock.toLocaleString()} + 맞는 원액 ${d.cask.toLocaleString()}병을 ${h}개월에 팔 값 ${fx(want)}${edge}`;
    why = Math.abs(factor - want) > 1e-9 ? `${what}, 가드로 한 단계(${fx(factor)})` : what;
  } else {
    const target = Math.min(max, Math.max(min, spec.target ?? PRICE_POLICY.n));
    const quarter = s.month % 3 === 0;
    // 처음 켠 달은 바로 목표로. 그 뒤로는 분기 경계에서만 맞춘다(기준가가 바뀌어도 다음 분기까지 원 단위 값 유지 — 엣지 ⑨)
    if (spec.lastFactor != null && !quarter) return { price: null, factor: null, why: `가격 유지 ${fx(spec.lastFactor)} — 분기 경계까지 그대로` };
    const stuck = zeroSalesRun(s, p.id) >= PRICE_POLICY.premiumStuckMonths;
    const overstock = stockMonths(p) > PRICE_POLICY.premiumOverstockMonths;
    if (spec.lastFactor != null && (overstock || stuck)) {
      const floor = target * (stuck ? PRICE_POLICY.premiumStuckFloor : PRICE_POLICY.premiumFloor);
      factor = Math.max(floor, base - POLICY_GUARD.premium!.step);
      why = stuck ? `가격 유지 — 국내 판매 0이 ${PRICE_POLICY.premiumStuckMonths}개월, 분기 한 단계 내림 ${fx(factor)}` : `가격 유지 — 재고 ${stockMonths(p).toFixed(0)}개월치 > ${PRICE_POLICY.premiumOverstockMonths}, 분기 한 단계 내림 ${fx(factor)}`;
    } else {
      factor = target;
      why = `가격 유지 ${fx(target)}`;
    }
  }

  // 범위 — 공통 가드(마지막에 자른다)
  const clamped = Math.min(max, Math.max(min, factor));
  if (Math.abs(clamped - factor) > 1e-9) why += ` · 범위 ${clamped > factor ? '하한' : '상한'} ${fx(clamped)}으로 자름`;
  const price = round100(sug * clamped);
  if (!profitable(s, p, price)) return { price: null, factor: null, why: `${why} — 범위 안에 이익 나는 값이 없다(범위나 원가를 보세요), 그대로` };
  return { price, factor: price / sug, why };
}

// ── 화면용 추정 (결정 #291 ④·⑥ · architecture §10.9 ③) — 판정에 쓰지 않는 정보값(등급 E 추정) ──

/** 이 제품을 값 v로 팔 때 이번 달 국내 판매(병)·진열 전체 공헌 — priceOptions 한 줄 */
function optionAt(s: GameState, p: Product, monthOfYear: number, v: number) {
  return priceOptions(s, p, monthOfYear, [v / p.price])[0]!;
}

/**
 * C(가격 유지)의 대가 한 줄 — 목표 배수 target으로 팔면 A(이번 달 진열 공헌 최대) 대비 이번 달 국내 판매가 몇 % 달라지나.
 * A 값이 없거나(이익 나는 값 없음) 재고가 없으면 null
 */
export function premiumCost(s: GameState, p: Product, target: number, monthOfYear: number): { pct: number; price: number; aPrice: number } | null {
  if (p.dutyFreeOnly || p.stockBottles <= 0 || p.price <= 0) return null;
  const sug = currentSuggested(s, p);
  const a = bestAutoPrice(s, p, monthOfYear);
  if (sug <= 0 || a == null) return null;
  const price = round100(sug * target);
  const at = optionAt(s, p, monthOfYear, price).sellBottles, base = optionAt(s, p, monthOfYear, a).sellBottles;
  return { pct: base > 0 ? at / base - 1 : 0, price, aPrice: a };
}

/**
 * 현금 위기 배너의 정보 한 줄(#291 ⑥ — 자동 전환 없음) — B·C로 둔 제품을 A로 바꾸면 이번 달 진열 공헌이 얼마나 느나(제품마다 따로 바꿔 본 합, 형제 상호작용은 근사).
 * 이번 달 이익만 본다 — 다음 달 이후 이익은 줄 수 있다. B·C 제품이 없거나 늘지 않으면 null
 */
export function switchToTurnoverGain(s: GameState, monthOfYear: number, modeOf: (p: Product) => PriceMode | null): { gain: number; products: number } | null {
  let gain = 0, products = 0;
  for (const p of s.commerce.products) {
    const m = modeOf(p);
    if (m !== 'profit' && m !== 'premium') continue;
    const a = bestAutoPrice(s, p, monthOfYear);
    if (a == null || a === p.price) continue;
    const d = optionAt(s, p, monthOfYear, a).lineupContribution - optionAt(s, p, monthOfYear, p.price).lineupContribution;
    if (d > 0) { gain += d; products++; }
  }
  return products ? { gain: Math.round(gain), products } : null;
}

/** 정책 고를 때 둘째 안내의 문턱(개월) — `[가설]`(P-MGT-43 · PROD 공급 지평 #407) */
export const SUPPLY_HINT_MONTHS = 12;
/**
 * 정책 고를 때 둘째 안내 (P-MGT-43 · PROD P-PROD-54, 조건 방향은 PROD 정정 2026-11-12):
 *  - 'refill' — 위스키인데 SUPPLY_HINT_MONTHS 안에 보충할 통이 없고(refillGap) 지금 물량도 그 안에 바닥난다 → 이익(B)·가격 유지(C)가 어울린다. A·끔일 때만
 *  - 'overstock' — 재고 + 지금 채울 병이 판매 속도로 SUPPLY_HINT_MONTHS개월치를 넘는다(적체) → 현금회전(A)이 어울린다. B·C일 때만
 * 판매가 0이면(months = Infinity) 적체로 보지 않는다(판단할 판매 속도가 없다)
 */
export function supplyHintOf(mode: PriceMode | null, h: { months: number; refillGap: boolean }): 'refill' | 'overstock' | null {
  const bc = mode === 'profit' || mode === 'premium';
  if (!bc && h.refillGap && h.months < SUPPLY_HINT_MONTHS) return 'refill';
  if (bc && Number.isFinite(h.months) && h.months > SUPPLY_HINT_MONTHS) return 'overstock';
  return null;
}

/**
 * 자동 가격 A(현금회전)를 켤 때 첫 출고가 되돌리기 ([결정 #304] = P-MKT-34 (나), PROD 합의) — 값이 아직 첫 출고가(그달 기준가 × n) 그대로면 기준가로.
 * 자동 가격 후보에는 지금 값이 들어가므로(bestAutoPrice), ×n에서 출발하면 그 값에 머무는 경로가 생기고 수출 FOB(= 출고가 × 배수)가 깎였다
 * (P8 X0 −1.65억). 손으로 정한 값, 병입 뒤 기준가가 움직여 첫 값과 다른 값은 두고, 이미 켜져 있으면 아무것도 하지 않는다
 */
export function resetFirstPriceOnAuto(p: { price: number; autoPrice?: boolean; dutyFreeOnly?: boolean }, base: number): number | null {
  if (p.autoPrice || p.dutyFreeOnly || p.price !== defaultPolicyPrice(base)) return null;
  const before = p.price;
  p.price = base;
  return before; // 되돌리기 전 값(첫 출고가) — 안 되돌렸으면 null. 켤 때 메시지에 쓴다(PROD)
}
