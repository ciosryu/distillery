import { EQUIPMENT, logisticsCost } from './content/catalog';
import { CATEGORY } from './content/categories';
import { displayName, RETAILERS } from './content/names';
import { regionOf, siteOf, traditionalTaxFactor } from './content/regions';
import { buyersFor } from './bulk';
import { isWhiskyCategory, suggestedPrice } from './blending';
import { rulesVersionOf } from './rules';
import { addModifier } from './modifiers';
import { equipmentCost, outboundLogistics } from './sites';
import type { Rng } from './rng';
import type { GameState, MonthReport, OemContract, OemOffer, Product, ProductCategory, RetailContract, RetailOffer } from './types';
import { nid } from './util';
import { sellFromLots } from './lots';
import { knownProductQuality } from './productView'; // 검토 D1: 상한은 공개 정보(아는 품질)로 — 판매 화면 기준가와 같은 값
import { categoryMonthlySales } from './salesPace';

// 입지 대표 거래 (결정 #88·#89, docs/design/regions.md §6.2) — 경기: 대형 유통 납품 / 간토: 위탁생산(OEM). 수치 [튜닝]

/** 대형 유통 납품: 출고가 80%, 12개월, 대금 2개월 뒤, 미납 위약금 15%. 계약 중 숙성 위스키 매력도 ×0.9, 인지도 상승 ×1.2 */
export const RETAIL_DEAL = { priceFactor: 0.8, termMonths: 12, paymentDelay: 2, penaltyShare: 0.15, offerChance: 0.15, maxActive: 2, appealPremium: 0.9, awarenessGain: 1.2 };
/** 대형 유통 제안이 열려 있는 달 수 — 만료 달 = 제안이 온 달 + 이 값. 만료 달 화면에는 아직 있고(그 턴에 받을 수 있다) 그달 결산에서 지운다(`expireDeals`). 화면 띠(`ui/newChoices.ts`)의 같은 이름 숫자와 같다 */
export const RETAIL_OFFER_MONTHS = 3;

/** 위탁생산: 남는 증류기 가동분이 있으면 제안이 자주(월 25%), 그 크기에 맞춰 들어온다. 없으면 전용 증류기 설치 지원형 */
export const OEM = {
  feePerBatch: 900_000, penaltyShare: 1, offerChance: 0.08, offerChanceSpare: 0.25, maxActive: 2, runs: 2, fermentDays: 4,
  dedicated: { package: ['pot_onion_1000', 'ferm_steel_2000', 'ferm_steel_2000'], supportShare: 0.6, batchesPerMonth: 6, termMonths: 36 },
};

/** 대형 유통 납품 규격 (카테고리별 대표 제품) */
const RETAIL_SPEC: Partial<Record<ProductCategory, { ml: number; abv: number; oakMonths: number | null }>> = {
  soju_distilled: { ml: 375, abv: 0.25, oakMonths: null },
  gin: { ml: 700, abv: 0.43, oakMonths: null },
  baijiu: { ml: 500, abv: 0.34, oakMonths: null },
  blended_whisky: { ml: 700, abv: 0.4, oakMonths: 36 },
  whisky: { ml: 700, abv: 0.46, oakMonths: 36 },
};

/**
 * 납품 규칙 묶음 #337(① 물량 맞춤 · ② 10년↑ 기본 제외) · #341(단가 상한)이 켜진 판인가 — **v16 캠페인(시나리오가 있는 판)만** ([결정 #343]).
 * 옛 판(`legacy-v15`, X0L)과 샌드박스(`newGame` — v16이지만 시나리오 없음, `balance-sim`)는 지금 규칙 그대로(바이트 동일).
 * 조건을 판 성격으로 두는 것은 `rules.ts baseWageDrift`(#330)와 같은 방식
 */
export const retailRules337 = (s: Pick<GameState, 'rulesVersion' | 'scenario'>): boolean => rulesVersionOf(s) === 'v16' && !!s.scenario;

/** 대형 유통 제안의 월 물량 후보 — 지금 값 [튜닝] */
export const RETAIL_VOLUMES = [300, 600, 1000] as const;

/**
 * 이 범주에 올 수 있는 월 물량 ([결정 #337] ① — 7차 판: 판매 월 265 · 296병인 몰트 위스키에 1,000병 계약 2건이 와서 둘 다 깨졌다).
 * v16 캠페인: 그 범주 판매 속도(`categoryMonthlySales` — 품절 달 제외, 화면 납품 줄과 같은 수) 이하인 물량만. 판매 기록이 없으면 없음.
 * 옛 판(`legacy-v15`)·샌드박스: 지금처럼 셋 다(바이트 동일, `retailRules337`)
 */
export function retailVolumesFor(s: Pick<GameState, 'commerce' | 'history' | 'rulesVersion' | 'scenario'>, category: ProductCategory): number[] {
  if (!retailRules337(s)) return [...RETAIL_VOLUMES];
  const pace = categoryMonthlySales(s, category);
  return pace == null ? [] : RETAIL_VOLUMES.filter((v) => v <= pace);
}

/** 제안이 없으면 null — v16 캠페인에서 판매 속도에 맞는 물량이 있는 범주가 하나도 없을 때(#337 ①) */
export function makeRetailOffer(s: GameState, rng: Rng): RetailOffer | null {
  const owned = [...new Set(s.commerce.products.filter((p) => p.stockBottles > 0 && RETAIL_SPEC[p.category] && retailDrawEligible(s, p)).map((p) => p.category))];
  const v16 = retailRules337(s);
  // 난수 순서는 그대로: 범주 → 상대 → 물량. v16은 맞는 물량이 있는 범주만 후보로 둔다
  const cands = v16 ? owned.filter((c) => retailVolumesFor(s, c).length > 0) : owned;
  if (v16 && !cands.length) return null;
  const category = cands.length ? rng.pick(cands) : 'soju_distilled';
  const spec = RETAIL_SPEC[category]!;
  const ref = suggestedPrice(regionOf(s), category, spec.ml, 60, spec.oakMonths, spec.abv);
  return {
    id: nid(s, 'U'), partner: displayName(rng.pick(RETAILERS)), category, bottlesPerMonth: rng.pick(retailVolumesFor(s, category)),
    priceFactor: RETAIL_DEAL.priceFactor, termMonths: RETAIL_DEAL.termMonths, paymentDelay: RETAIL_DEAL.paymentDelay,
    penaltyPerBottle: Math.round((ref * RETAIL_DEAL.penaltyShare) / 10) * 10, expiresMonth: s.month + RETAIL_OFFER_MONTHS,
  };
}

/** 전용 증류기 설비 패키지 설치비 (입지 건설비 반영) */
/** 납품 계약을 우리가 해지할 때 내는 비용 — 남은 개월 × 월 물량 × 병당 위약금의 절반. 해지 명령과 확인 미리보기(#240)가 같이 쓴다 */
/** 납품이 재고를 가져가는 순서 — 그 범주의 재고 있는 제품(면세 한정판 제외)을 만든 순서대로. `fulfillRetail`과 화면(체결 확인의 "80%로 나갈 제품")이 같이 쓴다 */
export const retailDrawOrder = (s: Pick<GameState, 'commerce' | 'rulesVersion' | 'scenario'>, category: ProductCategory) =>
  s.commerce.products.filter((x) => x.category === category && x.stockBottles > 0 && retailDrawEligible(s, x)).sort((a, b) => a.createdMonth - b.createdMonth);

/** 이 숙성(목재 개월) 이상 제품은 v16 캠페인에서 기본으로 납품에 내지 않는다 ([결정 #337] ② (가) — 7차 판: 김포 11년 273병이 출고가 80%에 나갔다). 값 [튜닝] */
export const RETAIL_PREMIUM_OAK_MONTHS = 120;

/**
 * 이 제품을 대형 유통 납품에 낼 수 있나 — 면세 한정판은 늘 아니다. 「납품 제외」(`retailDraw`)를 고르면 그대로,
 * 안 골랐으면 v16 캠페인은 10년↑을 뺀다(옛 판 · 샌드박스는 다 낸다 — 바이트 동일)
 */
export function retailDrawEligible(s: Pick<GameState, 'rulesVersion' | 'scenario'>, p: Pick<Product, 'dutyFreeOnly' | 'retailDraw' | 'oakMonths'>): boolean {
  if (p.dutyFreeOnly) return false;
  if (p.retailDraw != null) return p.retailDraw;
  return !(retailRules337(s) && (p.oakMonths ?? 0) >= RETAIL_PREMIUM_OAK_MONTHS);
}

/**
 * 납품 단가의 판매가 상한 — 제품 자기 기준가(판매 화면 기준가와 같은 식, 품질 · 숙성 · 주세 경감)의 이 배수 ([결정 #341] 최소 수리, 값 [튜닝]).
 * 납품 단가 = 그달 판매가 × 0.8이라, 계약 중 값을 올리면 납품 대금이 상한 없이 올랐다(값 하나로 한 달 80억 — mkt-stage-t 「납품 단가 구멍」).
 * 4배: 7차 판 오너가 매긴 가장 높은 값이 기준가의 3.19배(김포 블렌디드 3년), 봇 자동 가격의 위 끝이 2배 — 정상 플레이는 걸리지 않는다
 */
export const RETAIL_PRICE_CAP_MULT = 4;

/**
 * 납품 단가를 매기는 판매가 — v16 캠페인은 min(판매가, 기준가 × 4). 옛 판 · 샌드박스는 판매가 그대로(바이트 동일, #337과 같은 범위 원칙).
 * 기준가는 **아는 품질**(`knownProductQuality`, F5d)로 센다 — 판매 화면 기준가(`currentSuggested`)와 같은 값. 참 `p.quality`로 세면 화면(B2B.tsx)과
 * 정산(`fulfillRetail`)이 숨은 품질을 드러냈다(검토 D1, STATUS 2026-11-24: 공개 추정이 같아도 숨은 품질 40 · 80에서 상한이 갈림). 아는 품질이 없는 제품은 공개라 참값 그대로
 */
export function retailPriceBasis(s: Pick<GameState, 'rulesVersion' | 'scenario' | 'commerce'> & Parameters<typeof regionOf>[0], p: Product): { price: number; capped: boolean; cap: number } {
  if (!retailRules337(s)) return { price: p.price, capped: false, cap: Infinity }; // 범위 = #337과 같은 함수(v16 캠페인)
  const region = regionOf(s);
  const oak = isWhiskyCategory(p.category) ? p.oakMonths ?? (p.ageYears ?? 0) * 12 : null;
  const base = suggestedPrice(region, p.category, p.bottleMl, knownProductQuality(s, p).q, oak, p.abv, traditionalTaxFactor(region, p.traditional, s.commerce.traditionalReleasedL, s.commerce.traditionalPrevYearL), { oakMonths: p.oakMonths, restMonths: p.restMonths });
  const cap = Math.round(base * RETAIL_PRICE_CAP_MULT);
  return p.price > cap ? { price: cap, capped: true, cap } : { price: p.price, capped: false, cap };
}

/** 미납이 이만큼 쌓이면 계약이 깨진다 — 월 물량 × 이 값(`fulfillRetail`). 화면의 "파기까지 n병"과 같은 기준 */
export const RETAIL_BREAK_MONTHS = 2;

/** 계약이 깨지기까지 남은 미납 병 수 — 이번 달 이만큼 더 못 채우면 파기 ([제안 P-MKT-42] ⓑ · 화면 계산만) */
export const retailBreakRemaining = (c: Pick<RetailContract, 'bottlesPerMonth' | 'shortfall'>): number => Math.max(0, RETAIL_BREAK_MONTHS * c.bottlesPerMonth - c.shortfall);

/**
 * 납품 제안을 받기 전에 보는 전망 ([제안 P-MKT-42] ⓐ — 6차 판: 두 번째 소주 계약을 원액 탱크가 빈 채로 받았다). 화면 계산만, 규칙 불변.
 * - stock: 그 범주에서 납품이 가져갈 수 있는 병 재고(면세 한정판 · 「납품 제외」 빼고) — 납품은 이 재고에서 먼저 나간다
 * - 최근 판매 속도는 여기서 세지 않는다 — 화면이 PROD `categoryMonthlySales`(품절 달 제외, `SALES_LOOKBACK`)를 그대로 쓴다.
 *   병입 · 공급 전망과 같은 숫자를 보이려는 것(PM 2026-11-20). deals → economics → production → deals 순환을 피해 화면에서 부른다
 * - coverMonths: 지금 재고로 이 계약을 몇 달 채우나(국내 판매는 빼지 않은 낙관값)
 * - penaltyPerMonth: 한 달을 통째로 못 채우면 무는 위약금
 */
export function retailOfferOutlook(s: Pick<GameState, 'commerce' | 'rulesVersion' | 'scenario'>, o: Pick<RetailOffer, 'category' | 'bottlesPerMonth' | 'penaltyPerBottle'>) {
  const stock = retailDrawOrder(s, o.category).reduce((t, p) => t + p.stockBottles, 0); // 납품이 실제로 가져갈 수 있는 재고(「납품 제외」 · 면세 한정판 빼고)
  return { stock, coverMonths: o.bottlesPerMonth > 0 ? stock / o.bottlesPerMonth : Infinity, penaltyPerMonth: o.bottlesPerMonth * o.penaltyPerBottle };
}

export const retailCancellationCost = (c: Pick<RetailContract, 'termMonths' | 'monthsDone' | 'bottlesPerMonth' | 'penaltyPerBottle'>) =>
  Math.round((c.termMonths - c.monthsDone) * c.bottlesPerMonth * c.penaltyPerBottle * 0.5);

export function oemPackageCost(s: GameState): number {
  return OEM.dedicated.package.reduce((t, id) => t + equipmentCost(s, EQUIPMENT[id]!), 0);
}

/** 위탁생산에 내줄 수 있는 월 배치 수 = (증류기 가동 여력 − 자사 생산 지시 − 기존 위탁) / 배치당 증류 횟수 */
export function oemSpareBatches(s: GameState): number {
  let cap = 0;
  for (const e of s.production.equipment) {
    const d = EQUIPMENT[e.catalogId];
    if (d?.kind === 'still' && e.readyMonth <= s.month && d.stillType !== 'column') cap += d.runsPerMonth;
  }
  const own = s.production.orders.reduce((t, o) => t + o.batchesPerMonth * (s.production.recipes.find((r) => r.id === o.recipeId)?.runs ?? 1), 0);
  const runs = cap - own - s.b2b.oemContracts.filter((c) => !c.stillId).reduce((t, c) => t + c.batchesPerMonth * OEM.runs, 0);
  return Math.max(0, Math.floor(runs / OEM.runs));
}

export function makeOemOffer(s: GameState, rng: Rng): OemOffer | null {
  const domestic = buyersFor(s).filter((b) => b.domestic);
  if (!domestic.length) return null;
  const fee = OEM.feePerBatch;
  const spare = oemSpareBatches(s);
  const buyerName = rng.pick(domestic).nameKo;
  // 남는 설비가 없으면 위탁사가 전용 증류기 설치비 일부를 지원하는 제안을 한다
  if (spare < 2) {
    const d = OEM.dedicated;
    return {
      id: nid(s, 'W'), buyerName, batchesPerMonth: d.batchesPerMonth, feePerBatch: fee, termMonths: d.termMonths, penaltyPerBatch: Math.round(fee * OEM.penaltyShare),
      dedicated: true, capexSupport: Math.round((oemPackageCost(s) * d.supportShare) / 1_000_000) * 1_000_000, expiresMonth: s.month + 3,
    };
  }
  const batchesPerMonth = Math.max(2, Math.round(spare * rng.pick([0.5, 0.75, 1])));
  return { id: nid(s, 'W'), buyerName, batchesPerMonth, feePerBatch: fee, termMonths: rng.pick([12, 24]), penaltyPerBatch: Math.round(fee * OEM.penaltyShare), expiresMonth: s.month + 3 };
}

/** 월말: 입지 대표 거래 제안 갱신. report가 있으면 받지 않고 만료된 대형 유통 제안을 메모로 남긴다 — 거절도 기록으로 읽게(7차 판 관찰, 결정 #334 · 메모만, 숫자 불변) */
export function refreshDeals(s: GameState, rng: Rng, report?: MonthReport): void {
  const deals = siteOf(s).deals ?? [];
  for (const o of s.commerce.retailOffers) if (o.expiresMonth <= s.month) report?.notes.push(`${o.partner} 납품 제안 만료 — ${CATEGORY[o.category].nameKo} ${o.bottlesPerMonth.toLocaleString()}병/월 (받지 않음)`);
  s.commerce.retailOffers = s.commerce.retailOffers.filter((o) => o.expiresMonth > s.month);
  s.b2b.oemOffers = s.b2b.oemOffers.filter((o) => o.expiresMonth > s.month);
  if (deals.includes('retail') && !s.commerce.retailOffers.length && s.commerce.retailContracts.length < RETAIL_DEAL.maxActive && rng.chance(RETAIL_DEAL.offerChance)) {
    const o = makeRetailOffer(s, rng);
    if (o) s.commerce.retailOffers.push(o);
  }
  if (deals.includes('oem') && !s.b2b.oemOffers.length && s.b2b.oemContracts.length < OEM.maxActive && rng.chance(oemSpareBatches(s) >= 2 ? OEM.offerChanceSpare : OEM.offerChance)) {
    const o = makeOemOffer(s, rng);
    if (o) s.b2b.oemOffers.push(o);
  }
}

/** 대형 유통 계약 체결 — 매대 노출로 인지도는 빨리 오르지만, 숙성 위스키의 프리미엄 이미지는 깎인다 */
export function startRetail(s: GameState, o: RetailOffer): RetailContract {
  const { expiresMonth: _e, ...terms } = o;
  addModifier(s, 'appeal:premium', RETAIL_DEAL.appealPremium, o.termMonths, `${o.partner} 입점 — 대중 브랜드 이미지`);
  addModifier(s, 'awareness_gain', RETAIL_DEAL.awarenessGain, o.termMonths, `${o.partner} 입점 — 매대 노출`);
  return { ...terms, startMonth: s.month, monthsDone: 0, delivered: 0, shortfall: 0 };
}

/** 위탁생산 계약 시작. 전용 증류기 지원형은 설비 패키지를 발주하고(설치비 − 지원금을 우리가 낸다) 설치가 끝나면 계약이 시작된다.
 *  s는 변경 가능한 복제본, 현금이 부족하면 null */
export function startOem(s: GameState, o: OemOffer): OemContract | null {
  const { expiresMonth: _e, ...terms } = o;
  if (!o.dedicated) return { ...terms, startMonth: s.month, monthsDone: 0, missed: 0 };
  const net = oemPackageCost(s) - (o.capexSupport ?? 0);
  if (s.finance.cash < net) return null;
  s.finance.cash -= net;
  let stillId: string | undefined;
  let ready = s.month;
  for (const id of OEM.dedicated.package) {
    const def = EQUIPMENT[id]!;
    const inst = { id: nid(s, 'E'), catalogId: id, readyMonth: s.month + def.leadMonths, boughtMonth: s.month, ...(def.kind === 'still' ? { feintsLPA: 0 } : {}) }; // boughtMonth: #388 ① G4(ARCH 코어 PR · MKT 확인)
    s.production.equipment.push(inst);
    if (def.kind === 'still') stillId = inst.id;
    ready = Math.max(ready, inst.readyMonth);
  }
  return { ...terms, startMonth: ready, monthsDone: 0, missed: 0, stillId };
}

/** 월간 대형 유통 납품 (일반 판매보다 먼저 재고를 가져간다 — 유통사 물류라 소매 처리 역량을 쓰지 않는다). 대금은 paymentDelay개월 뒤 */
export function fulfillRetail(s: GameState, report: MonthReport): void {
  const outbound = outboundLogistics(s);
  const done: string[] = [];
  for (const c of s.commerce.retailContracts) {
    let need = c.bottlesPerMonth;
    let amount = 0;
    let logistics = 0;
    for (const p of retailDrawOrder(s, c.category)) {
      if (need <= 0) break;
      const take = Math.min(need, p.stockBottles);
      p.stockBottles -= take;
      p.totalSold += take;
      const unit = retailPriceBasis(s, p).price * c.priceFactor; // [결정 #341] v16 캠페인: 판매가가 기준가 × 4를 넘으면 그 값까지만
      sellFromLots(s, report, p.id, take, { kind: 'domestic', settlement: 'receivable', unitPrice: unit, channel: 'retail_deal' }); // F3 판매 사건 4(MKT): 대형 유통 납품(대금 paymentDelay개월 뒤)
      amount += take * unit;
      logistics += take * logisticsCost(p.bottleMl) * outbound;
      need -= take;
    }
    const delivered = c.bottlesPerMonth - need;
    if (amount > 0) {
      s.finance.receivables.push({ dueMonth: s.month + c.paymentDelay, amount: Math.round(amount), label: `${c.partner} 납품 대금` });
      report.retailDealRevenue = (report.retailDealRevenue ?? 0) + Math.round(amount);
    }
    const penalty = need * c.penaltyPerBottle;
    s.finance.cash -= Math.round(logistics + penalty);
    report.expenses.distribution = (report.expenses.distribution ?? 0) + Math.round(logistics);
    if (penalty > 0) {
      report.expenses.penalty = (report.expenses.penalty ?? 0) + penalty;
      report.notes.push(`${c.partner} 납품 부족 ${need}병 — 위약금`);
    }
    c.delivered += delivered;
    c.shortfall += need;
    c.monthsDone += 1;
    if (c.shortfall >= RETAIL_BREAK_MONTHS * c.bottlesPerMonth) { report.notes.push(`${c.partner} 납품 계약 파기 — 누적 미납 과다`); done.push(c.id); }
    else if (c.monthsDone >= c.termMonths) { report.notes.push(`${c.partner} 납품 계약 만료 — 총 ${c.delivered.toLocaleString()}병 (${CATEGORY[c.category].nameKo})`); done.push(c.id); }
  }
  s.commerce.retailContracts = s.commerce.retailContracts.filter((c) => !done.includes(c.id));
}

/** 월말: 만기 도래 매출채권 입금 */
export function collectReceivables(s: GameState, report: MonthReport): void {
  const due = s.finance.receivables.filter((r) => r.dueMonth <= s.month);
  if (!due.length) return;
  const amount = due.reduce((t, r) => t + r.amount, 0);
  s.finance.cash += amount;
  report.revenue += amount;
  report.receivablesCollected = (report.receivablesCollected ?? 0) + amount;
  s.finance.receivables = s.finance.receivables.filter((r) => r.dueMonth > s.month);
}
