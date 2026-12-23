// 병당 손익 (파트 PROD — 플레이테스트 2026-11-07 오너 요청 "내가 만들 술의 원가와 판매가의 임팩트를 알기 쉽게", #173)
// 레시피 하나로 만든 술 한 병이 얼마에 만들어지고, 얼마에 팔리고, 얼마가 남고, 한 달에 몇 병 팔리는지.
// 실제 병입(previewBlend)·판매(demandFor·bottleMargin)와 **같은 식**을 쓴다 — 가상의 탱크 원액을 하나 끼워 넣은 상태 사본에서 계산한다.
// 위스키는 표준 조건(새 ex-버번 배럴·입지 연평균 기후)으로 숙성을 굴린 **예상**이다 — 실제 캐스크는 샘플로 확인한다. 게임 상태를 바꾸지 않는다.

import { CASK_COST_SHARE_PER_FILL, CASK_STORAGE, CASKS } from './content/catalog';
import { stillStyleOf } from './stillShape'; // [결정 #422] 자동 납품 스타일 가름
import { regionOf, siteOf, traditionalTaxFactor } from './content/regions';
import { defaultPolicyPrice } from './content/market'; // 기본 정책 가격 (B1-4, MKT)
import { agedWhiteLabel, agedWhiteLabelMonths, executeBlend, productAgeLabel, restockLabelChange, restockYounger, isCaskStrength, isWhiskyCategory, previewBlend, restockFinishOff, suggestedPrice, whiskyMinMonths, type BlendComponent, type BottleOptions } from './blending';
import { finishOf, matureCask, vesselMaterial } from './maturation';
import { capacityReport, orderPlan, steadyBatch } from './production';
import { demandFor, distributionCostPerBottle, domesticDemands, knownState, priceOptions, restockedDemand } from './market';
import { labelShift, labelShiftParts, labelShiftText, type LabelShift } from './labelShift'; // [결정 #451] 표기가 내려가면 값을 함께 (MKT 셈 한 곳 — 순환은 labelShift가 함수 안에서만 써서 안전)
import { outboundLogistics } from './sites';
import { calendar, slotsUsed, warehouseCapacity } from './util';
import { FLAGSHIP_RESERVE_TAG, preferredCaskIds, protectedCaskIds, reserveCaskIds, tagDef } from './tags';
import { spotBidPerLPA } from './bulk';
import { categoryMonthlyDemand, SALES_LOOKBACK } from './salesPace';
import { campaignMinOakMonths, rulesVersionOf } from './rules';
import { campaignWon } from './ledger';
import { cooperageLeadMonths } from './prodKnobs';
import { hidesProductQuality, knownProductQuality } from './productView';
import { AGE_BANDS, agePolicyFilter, agePolicyOf, keepCounts, type AgeBandId } from './ageBand';
import { knownReads } from './blendTable';
import { retailDrawEligible } from './deals'; // P-PROD-100 납품 계약 몫 — 함수 안에서만 써서 순환 안전
import type { Cask, CaskTypeId, GameState, MonthReport, Product, ProductCategory, Recipe, SpiritKind, SpiritLot } from './types';

/** 표준 병 — 소주는 대중 규격, 몰트는 위스키 규격 (봇·사전 점검과 같은 값) */
export const STANDARD_BOTTLE: Record<'soju' | 'whisky', { bottleMl: number; abv: number }> = {
  soju: { bottleMl: 375, abv: 0.25 },
  whisky: { bottleMl: 700, abv: 0.4 },
};

/** 숙성해서 파는 주종의 예상 시점(개월) */
export const AGING_HORIZONS = [12, 36] as const;
const ENTRY_ABV = 0.635;

export interface EconomicsRow {
  /** 0 = 바로 병입(숙성 안 함) */
  months: number;
  category: ProductCategory;
  quality: number;
  /** 배치 1회로 나오는 병 수 (숙성 증발 반영) */
  bottlesPerBatch: number;
  /** 병당 원액 원가(원재료·에너지 + 숙성 시 통 원가 배분·증발·보관비) */
  spiritCost: number;
  /** 병당 병·포장·병입 인건비 */
  packCost: number;
  /** 권장 출고가 (우리 매출) */
  price: number;
  /** 병당 유통비(채널 수수료 + 물류) */
  distribution: number;
  /** 병당 이익 = 출고가 − 원가 − 유통비 */
  margin: number;
  /** 지금 인지도·유통으로 한 달에 팔 수 있는 양(같은 종류 제품과 나눈 근사) */
  demandPerMonth: number;
}

/** 표준 조건 숙성 — 새 ex-버번 배럴, 입지 연평균 기후, 숙성고 매니저 없음 */
function ageStandard(s: GameState, lot: SpiritLot, months: number): { lot: SpiritLot; caskLPA: number } {
  const site = siteOf(s);
  const climate = { tempC: site.tempC.reduce((a, b) => a + b, 0) / 12, humidity: site.humidity.reduce((a, b) => a + b, 0) / 12 };
  const entry = Math.min(ENTRY_ABV, lot.abv);
  // emptyCaskOf는 id 카운터를 올린다(상태 변경) → 같은 값으로 통을 직접 만든다
  const def = CASKS.ex_bourbon_barrel;
  let cask: Cask & { contents: SpiritLot } = { id: '__econ', typeId: def.id, sizeL: def.sizeL, wood: def.wood, activity: def.activity, seasoning: def.seasoning, fills: 0, recharCount: 0, char: def.char, contents: { ...lot, abv: entry, volumeL: def.sizeL } };
  const caskLPA = cask.contents.volumeL * entry;
  for (let i = 0; i < months; i++) cask = matureCask(cask, climate, { control: 0 }).cask as typeof cask;
  return { lot: cask.contents, caskLPA };
}

/**
 * 레시피 한 병의 손익 — 소주·진·고량주는 바로 병입 한 줄, 몰트·그레인은 숙성 1년·3년 두 줄.
 * 증류기가 없거나 레시피가 틀리면 빈 배열
 */
export function recipeEconomics(s: GameState, recipe: Recipe): EconomicsRow[] {
  const b = steadyBatch(s, recipe);
  if (!b || b.lpa <= 0) return [];
  const aged = recipe.kind === 'malt' || recipe.kind === 'grain';
  const fmt = aged ? STANDARD_BOTTLE.whisky : STANDARD_BOTTLE.soju;
  const newmake: SpiritLot = {
    id: '__econ', name: recipe.name, kind: recipe.kind, volumeL: b.volumeL, abv: b.abv, flavor: b.flavor, createdMonth: s.month, oakMonths: 0, sourced: false,
    costPerLPA: b.cost / b.lpa, recipeId: recipe.id, ...(recipe.mashBill.length ? { mashShare: Object.fromEntries(recipe.mashBill.map((m) => [m.ingredientId, m.ratio])) } : {}),
  };
  const labor = regionOf(s).laborCost;
  const rows: EconomicsRow[] = [];
  for (const months of aged ? AGING_HORIZONS : [0]) {
    let lot = newmake;
    let lpaKept = 1;
    if (months > 0) {
      const r = ageStandard(s, newmake, months);
      lpaKept = (r.lot.volumeL * r.lot.abv) / r.caskLPA;
      // 통 원가 배분(통입 1회분) + 증발로 줄어든 LPA + 월 보관비(인건비 배수) — 보험료는 작아서 뺀다
      const caskShare = CASKS.ex_bourbon_barrel.price * CASK_COST_SHARE_PER_FILL;
      const endLPA = r.lot.volumeL * r.lot.abv;
      const costPerLPA = (newmake.costPerLPA * r.caskLPA + caskShare) / endLPA + (CASK_STORAGE.perCaskPerMonth * labor * months) / endLPA;
      lot = { ...r.lot, oakMonths: months, costPerLPA, volumeL: r.lot.volumeL };
    }
    // 가상 탱크 원액 하나를 끼운 상태 사본에서 실제 병입 미리보기와 같은 식으로
    const t = { ...s, inventory: { ...s.inventory, lots: [...s.inventory.lots, lot] } } as GameState;
    const opts: BottleOptions = { name: '', targetAbv: fmt.abv, bottleMl: fmt.bottleMl, chillFilter: true, packagingId: 'standard' };
    const p = previewBlend(t, [{ source: 'lot', id: lot.id, liters: Math.min(lot.volumeL, 100) }], opts);
    if (!p.category || !p.evaluation || p.bottles <= 0) continue;
    const bottleLPA = (fmt.bottleMl / 1000) * p.finalAbv;
    const spiritCost = lot.costPerLPA * bottleLPA;
    const packCost = Math.max(0, p.unitCost - spiritCost);
    // 기본 정책 가격(기준가 × n, B1-4) 기준 — 새 제품 첫 값과 같다. 수요 추정용 임시 제품 값도 같이(이익만 바꾸면 과대평가)
    const price = defaultPolicyPrice(p.suggestedPrice);
    const distribution = distributionCostPerBottle(price, fmt.bottleMl, outboundLogistics(s));
    const product: Product = {
      id: '__econ', name: '', category: p.category, ageYears: p.ageYears, oakMonths: p.minOakMonths, abv: p.finalAbv, bottleMl: fmt.bottleMl, chillFiltered: true, packagingId: 'standard',
      flavor: p.flavor, quality: p.evaluation.quality, typicity: p.evaluation.typicity, style: p.evaluation.style, sourcedShare: 0, stockBottles: 1,
      price, unitCost: p.unitCost, createdMonth: s.month, lastMonthSold: 0, totalSold: 0, ...(p.traditional ? { traditional: true } : {}),
    };
    const same = s.commerce.products.filter((x) => x.category === p.category && x.stockBottles > 0 && !x.dutyFreeOnly).length + 1;
    rows.push({
      months, category: p.category, quality: p.evaluation.quality,
      bottlesPerBatch: Math.floor((b.lpa * lpaKept) / bottleLPA),
      spiritCost: Math.round(spiritCost), packCost: Math.round(packCost), price, distribution: Math.round(distribution),
      margin: Math.round(price - p.unitCost - distribution),
      demandPerMonth: Math.round(demandFor(s, product, same, calendar(s).monthOfYear).demandBottles),
    });
  }
  return rows;
}

// ───────────── 재고 개월 수 · 위스키 공급 전망 (#178, 1차 MVP 플레이테스트 2026-11-08) ─────────────
// 1차 플레이테스트: 소주 1제품을 15,271병(판매 186개월 치) 병입해 현금이 묶였고, 2~5년 차 생산을 줄여 7~8년 차 위스키가 끊겼다.
// 병입 전에 "이만큼이면 몇 개월 치인가", 생산 지시 옆에 "몇 년 뒤 위스키가 얼마나 나오나"를 보인다. 게임 상태를 바꾸지 않는다.

// 판매 속도(categoryMonthlySales · SALES_LOOKBACK)는 잎 모듈 salesPace.ts로 옮겼다 — deals.ts가 쓰면 deals → economics → production → deals 순환이 생겨서(P-MKT-43 ①). 여기서 다시 내보낸다
export { categoryMonthlyDemand, categoryMonthlySales, SALES_LOOKBACK } from './salesPace';

/** 이 범주의 지금 재고(병, 국내 매대) */
export const categoryStock = (s: GameState, category: ProductCategory): number =>
  s.commerce.products.filter((p) => p.category === category && !p.dutyFreeOnly).reduce((t, p) => t + p.stockBottles, 0);

/**
 * 병입 뒤 그 범주의 재고가 몇 개월 치인가 — 최근 3개월 판매 속도로 나눈다. 판매 기록이 없으면 이번 달 수요 한도(근사)로.
 * monthly = 0이면(팔리지 않는다) Infinity
 */
export function stockMonthsAfter(s: GameState, category: ProductCategory, newBottles: number, demandGuess: number): { months: number; monthly: number; basis: 'sales' | 'demand' } {
  const sales = categoryMonthlyDemand(s, category); // 수요 속도(P-PROD-67) — 일부만 판 달도 재고가 있었다면 팔렸을 양으로
  const monthly = sales ?? Math.max(0, demandGuess);
  const total = categoryStock(s, category) + newBottles;
  return { months: monthly > 0 ? total / monthly : Infinity, monthly, basis: sales != null ? 'sales' : 'demand' };
}

/** 병입 재고 경고 기준(개월) — 6개월 치를 넘으면 할인 이미지로 수요가 준다(#165 재고 경고와 같은 기준), 12개월은 강한 경고 */
export const STOCK_WARN_MONTHS = 6;
export const STOCK_STRONG_WARN_MONTHS = 12;

export interface SupplyYear {
  /** 0 = 앞으로 12개월, 1 = 그다음 12개월 … */
  year: number;
  /** 그 기간에 새로 위스키(법정 최소 숙성)가 되는 양 — 700ml·40% 병 기준 */
  bottles: number;
  /** 출처별 — 지금 숙성 중인 통 / 탱크 몰트(지금 통입한다고 보고) / 월 생산 지시 */
  fromCasks: number;
  fromTank: number;
  fromOrders: number;
}

/**
 * 위스키 공급 전망 — 앞으로 years년 동안 해마다 새로 위스키가 되는 양. 숙성 중인 몰트·그레인 통은 오크 개월로,
 * 탱크 몰트는 지금 통입한다고 보고, 생산 지시는 매달 만든 만큼 바로 통입한다고 본다(증발은 연 5%로 근사). 병입 시기는 플레이어 몫이라 "팔 수 있게 되는 양"만 센다
 */
export function whiskySupplyForecast(s: GameState, years = 5, minMonths = regionOf(s).whisky.minMonths): SupplyYear[] {
  const min = Math.max(1, minMonths);
  const bottleLPA = (STANDARD_BOTTLE.whisky.bottleMl / 1000) * STANDARD_BOTTLE.whisky.abv;
  const keep = (m: number) => Math.pow(0.95, m / 12);
  const out: SupplyYear[] = Array.from({ length: years }, (_, year) => ({ year, bottles: 0, fromCasks: 0, fromTank: 0, fromOrders: 0 }));
  const add = (monthFromNow: number, lpa: number, key: 'fromCasks' | 'fromTank' | 'fromOrders') => {
    const y = Math.floor(monthFromNow / 12);
    if (y < 0 || y >= years) return;
    out[y]![key] += lpa / bottleLPA;
  };
  for (const c of s.inventory.casks) {
    const l = c.contents;
    if (!l || c.owner || (l.kind !== 'malt' && l.kind !== 'grain') || l.oakMonths >= min) continue;
    const wait = min - l.oakMonths;
    add(wait - 1, l.volumeL * l.abv * keep(wait), 'fromCasks');
  }
  for (const l of s.inventory.lots) if ((l.kind === 'malt' || l.kind === 'grain') && !l.sourced) add(min - 1, l.volumeL * l.abv * keep(min), 'fromTank');
  // 생산 지시: 이번 달부터 매달 만든 원액이 min개월 뒤 위스키가 된다 — 지시 수가 아니라 설비·인력으로 실제 만들 수 있는 배치 수로 센다(A2, orderPlan)
  const feasible = new Map(orderPlan(s, { steady: true }).map((x) => [x.recipeId, x.feasible]));
  let perMonth = 0;
  for (const o of s.production.orders) {
    const r = s.production.recipes.find((x) => x.id === o.recipeId);
    if (!r || (r.kind !== 'malt' && r.kind !== 'grain') || o.batchesPerMonth <= 0) continue;
    const b = steadyBatch(s, r);
    if (b) perMonth += b.lpa * (feasible.get(r.id) ?? o.batchesPerMonth);
  }
  for (let m = 0; m < years * 12; m++) add(m + min, perMonth * keep(min), 'fromOrders');
  for (const y of out) { y.fromCasks = Math.round(y.fromCasks); y.fromTank = Math.round(y.fromTank); y.fromOrders = Math.round(y.fromOrders); y.bottles = y.fromCasks + y.fromTank + y.fromOrders; }
  return out;
}

/**
 * 위스키 연 수요(병, 근사) — 이 판의 몰트 레시피로 만든 1년 숙성 위스키의 지금 한 달 수요 × 12 (병당 손익 표와 같은 계산).
 * 인지도·유통이 오르면 는다. 몰트 레시피가 없으면 null
 */
export function whiskyAnnualDemand(s: GameState): number | null {
  const r = s.production.recipes.find((x) => x.kind === 'malt');
  if (!r) return null;
  const row = recipeEconomics(s, r)[0];
  return row ? row.demandPerMonth * 12 : null;
}

/** 위스키 범주 — 몰트 위스키·그레인 위스키·블렌디드 (공급 전망의 몰트·그레인 통이 들어가는 곳) */
const WHISKY_CATEGORIES: ProductCategory[] = ['whisky', 'grain_whisky', 'blended_whisky'];

/** 위스키 연 판매 속도(병) — 위스키 범주들의 수요 속도(categoryMonthlyDemand — 재고가 있던 달의 max(판매, 기록된 수요) 최근 3개월 평균, P-PROD-67)가 있으면 그 합 × 12, 없으면 수요 근사(whiskyAnnualDemand). 1차 플레이테스트에서 수요 근사(2,088)가 실제 판매(342/월 ≈ 4,100/년)와 달라 판매 기록을 먼저 쓴다 */
export function whiskyAnnualPace(s: GameState): { bottles: number; basis: 'sales' | 'demand' } | null {
  const per = WHISKY_CATEGORIES.map((c) => categoryMonthlyDemand(s, c)).filter((x): x is number => x != null);
  if (per.length) return { bottles: Math.round(per.reduce((a, b) => a + b, 0) * 12), basis: 'sales' };
  const d = whiskyAnnualDemand(s);
  return d != null ? { bottles: d, basis: 'demand' } : null;
}

/** 탱크의 몰트·그레인(직접 만든 것)을 통입하는 데 드는 200L 통 수와 숙성고 남은 자리 — 공급 전망은 "지금 통입한다"고 보므로 자리가 모자라면 그만큼 늦어진다 */
export function tankFillNeed(s: GameState): { liters: number; casks200: number; freeSlots: number } {
  const liters = s.inventory.lots.filter((l) => (l.kind === 'malt' || l.kind === 'grain') && !l.sourced).reduce((t, l) => t + l.volumeL, 0);
  return { liters: Math.round(liters), casks200: Math.ceil(liters / 200), freeSlots: Math.max(0, warehouseCapacity(s) - slotsUsed(s)) }; // #360 칸
}

// ───────────── 생산비 대 고정비 · 생산이 만드는 미래 위스키 (#185, 2차 MVP 플레이테스트 2026-11-08) ─────────────
// 2차 판: 현금이 줄자 생산을 0으로 했다(오너: "현금 아끼려고 + 경고의 '생산 지시 줄이기'를 보고"). 실제 생산비는 월 약 300만,
// 고정비는 월 2,000만~3,000만이라 아낀 돈은 작았고 3~5년 차에 팔 위스키가 사라졌다. 공급 전망은 "봤는데 의미를 몰랐다" —
// 병 수 대신 **돈**으로 보인다: 이 생산을 유지하면 월 얼마가 들고, 몇 년 뒤 해마다 위스키 몇 병(≈ 매출 얼마)이 생기는가. 상태를 바꾸지 않는다

export interface ProductionValue {
  /** 지금 생산 지시의 월 생산비(원재료·에너지 — 배치 원가 합) */
  costPerMonth: number;
  /** 그중 몰트·그레인 */
  whiskyCostPerMonth: number;
  /** 지금 몰트·그레인 지시가 법정 최소 숙성 뒤 해마다 만드는 위스키 병 수(700ml·40%, 증발 연 5% 근사) */
  whiskyBottlesPerYear: number;
  /** 1년 숙성 몰트 위스키 한 병의 권장 출고가·병당 이익 — 병당 손익 표(recipeEconomics)와 같은 값. 몰트 레시피가 없으면 null */
  pricePerBottle: number | null;
  marginPerBottle: number | null;
  /** 몰트·그레인 레시피별 "월 1배치"의 값 — 월 생산비, 해마다 생기는 위스키 병 수 */
  perBatch: { recipeId: string; name: string; costPerMonth: number; whiskyBottlesPerYear: number }[];
  /** 법정 최소 숙성(개월) — 이만큼 뒤부터 위스키가 된다 */
  minMonths: number;
  /** 설비·인력이 모자라 지시보다 덜 만드는 배치 수(월) — 위 값들은 실제 만들 수 있는 배치 기준이다 */
  shortBatches: number;
}

export function productionValue(s: GameState, minMonths = regionOf(s).whisky.minMonths): ProductionValue {
  const min = Math.max(1, minMonths);
  const bottleLPA = (STANDARD_BOTTLE.whisky.bottleMl / 1000) * STANDARD_BOTTLE.whisky.abv;
  const keep = Math.pow(0.95, min / 12);
  const yearly = (litersPerMonth: number) => Math.round((litersPerMonth * 12 * keep) / bottleLPA);
  let cost = 0;
  let whiskyCost = 0;
  let whiskyLpa = 0;
  // 지시 수가 아니라 실제 만들 수 있는 배치 수로 센다(A2) — 발효조·증류기·디스틸러가 모자라면 지시보다 적게 나온다
  const plan = orderPlan(s, { steady: true });
  const feasible = new Map(plan.map((x) => [x.recipeId, x.feasible]));
  for (const o of s.production.orders) {
    const r = s.production.recipes.find((x) => x.id === o.recipeId);
    if (!r || o.batchesPerMonth <= 0) continue;
    const b = steadyBatch(s, r);
    if (!b) continue;
    const n = feasible.get(r.id) ?? o.batchesPerMonth;
    cost += b.cost * n;
    if (r.kind === 'malt' || r.kind === 'grain') { whiskyCost += b.cost * n; whiskyLpa += b.lpa * n; }
  }
  const short = plan.filter((x) => x.feasible < x.ordered);
  const perBatch = s.production.recipes.filter((r) => r.kind === 'malt' || r.kind === 'grain').flatMap((r) => {
    const b = steadyBatch(s, r);
    return b ? [{ recipeId: r.id, name: r.name, costPerMonth: Math.round(b.cost), whiskyBottlesPerYear: yearly(b.lpa) }] : [];
  });
  const malt = s.production.recipes.find((x) => x.kind === 'malt');
  const row = malt ? recipeEconomics(s, malt)[0] : undefined;
  return {
    costPerMonth: Math.round(cost), whiskyCostPerMonth: Math.round(whiskyCost), whiskyBottlesPerYear: yearly(whiskyLpa),
    pricePerBottle: row?.price ?? null, marginPerBottle: row?.margin ?? null, perBatch, minMonths: min,
    shortBatches: short.reduce((n, x) => n + x.ordered - x.feasible, 0),
  };
}


// ───────────── 빈 통이 떨어지는 때 (플레이테스트 준비 A4, 2026-11-16) ─────────────
// 화면 진행 메모: 시작 빈 통 10개는 몰트 2~3배치로 두세 달이면 다 차는데, 미리 알려 주는 곳이 없어 자동 통입이 1년 동안 "빈 통이 없다"로 헛돌았다(탱크 3,329L).
// 지금 탱크 원액 + 매달 실제 만드는 몰트·그레인(orderPlan)을 빈 나무 통(+ 도착 예정)에 넣는다고 볼 때 몇 달 뒤 모자라는지 센다. 상태를 바꾸지 않는다(화면 전용)

export interface CaskRunway {
  /** 지금 쓸 수 있는 빈 나무 통(아는 오염 통 제외) · 도착 예정 나무 통 */
  empty: number;
  onOrder: number;
  /** 매달 새로 필요한 통 수(실제 생산 기준, 통입 도수로 물을 섞은 뒤) · 지금 탱크 원액에 필요한 통 수 */
  casksPerMonth: number;
  tankCasks: number;
  /** 빈 통 + 도착 예정으로 버티는 개월(이번 달 포함, 탱크 원액부터 넣는다고 볼 때). 0 = 이미 모자람 */
  months: number;
  /** 쿠퍼리지 주문이 도착하기까지(개월) */
  leadMonths: number;
  /**
   * [결정 #470 R8] 「소주 → 나무 통」이 켜져 있을 때 그 몫이 달마다 쓰는 빈 나무 통 수(어림) — `months`에는 들어 있고 `casksPerMonth`(몰트 · 그레인)에는 없다.
   * 꺼져 있으면 필드가 없다
   */
  sojuWoodPerMonth?: number;
}

/** 몰트·그레인을 만들고 있지 않으면 null */
export function caskRunway(s: GameState): CaskRunway | null {
  const entryCap = s.inventory.autoFill?.entryAbv ?? 0.635;
  let litersPerMonth = 0;
  for (const x of orderPlan(s, { steady: true })) {
    if (x.kind !== 'malt' && x.kind !== 'grain') continue;
    const r = s.production.recipes.find((y) => y.id === x.recipeId);
    const b = r ? steadyBatch(s, r) : null;
    if (b) litersPerMonth += (b.lpa / Math.min(entryCap, b.abv)) * x.feasible; // 통입 도수로 맞춘 리터
  }
  const tankL = s.inventory.lots.filter((l) => (l.kind === 'malt' || l.kind === 'grain') && !l.sourced).reduce((t, l) => t + (l.volumeL * l.abv) / Math.min(entryCap, l.abv), 0);
  if (litersPerMonth <= 0 && tankL < 50) return null;
  const wood = (id: CaskTypeId) => CASKS[id].material !== 'onggi';
  const empties = s.inventory.casks.filter((c) => !c.contents && !c.contaminationKnown && wood(c.typeId));
  const orders = s.inventory.caskOrders.filter((o) => wood(o.typeId));
  const onOrder = orders.reduce((n, o) => n + o.qty, 0);
  const sizes = [...empties.map((c) => CASKS[c.typeId].sizeL), ...orders.flatMap((o) => Array<number>(o.qty).fill(CASKS[o.typeId].sizeL))];
  const avg = sizes.length ? sizes.reduce((a, b) => a + b, 0) / sizes.length : 200;
  // 자동 통입은 덜 찰 끝자리를 탱크에 두고 다음 통입 때 합친다(AUTO_FILL.minLastFill) — 손 통입처럼 리터 ÷ 통 크기로 센다
  const casksPerMonth = litersPerMonth / avg;
  const tankCasks = tankL / avg;
  const have = empties.length + onOrder;
  // [결정 #470 R8] 「소주 → 나무 통」을 켰으면 소주도 빈 나무 통을 쓴다 — 같은 달에는 몰트 · 그레인이 먼저 잡지만, 소주가 쓴 통은 다음 달 몰트 · 그레인 몫에서 빠진다
  // (12차 27개월 판 무개입 12달: 끔 = 몰트 · 그레인 통 +4 · 한 번에 1통 = +1 · 2통 이상 = 0 이하). 어림: (제품 몫을 뺀 탱크 소주 + 달 순증) ÷ 통 크기, 한 번에 n통 ÷ 간격이 상한
  const sw = rulesVersionOf(s) !== 'legacy-v15' ? s.inventory.autoFill?.casksFor?.soju : undefined;
  let sojuWoodPerMonth: number | undefined;
  if (sw) {
    const every = Math.max(1, s.inventory.autoFill?.everyMonths ?? 1);
    const tankSoju = s.inventory.lots.filter((l) => l.kind === 'soju' && !l.sourced);
    const tankSojuL = tankSoju.reduce((a, l) => a + l.volumeL, 0);
    const tankSojuLPA = tankSoju.reduce((a, l) => a + l.volumeL * l.abv, 0);
    const fromTank = s.commerce.products.filter((p) => p.category === 'soju_distilled' && !p.dutyFreeOnly && autoRestockVesselNeed(s, p) === null);
    const paceLPA = fromTank.reduce((a, p) => a + productMonthlyPace(s, p) * (p.bottleMl / 1000) * p.abv, 0);
    const keepLPA = fromTank.reduce((a, p) => a + productMonthlyPace(s, p) * (p.autoRestock ?? 2) * (p.bottleMl / 1000) * p.abv, 0);
    let madeLPA = 0;
    for (const x of orderPlan(s, { steady: true })) {
      if (x.kind !== 'soju') continue;
      const r = s.production.recipes.find((y) => y.id === x.recipeId);
      const b = r ? steadyBatch(s, r) : null;
      if (b) madeLPA += b.lpa * x.feasible;
    }
    const abv = tankSojuL > 0 ? tankSojuLPA / tankSojuL : 0.45;
    const freeL = Math.max(0, tankSojuLPA - keepLPA + Math.max(0, madeLPA - paceLPA)) / abv;
    sojuWoodPerMonth = Math.min(Math.max(1, Math.floor(sw.maxCasks ?? 1)) / every, freeL / avg);
  }
  const perMonth = casksPerMonth + (sojuWoodPerMonth ?? 0);
  const months = have < tankCasks ? 0 : perMonth > 0 ? Math.floor((have - tankCasks) / perMonth) : Infinity;
  return { empty: empties.length, onOrder, casksPerMonth, tankCasks, months, leadMonths: cooperageLeadMonths(s), ...(sojuWoodPerMonth != null ? { sojuWoodPerMonth } : {}) };
}

/**
 * 위기 뒤 줄인 생산 (7차 판 완료 기록 P-PROD-61 후보, 2026-11-20) — 62개월에 몰트·그레인을 절반으로 줄인 뒤 현금이 고정비 11개월 치(80개월)·37개월 치(155개월)로
 * 회복해도 79개월 동안 되돌리라는 신호가 없었다. 지난 결산들(history.reports, 최대 120개월)에서 몰트·그레인을 지금 지시보다 많이 만든 마지막 달을 찾아
 * "줄인 지 n개월 · 현금 m개월 치 · 되돌리면 +x원/월 → 위스키 +y병/년"을 낸다. 그런 달이 없으면(늘린 적 없음·줄이지 않음) null.
 * 고정비는 `monthlyFixedCost(s)`를 부르는 쪽이 넘긴다(loans.ts와 순환 import를 피한다). 되돌리기 값은 그 달의 레시피별 배치를 지금 지시에 겹쳐(큰 쪽) productionValue로 다시 센다
 */
export interface ProductionCutback {
  /** 지금 몰트·그레인 지시 합(배치/월) */
  current: number;
  /** 줄이기 전 마지막 달에 만든 몰트·그레인 배치 */
  before: number;
  /** 지금보다 많이 만든 마지막 결산 달과, 그 뒤 줄인 채 결산한 달 수 */
  lastHigherMonth: number;
  monthsSince: number;
  /** 현금 ÷ 월 고정비 (고정비 0이면 null) */
  cashMonths: number | null;
  /** 줄이기 전으로 되돌릴 때 월 생산비 증가 · 3년 위스키 병/년 증가 */
  extraCostPerMonth: number;
  extraWhiskyBottlesPerYear: number;
  /** 그 제품군(국내 위스키·그레인·블렌디드, 면세 전용 제외) 재고 병 · 수요 속도(categoryMonthlyDemand 합 — 품절 달 제외, P-PROD-67)로 몇 개월 치(판매 기록 없으면 null) · 최근 12개월에 팔렸는데 지금 재고 0인 제품 수 */
  whiskyStock: number;
  whiskyMonths: number | null;
  soldOut: number;
  /** 재고가 바닥 — 품절이 있거나 lowStockMonths개월 치 미만. 7차 판은 2033년부터 위스키 제품이 늘 품절이었다(오너 답: "재고 쌓여서 줄이고 그대로 깜빡했다") */
  stockLow: boolean;
}
/** 화면이 "되돌려도 된다"를 띄우는 기준 — 현금이 고정비 이만큼 · 줄인 지 이만큼 지났을 때. 재고가 lowStockMonths개월 치 미만이면 더 세게 (단계 T에서 튜닝) */
export const CUTBACK_HINT = { cashMonths: 6, monthsSince: 3, lowStockMonths: 3 } as const;

export function productionCutback(s: GameState, fixedMonthly: number): ProductionCutback | null {
  const kindOf = new Map(s.production.recipes.map((r) => [r.id, r.kind] as const));
  const isWhisky = (id: string) => { const k = kindOf.get(id); return k === 'malt' || k === 'grain'; };
  const current = s.production.orders.filter((o) => isWhisky(o.recipeId)).reduce((t, o) => t + Math.max(0, o.batchesPerMonth), 0);
  const made = (r: MonthReport) => (r.production ?? []).filter((x) => isWhisky(x.recipeId)).reduce((t, x) => t + x.batches, 0);
  const last = [...s.history.reports].reverse().find((r) => made(r) > current);
  if (!last) return null;
  // 줄이기 전 배치: 그 달 레시피별 배치를 지금 지시와 겹친다(큰 쪽) — 지운 레시피는 isWhisky에서 빠지고, 지시가 없는 레시피는 더한다
  const prev = new Map((last.production ?? []).filter((x) => isWhisky(x.recipeId)).map((x) => [x.recipeId, x.batches] as const));
  const orders = s.production.orders.map((o) => ({ ...o, batchesPerMonth: Math.max(o.batchesPerMonth, prev.get(o.recipeId) ?? 0) }));
  for (const [recipeId, batches] of prev) if (!orders.some((o) => o.recipeId === recipeId)) orders.push({ recipeId, batchesPerMonth: batches });
  const now = productionValue(s);
  const back = productionValue({ ...s, production: { ...s.production, orders } });
  // 그 제품군 재고 — 속도는 공급 전망과 같은 셈(categoryMonthlyDemand: 최근 12개월 중 판매가 있었던 달 3개의 max(판매, 기록된 수요) 평균, 품절 달 제외 — #740 P-PROD-64).
  // 예전에는 최근 3개월 단순 평균이라 품절 달(판매 0)이 속도를 깎아 재고 개월이 부풀었다. 품절 제품 = 최근 12개월 안에 팔렸는데 지금 0병
  const whiskyProducts = s.commerce.products.filter((p) => isWhiskyCategory(p.category) && !p.dutyFreeOnly);
  const recent = s.history.reports.slice(-SALES_LOOKBACK.months);
  const soldOf = (id: string) => recent.reduce((t, r) => t + (r.sales.find((x) => x.productId === id)?.bottles ?? 0), 0);
  const whiskyStock = whiskyProducts.reduce((t, p) => t + p.stockBottles, 0);
  const perMonth = WHISKY_CATEGORIES.reduce((t, c) => t + (categoryMonthlyDemand(s, c) ?? 0), 0);
  const whiskyMonths = perMonth > 0 ? whiskyStock / perMonth : null;
  const soldOut = whiskyProducts.filter((p) => p.stockBottles <= 0 && soldOf(p.id) > 0).length;
  return {
    current, before: made(last), lastHigherMonth: last.month, monthsSince: s.month - last.month - 1, // 결산 달은 진행 전 달 번호 — 줄인 채 결산한 달 수
    cashMonths: fixedMonthly > 0 ? s.finance.cash / fixedMonthly : null,
    extraCostPerMonth: Math.max(0, back.costPerMonth - now.costPerMonth),
    extraWhiskyBottlesPerYear: Math.max(0, back.whiskyBottlesPerYear - now.whiskyBottlesPerYear),
    whiskyStock, whiskyMonths, soldOut,
    stockLow: soldOut > 0 || (whiskyMonths != null && whiskyMonths < CUTBACK_HINT.lowStockMonths),
  };
}

// ───────────── 탱크 대기 개월 — 남은 원액이 만들어진 달 (7차 판 중간 기록, 2026-11-20) ─────────────
// 탱크 합치기(#166)는 첫 배치 달(createdMonth)을 계속 들고 있어, 매달 통입해도 끝자리가 남으면 대기 개월이 판 처음부터 늘어난다
// (7차 판: 그레인 527L가 "20개월째"였지만 실제로는 최근 4개월 치 → 할 일이 danger로 과장됐다).
// 통입이 오래된 원액부터(FIFO) 쓴다고 보고, 남은 LPA를 그 레시피의 최근 생산(월 결산)으로 거슬러 채워 "가장 오래된 원액이 만들어진 달"을 어림한다.
// 결산 기록 밖(120개월 전)이거나 레시피를 모르면 createdMonth를 쓴다. 상태를 바꾸지 않는다(화면 전용)

/** 자사 몰트·그레인 탱크 로트 하나의 대기 개월(FIFO 어림) */
export function tankLotWaitMonths(s: GameState, l: SpiritLot): number {
  if (!l.recipeId) return s.month - l.createdMonth;
  let need = l.volumeL * l.abv;
  let oldest = s.month;
  for (let i = s.history.reports.length - 1; i >= 0 && need > 1e-6; i--) {
    const r = s.history.reports[i]!;
    if (r.month < l.createdMonth) break;
    need -= (r.production ?? []).filter((x) => x.recipeId === l.recipeId).reduce((t, x) => t + x.lpa, 0);
    oldest = r.month;
  }
  if (need > 1e-6) oldest = l.createdMonth; // 기록으로 다 못 채웠다 — 첫 배치 달까지 거슬러 간 것으로 본다
  return s.month - Math.max(oldest, l.createdMonth);
}

/** 자사 몰트·그레인 탱크 중 가장 오래 기다린 원액의 대기 개월(FIFO 어림) — 탱크가 비었으면 0 */
export function tankWaitMonths(s: GameState): number {
  const lots = s.inventory.lots.filter((l) => (l.kind === 'malt' || l.kind === 'grain') && !l.sourced);
  return lots.length ? Math.max(...lots.map((l) => tankLotWaitMonths(s, l))) : 0;
}

// ───────────── 증산 전망 (#271 단계 T 진입 조건 · #272 형태, 2026-11-11 — 후반 확인 판 오너 답 "늘려봐야 기다리려면 한참 걸려 소용없다(오판)") ─────────────
// P8 표준 규모 10시드: 120개월(판 끝 5년 전)에 몰트를 4 → 6배치로 늘려도 15년 순자산 +3.73억(현금 +2.47억), 처음부터면 +18.26억.
// 한계는 생산비가 아니라 숙성고 자리(8배치부터 150자리가 찬다)와 증류기다. 생산 지시 칸에 "얼마나 더 돌릴 수 있나 · 판 끝까지 얼마 · 언제까지 늘려도 회수되나"를 보인다.
// 새 경제 모델을 만들지 않는다 — 병당 이익·병 수는 recipeEconomics(1년·3년 숙성 손익표)를, 설비 여유는 capacityReport를 그대로 쓴다. 상태를 바꾸지 않는다

/** 증산 전망의 숙성 회전 가정 — 통 하나가 숙성고 자리를 차지하는 개월(3년 표기로 병입) */
export const RAMP_HOLD_MONTHS = 36;

export interface RampHorizon {
  /** 숙성 개월(병입 시점) — 12 = 1년 표기, 36 = 3년 표기 */
  months: number;
  bottlesPerBatch: number;
  /** 병당 이익(원액·통·보관·병입·유통 뺀 값, recipeEconomics) */
  margin: number;
  /** 지금부터 판 끝까지 매달 1배치를 더 만들 때 판 끝 전에 병입할 수 있는 병 수·이익(만든 만큼 판다고 볼 때). 판 끝이 없으면 null */
  bottlesToEnd: number | null;
  profitToEnd: number | null;
  /** 판 끝에 아직 숙성 중인 배치(마지막 months개월분)의 현물 평가액 — 순자산이 원액을 세는 방식(spotBidPerLPA)과 같다. 판 끝이 없으면 null */
  tailValue: number | null;
  /** 판 끝 이 개월 전까지 늘리면 판 안에 회수된다 — 팔린 병의 이익 ≥ 판 끝에 아직 숙성 중인 배치의 원가(평가액은 0으로 보수적).
   *  판 끝이 없는 판(샌드박스)에서는 같은 값이 "늘린 뒤 이 개월이면 누적 손익이 원가를 넘는다"는 뜻이다. 이익이 없으면 null */
  recoverMonths: number | null;
}

export interface RampOutlook {
  recipeId: string;
  name: string;
  /** 배치 1회 원료·에너지 */
  costPerBatch: number;
  /** 배치 1회를 63.5%로 통입할 때 200L 통 수 */
  casksPerBatch: number;
  /** 숙성고가 3년 회전으로 더 받을 수 있는 배치/월 — 지금 생산 지시와 위스키가 아닌 통(소주 숙성 등)을 뺀 자리 */
  warehouseBatches: number;
  /** 증류기·발효조·디스틸러가 더 받을 수 있는 배치/월 */
  equipmentBatches: number;
  /** 둘 중 작은 쪽 */
  headroomBatches: number;
  /** 지금 숙성고 빈 자리(통이 없는 자리)와 빈 나무 통 수(옹기·아는 오염 통 제외 — 할 일 "통입 대기"의 "빈 나무 통"과 같은 셈, 8차 판 전 점검) — 빈 통도 자리를 차지하지만 새 원액을 담을 수 있다 */
  freeSlots: number;
  emptyCasks: number;
  /** 판 끝까지 남은 개월(시나리오만) */
  monthsLeft: number | null;
  /** 지금부터 판 끝까지 매달 1배치를 더 만들 때 원료·에너지 합계와 필요한 200L 통 수. 판 끝이 없으면 null */
  costToEnd: number | null;
  casksToEnd: number | null;
  horizons: RampHorizon[];
}

/** 몰트를 한 배치 더 돌릴 때의 전망 — 생산 지시가 있는 몰트 레시피(없으면 첫 몰트 레시피). 몰트 레시피·증류기가 없으면 null */
export function rampOutlook(s: GameState): RampOutlook | null {
  const malts = s.production.recipes.filter((r) => r.kind === 'malt');
  const r = malts.find((x) => s.production.orders.some((o) => o.recipeId === x.id && o.batchesPerMonth > 0)) ?? malts[0];
  if (!r) return null;
  const b = steadyBatch(s, r);
  if (!b || b.lpa <= 0) return null;
  const sizeL = CASKS.ex_bourbon_barrel.sizeL;
  const casksPerBatch = b.lpa / ENTRY_ABV / sizeL;
  // 숙성고: 지금 생산 지시(몰트·그레인)가 3년 회전으로 차지할 자리 + 위스키가 아닌 원액이 든 통 → 남는 자리를 배치로
  let whiskyBatches = 0;
  for (const o of s.production.orders) {
    const x = s.production.recipes.find((y) => y.id === o.recipeId);
    if (!x || (x.kind !== 'malt' && x.kind !== 'grain') || o.batchesPerMonth <= 0) continue;
    const pb = steadyBatch(s, x);
    if (pb) whiskyBatches += (o.batchesPerMonth * pb.lpa) / ENTRY_ABV / sizeL;
  }
  const capacity = warehouseCapacity(s);
  const otherCasks = s.inventory.casks.filter((c) => c.contents && c.contents.kind !== 'malt' && c.contents.kind !== 'grain').length;
  const slotsPerBatch = casksPerBatch * RAMP_HOLD_MONTHS;
  const warehouseBatches = Math.max(0, Math.floor((capacity - otherCasks - whiskyBatches * RAMP_HOLD_MONTHS) / slotsPerBatch));
  // 설비: 이 레시피의 증류기 회차 · 발효조 일수 · 디스틸러 회차
  const cap = capacityReport(s);
  const still = cap.stills.find((x) => x.id === r.stillId);
  const room = (free: number, per: number) => (per > 0 ? Math.max(0, Math.floor(free / per)) : Infinity);
  const equipmentBatches = Math.min(
    still ? room(still.cap - still.used, r.runs) : 0,
    room(cap.fermenterDaysCap - cap.fermenterDaysUsed, r.fermentDays + 2),
    room(cap.distillerRunsCap - cap.distillerRunsUsed, r.runs),
  );
  const monthsLeft = s.scenario ? Math.max(0, s.scenario.goal.months - s.month) : null;
  const allIn = b.cost + CASKS.ex_bourbon_barrel.price * CASK_COST_SHARE_PER_FILL * casksPerBatch;
  const rows = recipeEconomics(s, r).filter((row) => row.months > 0);
  // 판 끝 평가액: k개월 숙성한 1배치의 현물가(표준 조건 숙성 — 손익표와 같은 통·기후). 가장 긴 숙성까지 한 번만 숙성시키며 모은다
  const tailMonths = monthsLeft != null ? Math.min(monthsLeft, Math.max(0, ...rows.map((x) => x.months))) : 0;
  const batchValueAt = tailMonths > 0 ? agedBatchValues(s, r, b, tailMonths) : [];
  const horizons: RampHorizon[] = rows.map((row) => {
    const perBatch = row.bottlesPerBatch * row.margin;
    const sold = monthsLeft != null ? Math.max(0, monthsLeft - row.months) : null;
    const tail = monthsLeft != null ? Math.min(monthsLeft, row.months) : 0;
    return {
      months: row.months, bottlesPerBatch: row.bottlesPerBatch, margin: row.margin,
      bottlesToEnd: sold != null ? sold * row.bottlesPerBatch : null,
      profitToEnd: sold != null ? Math.round(sold * perBatch) : null,
      tailValue: monthsLeft != null ? Math.round(batchValueAt.slice(0, tail).reduce((a, v) => a + v, 0)) : null,
      recoverMonths: perBatch > 0 ? Math.ceil(row.months * (1 + allIn / perBatch)) : null,
    };
  });
  const eq = Number.isFinite(equipmentBatches) ? equipmentBatches : 0;
  return {
    recipeId: r.id, name: r.name, costPerBatch: Math.round(b.cost), casksPerBatch, warehouseBatches, equipmentBatches: eq, headroomBatches: Math.min(warehouseBatches, eq),
    freeSlots: Math.max(0, capacity - slotsUsed(s)) /* #360 칸 */, emptyCasks: s.inventory.casks.filter((c) => !c.contents && vesselMaterial(c) === 'wood' && !c.contaminationKnown).length,
    monthsLeft, costToEnd: monthsLeft != null ? Math.round(monthsLeft * b.cost) : null, casksToEnd: monthsLeft != null ? Math.ceil(monthsLeft * casksPerBatch) : null, horizons,
  };
}

/**
 * 탱크 소주까지 센 소주 재고 (7차 판 P-PROD-62 후보, 2026-11-20) — 할 일의 "소주 재고 n개월 치"는 제품 재고만 센다. 7차 판은 탱크에 소주 7,194L(62개월)·5,423L(155개월)
 * = 지금 판매로 약 22·36개월 치가 병입되지 않은 채 있었는데 1.7·2.6개월 치로 보였다. 탱크 소주를 표준 병(375ml·25%)으로 환산해 더한다.
 * 판매 = 최근 3개월 평균(국내 증류식 소주 제품, 면세 전용 제외 — alerts.ts stockMonths와 같은 셈). 상태 불변
 */
export interface SojuSupply {
  productBottles: number;
  tankL: number;
  /** 탱크 소주를 표준 병(STANDARD_BOTTLE.soju)으로 환산 */
  tankBottles: number;
  /** 최근 3개월 평균 판매 병/월 */
  perMonth: number;
  /** [P10-5] 최근 3개월 평균 판매 **수요** 병/월(재고가 모자라 못 판 병 포함 — 결산 `demandBottles` + 판매 전 품절 달의 `stockoutDemand`) */
  demandPerMonth: number;
  /** (제품 + 탱크) ÷ 월 수요(최근 3개월 — `demandPerMonth`, 판매가 더 크면 판매) — 둘 다 0이면 null. [P-PROD-81] 판매로 세면 품절이 이어진 달에 개월 치가 부풀어 「소주 과잉」과 「소주 생산 < 수요」가 같은 달에 함께 떴다(ARCH 부분 판 P1 · 10차 70 → 76개월) */
  months: number | null;
  /** 지금 소주 지시로 매달 새로 생기는 병(정상 배치·표준 병 환산)과 그 원료·에너지 */
  madeBottlesPerMonth: number;
  /** [P-PROD-81] 소주 레시피 1배치(정상 배치 · 표준 병 환산) — 지시가 있는 첫 소주 레시피, 없으면 첫 소주 레시피. 소주 레시피가 없으면 null */
  bottlesPerBatch: number | null;
  costPerMonth: number;
  /** 소주 1배치 원료·에너지 — 지시를 1 줄일 때 아끼는 돈 */
  costPerBatch: number | null;
}
/** 화면이 경고하는 문턱 — 병입하지 않은 소주까지 이만큼 개월 치를 넘으면 (단계 T에서 튜닝) */
export const SOJU_STOCK_WARN_MONTHS = 12;

/** [P10-5] 소주 생산이 판매 수요보다 이만큼 적으면 알린다(생산 ÷ 수요) `[튜닝]` */
export const SOJU_SHORT_RATIO = 0.9;
export function sojuSupply(s: GameState): SojuSupply {
  const bottleLPA = (STANDARD_BOTTLE.soju.bottleMl / 1000) * STANDARD_BOTTLE.soju.abv;
  const products = s.commerce.products.filter((p) => p.category === 'soju_distilled' && !p.dutyFreeOnly);
  const ids = new Set(products.map((p) => p.id));
  const productBottles = products.reduce((t, p) => t + p.stockBottles, 0);
  const lots = s.inventory.lots.filter((l) => l.kind === 'soju');
  const tankL = lots.reduce((t, l) => t + l.volumeL, 0);
  const tankBottles = Math.floor(lots.reduce((t, l) => t + l.volumeL * l.abv, 0) / bottleLPA);
  const recent = s.history.reports.slice(-3);
  const perMonth = recent.length ? recent.reduce((t, r) => t + r.sales.filter((x) => ids.has(x.productId)).reduce((u, x) => u + x.bottles, 0), 0) / recent.length : 0;
  // [P-PROD-81 ④] 판매 전에 재고가 0이던 달은 `sales`에 줄이 없다 — 그달 못 판 수요는 결산 `stockoutDemand`(MKT [결정 #410] T8)에 있다. 둘을 더한다
  const demandPerMonth = recent.length ? recent.reduce((t, r) => t + r.sales.filter((x) => ids.has(x.productId)).reduce((u, x) => u + (x.demandBottles ?? x.bottles), 0) + (r.stockoutDemand ?? []).filter((x) => ids.has(x.productId)).reduce((u, x) => u + x.bottles, 0), 0) / recent.length : 0;
  let made = 0;
  let cost = 0;
  let costPerBatch: number | null = null;
  for (const x of orderPlan(s, { steady: true })) {
    if (x.kind !== 'soju') continue;
    const r = s.production.recipes.find((y) => y.id === x.recipeId);
    const b = r ? steadyBatch(s, r) : null;
    if (!b) continue;
    made += (x.feasible * b.lpa) / bottleLPA;
    cost += x.feasible * b.cost;
    costPerBatch ??= Math.round(b.cost);
  }
  const ordered = s.production.orders.find((o) => o.batchesPerMonth > 0 && s.production.recipes.find((r) => r.id === o.recipeId)?.kind === 'soju');
  const sojuRecipe = s.production.recipes.find((r) => r.id === ordered?.recipeId) ?? s.production.recipes.find((r) => r.kind === 'soju');
  const one = sojuRecipe ? steadyBatch(s, sojuRecipe) : null;
  return {
    productBottles, tankL, tankBottles, perMonth, demandPerMonth,
    months: Math.max(demandPerMonth, perMonth) > 0 ? (productBottles + tankBottles) / Math.max(demandPerMonth, perMonth) : null,
    madeBottlesPerMonth: Math.round(made), costPerMonth: Math.round(cost), costPerBatch,
    bottlesPerBatch: one ? Math.round(one.lpa / bottleLPA) : null,
  };
}

/** [P-PROD-81] 소주 지시가 0일 때 소주(탱크 + 제품)가 이 개월 치 아래면 「다시 올려라」를 알린다 `[튜닝]` — 「소주 과잉」(SOJU_STOCK_WARN_MONTHS)과 짝 */
export const SOJU_RESTART_MONTHS = 4;
/** [P-PROD-81] 지시로 만드는 병 < 수요 × SOJU_SHORT_RATIO이고 소주가 이 개월 치 아래면 「생산 < 수요」를 할 일로 `[튜닝]` */
export const SOJU_SHORT_STOCK_MONTHS = 3;
/** 이 개월 치 아래면 warn(곧 바닥) `[튜닝]` */
export const SOJU_LOW_WARN_MONTHS = 2;

/**
 * [P-PROD-81] 소주 공급 할 일 — 10차 판: 「소주 과잉 — 지시를 1 줄이면」을 따라 지시를 0으로 내린 뒤 다시 올리라는 신호가 없어 16 · 5달 소주를 만들지 않았고,
 * 후반에는 「소주 생산 < 수요」가 생산 화면 한 줄뿐이라 결품이 컸다. 둘을 한 줄로(같은 할 일 id):
 * - zero: 소주 지시가 없고 소주가 SOJU_RESTART_MONTHS 아래
 * - short: 지시는 있지만 지시로 만드는 병 < 수요 × SOJU_SHORT_RATIO이고 소주가 SOJU_SHORT_STOCK_MONTHS 아래
 * 개월 치는 (탱크 + 제품) ÷ 최근 3개월 수요(못 판 병 포함 — 판매만 세면 결품 달에 개월이 부푼다). 소주 제품이 없거나 수요가 0이면 null. 상태를 바꾸지 않는다
 */
export function sojuSupplyAlert(s: GameState): { kind: 'zero' | 'short'; level: 'info' | 'warn'; months: number; demand: number; made: number; perBatch: number | null } | null {
  const v = sojuSupply(s);
  const demand = Math.max(v.demandPerMonth, v.perMonth);
  if (!(demand > 0) || v.months == null) return null;
  const months = v.months; // 「소주 과잉」과 같은 개월 치(수요 기준)
  const out = (kind: 'zero' | 'short', level: 'info' | 'warn') => ({ kind, level, months, demand: Math.round(demand), made: v.madeBottlesPerMonth, perBatch: v.bottlesPerBatch });
  const hasOrder = s.production.orders.some((o) => o.batchesPerMonth > 0 && s.production.recipes.find((r) => r.id === o.recipeId)?.kind === 'soju');
  // 이번 달 결산에서 소주 제품이 품절(재고 0 · 수요 있음)이면 warn
  const last = s.history.reports.at(-1);
  const sojuIds = new Set(s.commerce.products.filter((p) => p.category === 'soju_distilled' && !p.dutyFreeOnly).map((p) => p.id));
  const outNow = s.commerce.products.some((p) => sojuIds.has(p.id) && p.stockBottles <= 0 && (last?.sales.some((x) => x.productId === p.id && (x.demandBottles ?? x.bottles) > 0) ?? false));
  if (!hasOrder) return months < SOJU_RESTART_MONTHS ? out('zero', months < SOJU_LOW_WARN_MONTHS || outNow ? 'warn' : 'info') : null;
  if (v.madeBottlesPerMonth < demand * SOJU_SHORT_RATIO && months < SOJU_SHORT_STOCK_MONTHS) return out('short', months < SOJU_LOW_WARN_MONTHS || outNow ? 'warn' : 'info');
  return null;
}

/** 1배치를 표준 조건(새 ex-버번 배럴·입지 연평균 기후)에서 0…n−1개월 숙성했을 때의 현물 평가액 — [k] = k개월 숙성. 상태를 바꾸지 않는다 */
function agedBatchValues(s: GameState, r: Recipe, b: { lpa: number; volumeL: number; abv: number; cost: number; flavor: SpiritLot['flavor'] }, n: number): number[] {
  const site = siteOf(s);
  const climate = { tempC: site.tempC.reduce((a, x) => a + x, 0) / 12, humidity: site.humidity.reduce((a, x) => a + x, 0) / 12 };
  const def = CASKS.ex_bourbon_barrel;
  const entry = Math.min(ENTRY_ABV, b.abv);
  const lot: SpiritLot = {
    id: '__ramp', name: r.name, kind: r.kind, volumeL: def.sizeL, abv: entry, flavor: b.flavor, createdMonth: s.month, oakMonths: 0, sourced: false, costPerLPA: b.cost / b.lpa, recipeId: r.id,
    ...(r.mashBill.length ? { mashShare: Object.fromEntries(r.mashBill.map((m) => [m.ingredientId, m.ratio])) } : {}),
  };
  let cask: Cask & { contents: SpiritLot } = { id: '__ramp', typeId: def.id, sizeL: def.sizeL, wood: def.wood, activity: def.activity, seasoning: def.seasoning, fills: 0, recharCount: 0, char: def.char, contents: lot };
  const caskLPA = def.sizeL * entry;
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const l = cask.contents;
    out.push(b.lpa * ((l.volumeL * l.abv) / caskLPA) * spotBidPerLPA(s, l));
    cask = matureCask(cask, climate, { control: 0 }).cask as typeof cask;
  }
  return out;
}

/** 위스키 수출 속도(병/년) — 최근 3개월 수출 판매와 수입사 수요(위스키 범주 제품). 수출 기록이 없으면 null */
export function whiskyExportPace(s: GameState): { bottles: number; demand: number } | null {
  const ids = new Set([...s.commerce.products, ...(s.commerce.productArchive ?? [])].filter((p) => WHISKY_CATEGORIES.includes(p.category)).map((p) => p.id));
  const recent = s.history.reports.slice(-3);
  const ex = recent.flatMap((x) => x.exports ?? []).filter((x) => ids.has(x.productId));
  if (!recent.length || !ex.length) return null;
  const per = (f: (x: (typeof ex)[number]) => number) => Math.round((ex.reduce((a, x) => a + f(x), 0) / recent.length) * 12);
  return { bottles: per((x) => x.bottles), demand: per((x) => Math.max(x.bottles, x.demandBottles)) };
}


// ───────────── 자동 최적 가격 (#200, 3차 MVP 플레이테스트 오너 요청·선택 "이번 달 이익 최대") ─────────────
// 토글을 켠 제품은 매달 판매 직전에 값을 정한다 — 판매 화면의 가격 비교(priceOptions)와 같은 식으로, 이번 달 **국내 진열 전체**의 공헌이익
// (각 제품 팔 수 있는 양 × 병당 공헌이익의 합, #220)이 가장 큰 값. 재고가 적으면 올리고 많으면 내린다. 병당 손해 나는 값은 고르지 않는다. 3차 판은 입력 실수로 위스키를 권장가의 1/3에 10개월 팔았다

/**
 * 제품 품질을 "아는 품질"로 바꾼 상태 사본 (F5d ①·④, 결정 #328·#338 — PROD 몫). 고르는 쪽(권장가·자동 가격·가격표)은 이 사본으로 수요를 셈하고,
 * 실제 판매(market.ts 틱)는 참 상태 그대로 — 추정과 실적이 어긋나면 리뷰 갱신(MKT F5d-2)이 좁힌다. 옛 판·F5d 전 제품은 참값 그대로라 출력이 같다
 */
export function withKnownQuality<T extends GameState>(s: T): T {
  if (!hidesProductQuality(s) || !s.commerce.products.some((p) => p.qualityKnown)) return s;
  return { ...s, commerce: { ...s.commerce, products: s.commerce.products.map((p) => (p.qualityKnown ? { ...p, quality: knownProductQuality(s, p).q } : p)) } };
}

/** 지금 권장 출고가 — 품질·숙성·주세 경감으로 정해진다(판매 화면의 "권장"과 같은 값). 품질은 아는 품질(F5d ① — 옛 판·F5d 전 제품은 참값) */
export function currentSuggested(s: GameState, p: Product): number {
  const region = regionOf(s);
  const oak = isWhiskyCategory(p.category) ? p.oakMonths ?? (p.ageYears ?? 0) * 12 : null;
  return suggestedPrice(region, p.category, p.bottleMl, knownProductQuality(s, p).q, oak, p.abv, traditionalTaxFactor(region, p.traditional, s.commerce.traditionalReleasedL, s.commerce.traditionalPrevYearL), { oakMonths: p.oakMonths, restMonths: p.restMonths });
}

/** 자동 가격 후보 — 권장 출고가의 0.6~2배 + 지금 값 */
export const AUTO_PRICE_FACTORS = [0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2] as const;

/** 이번 달 이익이 가장 큰 출고가 — 이익이 나는 값이 없으면 null(지금 값을 그대로 둔다). 면세 한정판·재고 없는 제품은 null */
export function bestAutoPrice(s: GameState, p: Product, monthOfYear = calendar(s).monthOfYear): number | null {
  if (p.dutyFreeOnly || p.stockBottles <= 0 || p.price <= 0) return null;
  const base = currentSuggested(s, p);
  const prices = [...new Set([p.price, ...AUTO_PRICE_FACTORS.map((f) => Math.max(100, Math.round((base * f) / 100) * 100))])];
  // F5d ④: 고를 때는 아는 품질로 투영한 상태(형제 제품 포함 — 같은 범주 수요 나눔도 아는 품질로)
  const ks = withKnownQuality(s);
  const kp = ks.commerce.products.find((x) => x.id === p.id) ?? p;
  const opts = priceOptions(ks, kp, monthOfYear, prices.map((x) => x / p.price));
  // 국내 진열 전체 공헌이 가장 큰 값 (#212 · #220, 4차 플레이테스트 MKT 분석): 같은 범주 제품끼리 손님을 나누므로
  // 한 제품 값을 내려 늘어난 판매의 상당 부분은 형제 제품에서 온다 — 제품 혼자의 공헌으로 고르면 값을 너무 내린다.
  // 이 제품 자신의 공헌이 0 이하인 값(병당 손해 · 하나도 안 팔림)은 고르지 않는다 — 형제를 위해 한 제품을 사실상 내리는 일을 막는다
  let best: (typeof opts)[number] | null = null;
  for (const o of opts) if (o.contribution > 0 && (!best || o.lineupContribution > best.lineupContribution)) best = o;
  return best?.price ?? null;
}

/** 자동 가격 수렴 반복의 최대 회차 ([결정 #298]) */
export const AUTO_PRICE_MAX_ROUNDS = 3;

/** 자동 가격을 정하는 순서 — 제품 id 순(배열 순서와 무관한 고정 순서, [제안 P-ARCH-54]) */
export const autoPriceOrder = (s: GameState): Product[] =>
  s.commerce.products.filter((p) => p.autoPrice).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/**
 * 판매 직전(틱 5단계 맨 앞): 자동 가격을 켠 제품의 값을 **id 순으로 차례로**(앞 제품의 새 값을 보며) 정하고, 한 바퀴에 바뀐 값이 없을 때까지
 * 되풀이한다 — Gauss-Seidel 수렴 (S6 — [결정 #295] · [결정 #298] 수정안 [제안 P-ARCH-54], architecture §10.9 ④).
 * 배열 순서가 결과를 바꾸지 않는다(TECH-01). 같은 형제의 공통 목적함수(진열 공헌)를 좌표 상승으로 올린다 — 공유 스냅샷(Jacobi)은 형제가 함께 과하게 내렸다.
 * **마지막 바퀴 규칙:** 3바퀴째에도 바뀌면 3바퀴째 값으로 끝낸다. 돌려주는 값 = 쓴 바퀴 수
 */
export function applyAutoPrices(s: GameState, monthOfYear = calendar(s).monthOfYear): number {
  const order = autoPriceOrder(s);
  for (let round = 1; round <= AUTO_PRICE_MAX_ROUNDS; round++) {
    let changed = false;
    for (const p of order) { const v = bestAutoPrice(s, p, monthOfYear); if (v != null && v !== p.price) { p.price = v; changed = true; } }
    if (!changed) return round;
  }
  return AUTO_PRICE_MAX_ROUNDS;
}


// ───────────── 자동 납품(재고 자동 보충) (#206, 2026-11-09 오너 요청) ─────────────
// 토글을 켠 제품은 매달 판매 직전에 재고가 "n개월분" 아래면 원액을 골라 그 제품에 재고 보충(restock)한다 — 결품이 나지 않게.
// 소주·진·고량주: 탱크 원액, 오래된 것부터(먼저 만든 것부터). 위스키: 그 제품의 숙성 표기(n년)를 채운 통 중 **표기에 가장 가까운(어린) 통부터**
// (오너 선택 — 오래된 통은 플래그십 후보로 아낀다). 병·도수·포장·피니시는 제품 그대로이고, 품질·향은 재고 보충과 같은 가중 평균이다.
// 원액이 모자라면 있는 만큼, 현금이 모자라면 건너뛴다. 봇은 쓰지 않는다

/** 결산표 비용 항목 이름 */
export const AUTO_RESTOCK_EXPENSE = '자동 납품 병입';
/** 자동 납품 목표 — 몇 개월분 재고를 유지할지 */
export const AUTO_RESTOCK_MONTHS = [1, 2, 3, 6] as const;

/** 범주 → 원액 주종 (자동 납품을 지원하는 범주만). 블렌디드·몰트 스피릿·기타는 지원하지 않는다 */
export const RESTOCK_KIND: Partial<Record<ProductCategory, SpiritKind>> = { soju_distilled: 'soju', gin: 'gin', baijiu: 'baijiu', whisky: 'malt', grain_whisky: 'grain' };
/**
 * [결정 #370] v16: 뉴본(몰트 스피릿 · 통에서 쉬지 않은 제품 — `oakMonths` 0)은 같은 레시피 탱크 원액(몰트 · 그레인)으로 자동 납품한다.
 * 레시피 기록(`recipeIds`)이 있는 제품만 — 기록이 없으면 몰트 · 그레인을 가려 쓸 수 없다. 통에서 쉰 몰트 스피릿(oak > 0)은 범위 밖(통 규칙을 따로 정해야 한다).
 * `s`를 주지 않으면(화면 호출) 판 규칙은 보지 않는다 — 옛 판의 켜기는 `setAutoRestock`이 막는다
 */
export const newmakeRestock = (p: Pick<Product, 'category' | 'oakMonths' | 'recipeIds'>, s?: Pick<GameState, 'rulesVersion'>): boolean =>
  p.category === 'malt_spirit' && (p.oakMonths ?? 0) === 0 && !!p.recipeIds?.length && (!s || rulesVersionOf(s) !== 'legacy-v15');
/**
 * [결정 #399 C] 블렌디드 위스키 자동 납품 — 첫 병입 비율(`restockMix`)이 있는 v16 제품만. 레시피마다 그 비율대로 몰트 · 그레인 통을 함께 고른다.
 * `s`를 주지 않으면(화면 호출) 판 규칙은 보지 않는다
 */
export const blendedRestock = (p: Pick<Product, 'category' | 'restockMix'>, s?: Pick<GameState, 'rulesVersion'>): boolean =>
  p.category === 'blended_whisky' && !!p.restockMix?.length && (!s || rulesVersionOf(s) !== 'legacy-v15');
export const autoRestockSupported = (p: Product, s?: Pick<GameState, 'rulesVersion'>): boolean => !p.dutyFreeOnly && (!!RESTOCK_KIND[p.category] || newmakeRestock(p, s) || blendedRestock(p, s));
/**
 * [결정 #370] 뉴본 자동 납품이 한 달에 쓰는 탱크 원액(L) 어림 — 화면 "탱크 몰트를 월 약 n L 쓴다 — 그만큼 통입할 원액이 준다"(MKT 판매 줄).
 * 판매 기대(`productMonthlyPace`) × 병당 알코올 ÷ 쓸 탱크 원액의 평균 도수(없으면 통입 도수 기준 63.5%). 뉴본이 아니면 null. 상태를 바꾸지 않는다
 */
export function newmakeTankUseL(s: GameState, p: Product, monthOfYear = calendar(s).monthOfYear): number | null {
  if (!newmakeRestock(p, s)) return null;
  const lots = autoRestockSources(s, p).map((x) => x.lot);
  const vol = lots.reduce((t, l) => t + l.volumeL, 0);
  const abv = vol > 0 ? lots.reduce((t, l) => t + l.volumeL * l.abv, 0) / vol : 0.635;
  return (productMonthlyPace(s, p, monthOfYear) * (p.bottleMl / 1000) * p.abv) / abv;
}

/** 이 제품의 한 달 판매 기대 — 이번 달 수요(같은 범주 나눔 반영, 품절이면 혼자일 때)와 최근 3개월 판매 중 큰 값 */
export function productMonthlyPace(s: GameState, p: Product, monthOfYear = calendar(s).monthOfYear): number {
  // [결정 #544 ③ · b1] 품절 제품은 「혼자 팔 때 수요」(demandFor(…, 1))가 아니라 재고 있는 같은 범주 제품과 나눈 수요(MKT `restockedDemand` — 판매 화면 「다시 채우면」과 같은 셈).
  // 오너 1판 「3년」: 혼자 팔 때 수요로 목표 938병 · 판매 평균 월 7병 — 다시 채울 때 숙성 통을 한꺼번에 가져갔다
  const d = domesticDemands(s, monthOfYear).get(p.id)?.demandBottles ?? restockedDemand(s, p, monthOfYear).demandBottles;
  const rs = s.history.reports.slice(-3);
  const sold = rs.length ? rs.reduce((t, r) => t + r.sales.filter((x) => x.productId === p.id).reduce((u, x) => u + x.bottles, 0), 0) / rs.length : 0;
  return Math.max(d, sold);
}

/**
 * 자동 경로의 플래그십 후보 보호 (#252 → 캐스크 태그 #260·#249 ②, 2026-11-11). 후반 확인 판: 2·3년 표기 제품의 자동 납품이 "어린 통부터" 쓰다
 * 소비가 공급을 넘자 12년 후보 통까지 다 써 플래그십을 놓쳤다(오너 "몰랐다, 장기 숙성용 캐스크가 모두 소진되어 곤란").
 * 이제 보호는 **태그 한 곳**이다 — 숨은 "가장 오래된 4통" 대신 보이는 "플래그십 예비" 태그(`tags.ts reserveCaskIds`, 통 수 = `PROD_TUNING.flagshipReserve`)와
 * 플레이어가 붙인 "보호" 태그를 자동 납품이 쓰지 않는다. 플래그십 예비만은 #252처럼 **표기가 플래그십 숙성보다 짧은 제품**에만 건다 —
 * 플래그십 표기 제품의 보충은 예비 통이 바로 쓸 곳이다. 손으로 병입·맡기기는 그대로 쓸 수 있다(맡기기 태그 효과는 MKT 몫)
 */
export function flagshipGuard(s: GameState, p: Pick<Product, 'ageYears'>): boolean {
  if (!s.scenario) return false;
  if (campaignWon(s)) return false;
  return (p.ageYears ?? 0) * 12 < campaignMinOakMonths(s);
}

/** 플래그십 예비 통 — `tags.ts reserveCaskIds`와 같다(보호 계산은 태그 한 곳). 옛 이름은 ARCH `tags.test.ts`(#260 "손대지 않으면 #252와 같다")가 쓴다 */
export const flagshipReserve = (s: GameState): Set<string> => reserveCaskIds(s);

/** 이 제품의 자동 납품이 쓰지 않는 통 — 보호 태그가 붙은 통(#249 ②). 플래그십 표기 제품이면 "플래그십 예비"만으로 보호된 통은 쓴다 */
export function autoRestockExcluded(s: GameState, p: Pick<Product, 'ageYears'>): Set<string> {
  const out = protectedCaskIds(s);
  if (flagshipGuard(s, p) || !out.size) return out;
  // 다른 보호 태그(플레이어가 붙인 것)가 없는 예비 통만 푼다
  for (const id of reserveCaskIds(s)) {
    const c = s.inventory.casks.find((x) => x.id === id);
    const own = (c?.contents?.tagIds ?? []).some((t) => t !== FLAGSHIP_RESERVE_TAG && tagDef(s, t)?.effect === 'protect');
    if (!own) out.delete(id);
  }
  return out;
}

/** 이 제품의 자동 납품에서 "플래그십 예비"로 보호 중인 통 수(표기 하한을 채운 통) — 할 일 문구용 */
export function guardedFlagshipCasks(s: GameState, p: Product): number {
  if (!isWhiskyCategory(p.category) || !flagshipGuard(s, p)) return 0;
  const minOak = autoRestockFloor(s, p);
  const reserve = reserveCaskIds(s);
  return s.inventory.casks.filter((c) => reserve.has(c.id) && c.contents!.oakMonths >= minOak).length;
}

/** [결정 #399] 위스키 제품의 「통 범위」 설정 — v16 · 위스키 범주 · `oak` 원액만. 없으면 null(지금 규칙) */
export function whiskyRange(s: Pick<GameState, 'rulesVersion'>, p: Partial<Pick<Product, 'category' | 'autoRestockSource'>>): NonNullable<Product['autoRestockSource']> | null {
  const src = p.autoRestockSource;
  if (!src || src.vessel !== 'oak' || !p.category || !isWhiskyCategory(p.category) || rulesVersionOf(s) === 'legacy-v15') return null;
  return src;
}
/** [결정 #399] 자동 납품이 쓸 통의 상한(목재 개월 · 이하) — 고르지 않으면 Infinity(지금 동작) */
export const autoRestockCeiling = (s: Pick<GameState, 'rulesVersion'>, p: Partial<Pick<Product, 'category' | 'autoRestockSource'>>): number => whiskyRange(s, p)?.maxMonths ?? Infinity;

/**
 * 자동 납품이 쓸 통의 최소 숙성(개월) — 플레이어가 정한 하한(#267), 없으면 제품 표기 연수(없으면 법정 숙성).
 * 표기 하한 함정(후반 확인 판 ARCH §7.21): 오래된 통으로 처음 병입한 제품(예: 6년 표기)은 하한이 표기와 같아 자동 납품이 가장 오래된 통만 가져갔다
 */
export function autoRestockFloor(s: GameState, p: Pick<Product, 'ageYears' | 'autoRestockMinMonths'> & Partial<Pick<Product, 'category' | 'autoRestockSource'>>): number {
  const legal = whiskyMinMonths(regionOf(s).whisky);
  const label = p.ageYears ? p.ageYears * 12 : legal;
  // [결정 #399] 플레이어가 고른 통 범위(하한)가 먼저 — 옛 하한(#267)은 읽기만 남는다
  const range = whiskyRange(s, p);
  if (range) return Math.max(legal, range.months);
  // 표기보다 높게도 고를 수 있다 (#297 ② — "1년 표기 제품도 3년 통으로만"). 표기는 보충해도 내려가지 않는다(더 오래된 통뿐)
  return p.autoRestockMinMonths != null ? Math.max(legal, p.autoRestockMinMonths) : label;
}

/**
 * 자동 납품 통 다툼 (#297 ① — MGT P-MGT-45): 이 제품(짧은 하한)의 자동 납품이 이번 달 어린 통을 가져가려 하는데,
 * 같은 범주·같은 피니시이고 하한이 더 긴 다른 자동 납품 제품이 **지금 통이 모자라 못 채우는** 달이면 그 제품을 돌려준다(하한이 가장 긴 것).
 * 가져가는 통 중 그 제품 하한보다 어린 통이 있어야 한다 — 그 통이 몇 해 뒤 그 제품의 재고가 된다(standard 166개월: 1·2년 제품 자동 납품이 3년 계열을 굶김).
 * 실제로 다투는 달에만 참이다(늘 뜨는 경고는 무시된다 — PM 조건). 새 상태 없음 — 지금 상태로 계산한다
 */
/**
 * 자동 납품이 대형 유통 납품 계약 몫으로 더 채울 월 병 수 (P-PROD-100 결함 고침).
 * 납품(`fulfillRetail`)은 일반 판매보다 먼저 `retailDrawOrder` 순서(만든 순서)로 재고를 가져가고 `report.sales`에 안 잡혀,
 * 판매 속도만 보던 목표가 계약 물량을 몰랐다 → 부족 · 위약금 · 해지. 계약마다 그 범주에서 납품에 낼 수 있는 자동 납품 제품 중
 * 납품 순서가 가장 앞인 제품 하나가 계약 물량을 맡는다(같은 순서 — 재고 0이어도 자리는 그 제품). 계약이 없으면 0(바이트 동일)
 */
export function autoRestockRetailShare(s: GameState, p: Product): number {
  if (!p.autoRestock || !s.commerce.retailContracts.length || !retailDrawEligible(s, p)) return 0;
  let share = 0;
  for (const c of s.commerce.retailContracts) {
    if (c.category !== p.category) continue;
    const first = s.commerce.products.filter((x) => x.category === c.category && x.autoRestock && retailDrawEligible(s, x)).sort((a, b) => a.createdMonth - b.createdMonth)[0];
    if (first?.id === p.id) share += c.bottlesPerMonth;
  }
  return share;
}

/** [결정 #544 ④ · m2] 위스키 계열 자동 납품 목표는 이 개월분을 넘지 않는다(3 · 6개월분을 골라도 2) `[튜닝]` — 숙성 통을 몇 달 치 앞당겨 병에 묶지 않게. MKT `Sales.tsx`가 화면 문구로 읽는다 */
export const WHISKY_AUTO_RESTOCK_MAX_MONTHS = 2;

/** 이 제품 자동 납품이 실제로 채우는 개월분 — 고른 값, 위스키 계열은 `WHISKY_AUTO_RESTOCK_MAX_MONTHS` 상한 ([결정 #544]) */
export const autoRestockMonths = (p: Pick<Product, 'autoRestock' | 'category'>): number =>
  isWhiskyCategory(p.category) ? Math.min(WHISKY_AUTO_RESTOCK_MAX_MONTHS, p.autoRestock ?? 0) : (p.autoRestock ?? 0);

/** 자동 납품 목표 재고(병) = (월 판매 속도 + 납품 계약 몫) × 자동 납품 개월(위스키 ≤ 2 — [결정 #544]) — 계획 · 통 다툼 · 굶음 안내가 같이 쓴다 (P-PROD-100) */
export function autoRestockTarget(s: GameState, p: Product, monthOfYear = calendar(s).monthOfYear): number {
  return Math.ceil((productMonthlyPace(s, p, monthOfYear) + autoRestockRetailShare(s, p)) * autoRestockMonths(p));
}

export function autoRestockContest(s: GameState, p: Product, monthOfYear = calendar(s).monthOfYear): { rival: Product; rivalFloor: number; youngCasks: number } | null {
  if (!p.autoRestock || !isWhiskyCategory(p.category) || !autoRestockSupported(p)) return null;
  const floor = autoRestockFloor(s, p);
  const rivals = s.commerce.products.filter((q) => q.id !== p.id && q.autoRestock && q.category === p.category && (q.finish ?? null) === (p.finish ?? null)
    && autoRestockSupported(q) && autoRestockFloor(s, q) > floor);
  if (!rivals.length) return null;
  const plan = autoRestockPlan(s, p, monthOfYear);
  if (!plan) return null;
  const oakOf = (id: string) => s.inventory.casks.find((c) => c.id === id)?.contents?.oakMonths ?? 0;
  let best: { rival: Product; rivalFloor: number; youngCasks: number } | null = null;
  for (const q of rivals) {
    const qFloor = autoRestockFloor(s, q);
    const target = autoRestockTarget(s, q, monthOfYear);
    if (q.stockBottles >= target) continue; // 그 제품은 지금 모자라지 않다
    const perBottle = (q.bottleMl / 1000) * q.abv;
    const ready = autoRestockSources(s, q).reduce((t, x) => t + x.lot.volumeL * x.lot.abv, 0);
    if (perBottle > 0 && ready / perBottle >= target - q.stockBottles) continue; // 그 제품은 지금 채울 통이 있다
    const young = plan.components.filter((c) => c.source === 'cask' && oakOf(c.id) < qFloor).length;
    if (young > 0 && (!best || qFloor > best.rivalFloor)) best = { rival: q, rivalFloor: qFloor, youngCasks: young };
  }
  return best;
}

/** 자동 납품 하한이 길어 오래된 통만 쓰는 제품인가 — 화면 경고용(5년 이상) */
export const AUTO_RESTOCK_LONG_FLOOR = 60;

/** 자동 납품이 쓸 원액의 레시피 거름 (#243 · #293) — 제품의 레시피 기록(recipeIds)에 든 레시피의 원액만. 기록 없는 옛 제품은 모두 통과 */
export const recipeFilter = (p: Pick<Product, 'recipeIds'> & Partial<Pick<Product, 'stillStyle'>>): ((l: Pick<SpiritLot, 'recipeId'> & Partial<Pick<SpiritLot, 'stillShape' | 'kind'>>) => boolean) => {
  const rec = p.recipeIds?.length ? new Set(p.recipeIds) : null;
  // [결정 #422] 개조 전후 원액 가름 — 제품의 공개 증류 스타일과 원액 형태의 스타일이 같은 원액만(둘 다 없음 포함). 형태 없는 판(봇 · 옛 판)은 늘 참
  // [P10-1 U5] 위스키 원액(몰트 · 그레인)에만 건다 — 이미 「라이트」가 붙은 소주 제품(10차 세이브)이 형태 없는 새 소주 원액과 어긋나 자동 납품이 멈추지 않게
  return (l) => (!rec || (!!l.recipeId && rec.has(l.recipeId))) && (l.kind != null && l.kind !== 'malt' && l.kind !== 'grain' ? true : (p.stillStyle ?? null) === (l.stillShape ? stillStyleOf(l.stillShape) : null));
};

/**
 * 용기에서 쉰 소주류 제품의 자동 납품이 요구하는 통 — 어느 용기(옹기/오크)에서 몇 개월 이상 쉰 통인가. 탱크 원액을 쓰는 제품 · 위스키면 null.
 * #221 숙성 표기 제품(표기 개월) + [결정 #369] v16 용기에서 쉰 제품(제품 개월). `autoRestockSources`와 화면(MKT 판매 줄)이 같이 읽는 한 곳
 */
export function autoRestockVesselNeed(s: Pick<GameState, 'rulesVersion'>, p: Pick<Product, 'category' | 'oakMonths' | 'restMonths' | 'autoRestockSource'>): { vessel: 'onggi' | 'oak'; months: number } | null {
  if (!RESTOCK_KIND[p.category] || isWhiskyCategory(p.category)) return null;
  // [결정 #392] 플레이어가 고른 채울 원액이 먼저 — 탱크를 고르면 null(탱크 원액), 옹기 · 오크면 그 용기에서 n개월 이상 쉰 통. 옛 판은 고를 수 없다(무시)
  const src = rulesVersionOf(s) !== 'legacy-v15' ? p.autoRestockSource : undefined;
  if (src) return src.vessel === 'tank' ? null : { vessel: src.vessel, months: src.months };
  const rested = Math.max(p.restMonths ?? 0, p.oakMonths ?? 0);
  const labeled = !!agedWhiteLabel(p.category, p.oakMonths, p.restMonths);
  // [결정 #369] v16: 표기(6개월↑)가 없어도 용기에서 쉰 원액으로 만든 제품(옹기 · 오크 개월 > 0)은 같은 용기에서 제품 개월 이상 쉰 통으로 채운다 —
  // 9차 판 「옹기소주」(옹기 2개월)가 표기 문턱 아래라 탱크 소주로 채워졌다(오너). 통이 모자라도 탱크로 대신하지 않는다. 옛 판은 지금대로
  const vesselMade = rulesVersionOf(s) !== 'legacy-v15' && rested > 0;
  if (!labeled && !vesselMade) return null;
  return { vessel: (p.restMonths ?? 0) >= (p.oakMonths ?? 0) ? 'onggi' : 'oak', months: labeled ? agedWhiteLabelMonths(rested) : rested };
}

/** [결정 #392] 「채울 원액」 고르기에 쓸 개월 — 옹기 · 오크 n개월↑ */
export const AUTO_RESTOCK_SOURCE_MONTHS = [1, 2, 3, 6, 12, 24] as const;
/** 이 제품이 「채울 원액」을 고를 수 있나 — v16 · 자동 납품 지원 · 소주 · 진 · 고량주(위스키 · 뉴본 아님) */
export const autoRestockSourceSelectable = (s: Pick<GameState, 'rulesVersion'>, p: Product): boolean =>
  rulesVersionOf(s) !== 'legacy-v15' && !p.dutyFreeOnly && !!RESTOCK_KIND[p.category] && !isWhiskyCategory(p.category);
/** [결정 #399] 이 위스키 제품이 「통 범위 · 통 종류」를 고를 수 있나 — v16 · 자동 납품 지원 싱글 몰트 · 그레인 위스키 · 섞는 비율이 있는 블렌디드(C) */
export const autoRestockRangeSelectable = (s: Pick<GameState, 'rulesVersion'>, p: Product): boolean =>
  rulesVersionOf(s) !== 'legacy-v15' && !p.dutyFreeOnly && isWhiskyCategory(p.category) && (!!RESTOCK_KIND[p.category] || blendedRestock(p, s));
/** [결정 #399] 위스키 통 종류 묶음 — 판매 줄 「통 종류」 고르기. 시즈닝 종류로 묶는다(ex-버번 · 셰리 벗 · 셰리 혹스헤드 …) */
export const CASK_TYPE_GROUPS: { id: 'bourbon' | 'sherry'; label: string; types: CaskTypeId[] }[] = [
  { id: 'bourbon', label: '버번 계열', types: (Object.keys(CASKS) as CaskTypeId[]).filter((k) => CASKS[k].seasoningType === 'bourbon') },
  { id: 'sherry', label: '셰리 계열', types: (Object.keys(CASKS) as CaskTypeId[]).filter((k) => CASKS[k].seasoningType === 'sherry') },
];
/** [결정 #399] 통 범위 상한 고르기 — 하한 + n개월(없음 = 상한 없음) `[튜닝]` (설계 §6.3 기본 「표기 + 24개월」) */
export const AUTO_RESTOCK_RANGE_SPANS = [12, 24, 36] as const;
/**
 * [결정 #399] 위스키 제품의 「통 범위 · 통 종류」 선택지 — MKT 판매 줄이 그대로 쓴다. 하한은 지금 하한(표기 · 옛 하한 · 고른 범위),
 * 상한은 하한 + 12 · 24 · 36개월 또는 없음, 통 종류는 아무거나 · 버번 계열 · 셰리 계열. `available` = 그 조건에서 자동 납품이 지금 쓸 수 있는 통 수(띠 정책 반영). 상태 불변
 */
export function autoRestockRangeChoices(s: GameState, p: Product): { source: Product['autoRestockSource'] | null; label: string; available: number }[] {
  if (!autoRestockRangeSelectable(s, p)) return [];
  const floor = autoRestockFloor(s, p);
  const keepQ = whiskyRange(s, p)?.minKnownQuality; // [결정 #419] 범위를 바꿔도 고른 품질 하한은 남긴다
  const count = (src: Product['autoRestockSource'] | null) => autoRestockSources(s, { ...p, autoRestockSource: src ?? undefined, ...(src ? { autoRestockMinMonths: undefined } : {}) }).length;
  const yr = (m: number) => (m % 12 ? `${m}개월` : `${m / 12}년`);
  const ruleFloor = autoRestockFloor(s, { ...p, autoRestockSource: undefined });
  // [결정 #419 · MKT #1103] 품질 하한이 있으면 「지금 규칙」 칸도 그 하한을 지닌다 — null을 보내면 품질 조건이 함께 풀렸다.
  // 품질 조건은 `source`에만 실리므로 이 칸은 「지금 규칙 하한 · 상한 없음 · 아무 통 + 품질」 범위가 된다(그 값과 같은 아래 칸은 빼서 겹치지 않게)
  const ruleSrc: Product['autoRestockSource'] | null = keepQ != null ? { vessel: 'oak', months: ruleFloor, minKnownQuality: keepQ } : null;
  const out: { source: Product['autoRestockSource'] | null; label: string; available: number }[] = [
    { source: ruleSrc, label: `지금 규칙(${yr(ruleFloor)} 이상 · 상한 없음${keepQ != null ? ` · 통 품질 ${keepQ} 이상` : ''})`, available: count(ruleSrc) },
  ];
  for (const span of [...AUTO_RESTOCK_RANGE_SPANS, null]) {
    for (const g of [null, ...CASK_TYPE_GROUPS]) {
      if (g && !g.types.length) continue;
      if (ruleSrc && span == null && !g && floor === ruleFloor) continue; // 첫 칸과 같은 값
      const source = { vessel: 'oak' as const, months: floor, ...(span != null ? { maxMonths: floor + span } : {}), ...(g ? { caskTypes: g.types } : {}), ...(keepQ != null ? { minKnownQuality: keepQ } : {}) };
      out.push({ source, label: `${yr(floor)} ~ ${span != null ? yr(floor + span) : '상한 없음'}${g ? ` · ${g.label}` : ''}`, available: count(source) });
    }
  }
  return out;
}
/** [결정 #419] 판매 줄 「통 품질」 고르기 — 아는 품질(샘플 기록) 하한 `[튜닝]` */
export const AUTO_RESTOCK_QUALITY_STEPS = [60, 70, 80] as const;
/**
 * [결정 #419] 위스키 「통 품질 n 이상」 선택지 — 지금 통 범위(없으면 지금 하한 · 상한 없음)에 품질 하한만 바꾼 `source`와, 그 조건에서 자동 납품이 지금 쓸 수 있는 통 수 ·
 * 샘플 기록이 없어 빠지는 통 수. 첫 칸은 「품질 조건 없음」. 상태 불변 — MKT 판매 줄이 `setAutoRestock { source }`로 보낸다
 */
export function autoRestockQualityChoices(s: GameState, p: Product): { source: NonNullable<Product['autoRestockSource']>; label: string; available: number; unsampled: number }[] {
  if (!autoRestockRangeSelectable(s, p)) return [];
  const range = whiskyRange(s, p);
  const base: NonNullable<Product['autoRestockSource']> = range ? { ...range } : { vessel: 'oak', months: autoRestockFloor(s, p) };
  delete base.minKnownQuality;
  const reads = knownReads(s);
  const withQ = (q: number | null) => (q == null ? base : { ...base, minKnownQuality: q });
  const row = (q: number | null) => {
    const src = withQ(q);
    const pp = { ...p, autoRestockSource: src, autoRestockMinMonths: undefined };
    const all = whiskyCasks(s, pp, { quality: true }).allowed;
    return { source: src, label: q == null ? '통 품질 조건 없음' : `통 품질 ${q} 이상(샘플 어림)`, available: autoRestockSources(s, pp).length, unsampled: q == null ? 0 : all.filter((c) => !reads.has(c.id)).length };
  };
  return [row(null), ...AUTO_RESTOCK_QUALITY_STEPS.map((q) => row(q))];
}
/**
 * 화면 고르기 줄(MKT 판매 줄)의 선택지 — 「지금 규칙(제품 값)」 · 탱크 · 옹기 n개월↑ · 오크 n개월↑와, 지금 그 조건으로 쓸 수 있는 통 수(탱크는 탱크 로트 수).
 * 고른 값을 바꾸지 않고 센다(상태 불변)
 */
export function autoRestockSourceChoices(s: GameState, p: Product): { source: Product['autoRestockSource'] | null; label: string; available: number }[] {
  if (!autoRestockSourceSelectable(s, p)) return [];
  const count = (src: Product['autoRestockSource'] | null) => autoRestockSources(s, { ...p, ...(src ? { autoRestockSource: src } : { autoRestockSource: undefined }) }).length;
  const auto = autoRestockVesselNeed(s, { ...p, autoRestockSource: undefined });
  const out: { source: Product['autoRestockSource'] | null; label: string; available: number }[] = [
    { source: null, label: `지금 규칙(${auto ? `${auto.vessel === 'onggi' ? '옹기' : '오크'} ${auto.months}개월↑` : '탱크'})`, available: count(null) },
    { source: { vessel: 'tank', months: 0 }, label: '탱크', available: count({ vessel: 'tank', months: 0 }) },
  ];
  for (const vessel of ['onggi', 'oak'] as const) for (const months of AUTO_RESTOCK_SOURCE_MONTHS) out.push({ source: { vessel, months }, label: `${vessel === 'onggi' ? '옹기' : '오크'} ${months}개월↑`, available: count({ vessel, months }) });
  return out;
}

/** 자동 납품 원액 후보 — 쓸 순서대로. 위스키는 숙성 표기를 채우고 피니시가 같고 도수가 충분한 나무 통, **같은 레시피**(#293), 보호 태그 통 빼고, "먼저 쓰기" 태그 통 먼저, 그다음 어린 통부터 */
export function autoRestockSources(s: GameState, p: Product, skip: { policy?: boolean } = {}): { comp: Omit<BlendComponent, 'liters'>; lot: SpiritLot }[] {
  // [결정 #370] 뉴본 — 같은 레시피 탱크 몰트 · 그레인, 오래된 것부터(소주 탱크와 같은 순서). 매입 원액 · 통 원액은 쓰지 않는다
  if (newmakeRestock(p, s)) {
    const sameRecipe = recipeFilter(p);
    const minAbv = p.abv - 1e-9;
    return s.inventory.lots.filter((l) => (l.kind === 'malt' || l.kind === 'grain') && l.abv >= minAbv && !l.sourced && l.oakMonths === 0 && sameRecipe(l))
      .sort((a, b) => a.createdMonth - b.createdMonth || a.id.localeCompare(b.id))
      .map((l) => ({ comp: { source: 'lot' as const, id: l.id }, lot: l }));
  }
  if (blendedRestock(p, s)) return whiskyCasks(s, p, skip).allowed.map((c) => ({ comp: { source: 'cask' as const, id: c.id }, lot: c.contents }));
  const kind = RESTOCK_KIND[p.category];
  if (!kind) return [];
  // 같은 레시피 원액만 (#243 탱크 · #293 위스키·숙성 소주 통) — 숙성 표기만 맞는 다른 레시피 통으로 채워 제품의 레시피·스타일(#290 B1-9 피트 비중)이
  // 조용히 바뀌지 않게. 레시피 기록이 없는 옛 제품은 모든 원액(지금 동작)
  const sameRecipe = recipeFilter(p);
  if (!isWhiskyCategory(p.category)) {
    const minAbv = isCaskStrength(p) ? 0.4 : p.abv - 1e-9;
    // 숙성 소주 표기 제품 (#221) · 용기에서 쉰 제품 (#369 v16) — 탱크 원액을 섞으면 표기(쉰 개월)가 빠지므로, 같은 용기(옹기/오크)에서 그 개월 이상 쉰 통에서 어린 통부터
    const vn = autoRestockVesselNeed(s, p);
    if (vn) {
      const onggi = vn.vessel === 'onggi';
      const need = vn.months;
      const months = (l: SpiritLot) => (onggi ? l.restMonths ?? 0 : l.oakMonths);
      const excluded = autoRestockExcluded(s, p);
      const pref = preferredCaskIds(s);
      return s.inventory.casks.filter((c): c is Cask & { contents: SpiritLot } => !!c.contents && !c.owner && !c.handfill && !c.contaminationKnown && (vesselMaterial(c) === 'wood') !== onggi
          && c.contents.kind === kind && !c.contents.sourced && months(c.contents) >= need && c.contents.abv >= minAbv && (finishOf(c.contents)?.typeId ?? null) === (p.finish ?? null)
          && !excluded.has(c.id) && sameRecipe(c.contents))
        .sort((a, b) => Number(pref.has(b.id)) - Number(pref.has(a.id)) || months(a.contents) - months(b.contents) || a.id.localeCompare(b.id))
        .map((c) => ({ comp: { source: 'cask' as const, id: c.id }, lot: c.contents }));
    }
    // 같은 레시피 탱크만 (#243) — 레시피 기록이 없는 옛 제품은 모든 탱크
    return s.inventory.lots.filter((l) => l.kind === kind && l.abv >= minAbv && !l.sourced && l.oakMonths === 0 && sameRecipe(l))
      .sort((a, b) => a.createdMonth - b.createdMonth || a.id.localeCompare(b.id))
      .map((l) => ({ comp: { source: 'lot' as const, id: l.id }, lot: l }));
  }
  return whiskyCasks(s, p, skip).allowed.map((c) => ({ comp: { source: 'cask' as const, id: c.id }, lot: c.contents }));
}

/**
 * 위스키 자동 납품 후보 통 — 쓸 순서대로. `skip`으로 [결정 #399] 거름(상한 · 통 종류 · 띠 정책)을 하나씩 끄고 다시 셀 수 있다(못 채운 사유 메모 — `autoRestockShortReason`).
 * `held`는 띠 정책 때문에 뺀 통 수(띠별)
 */
function whiskyCasks(s: GameState, p: Product, skip: { ceiling?: boolean; types?: boolean; policy?: boolean; quality?: boolean } = {}): { allowed: (Cask & { contents: SpiritLot })[]; held: Partial<Record<AgeBandId, number>> } {
  // [결정 #399 C] 블렌디드 — 섞는 비율에 든 레시피의 몰트 · 그레인 통. 그 밖에는 범주의 원액 종류 · 제품 레시피 기록
  const blended = blendedRestock(p, s);
  const kind = RESTOCK_KIND[p.category];
  if (!kind && !blended) return { allowed: [], held: {} };
  const mixRecipes = blended ? new Set(p.restockMix!.map((x) => x.recipeId)) : null;
  const kindOk = (k: SpiritKind) => (blended ? k === 'malt' || k === 'grain' : k === kind);
  const styleOk = recipeFilter({ stillStyle: p.stillStyle }); // [결정 #422] 블렌디드 비율 길도 스타일 가름
  const sameRecipe = mixRecipes ? (l: Pick<SpiritLot, 'recipeId'> & Partial<Pick<SpiritLot, 'stillShape'>>) => !!l.recipeId && mixRecipes.has(l.recipeId) && styleOk(l) : recipeFilter(p);
  const minOak = autoRestockFloor(s, p);
  const maxOak = skip.ceiling ? Infinity : autoRestockCeiling(s, p);
  const types = skip.types ? null : whiskyRange(s, p)?.caskTypes?.length ? new Set<string>(whiskyRange(s, p)!.caskTypes) : null;
  // [결정 #419] 아는 품질(샘플 기록) 하한 — 기록이 없는 통은 쓰지 않는다. 참값은 읽지 않는다(I2)
  const minQ = skip.quality ? undefined : whiskyRange(s, p)?.minKnownQuality;
  const reads = minQ != null ? knownReads(s) : null;
  const qualityOk = (id: string) => !reads || (reads.get(id)?.estQuality ?? -Infinity) >= minQ! - 1e-9;
  const minAbv = isCaskStrength(p) ? 0.4 : p.abv - 1e-9; // 캐스크 스트렝스는 통 도수 그대로 병입한다
  const finish = p.finish ?? null;
  // 보호 태그 통은 빼고(#249 ② — 플래그십 예비 #260 포함), "먼저 쓰기" 태그 통을 먼저, 그다음 어린 통부터
  const excluded = autoRestockExcluded(s, p);
  const pref = preferredCaskIds(s);
  const ordered = s.inventory.casks.filter((c): c is Cask & { contents: SpiritLot } => !!c.contents && !c.owner && !c.handfill && !c.contaminationKnown && vesselMaterial(c) === 'wood'
      && kindOk(c.contents.kind) && !c.contents.sourced && c.contents.oakMonths >= minOak && c.contents.oakMonths <= maxOak && (!types || types.has(c.typeId))
      && c.contents.abv >= minAbv && (finishOf(c.contents)?.typeId ?? null) === finish
      && !excluded.has(c.id) && sameRecipe(c.contents) && qualityOk(c.id))
    .sort((a, b) => Number(pref.has(b.id)) - Number(pref.has(a.id)) || a.contents.oakMonths - b.contents.oakMonths || a.id.localeCompare(b.id));
  // [결정 #399] 띠 정책 — 쓸 순서 그대로, 정책이 허락하는 통만(새 판 기본: 10년+ 안 씀 · 5 ~ 9년 6통 남김). 정책이 없으면 그대로
  return skip.policy ? { allowed: ordered, held: {} } : agePolicyFilter(s, ordered);
}

/**
 * [P1 점검 · PM 2026-12-02] 자동 납품이 연달아 못 채울 때의 처방 한 마디 — 제품 범주 · 채울 원액에 맞게(할 일 `restock-starved` 꼬리).
 * 예전에는 모든 제품에 「띠 정책 · 통 범위를 바꾸거나 몰트 생산을 늘리세요」였다(소주 「김포 오크소주」의 실제 까닭은 오크 통에서 쉰 소주가 없음).
 * 띠 정책 · 통 범위는 위스키 통에만 있으므로 위스키 갈래에만 말한다. 공개 값(범주 · 레시피 이름 · 용기 개월)만 읽는다
 */
export function autoRestockRemedy(s: GameState, p: Product): string {
  if (newmakeRestock(p, s)) return '같은 레시피 몰트 · 그레인 생산을 늘리세요(탱크 원액으로 채운다)';
  if (blendedRestock(p, s)) return '띠 정책 · 통 범위를 바꾸거나 몰트 · 그레인 생산을 늘리세요(첫 병입 비율의 레시피 모두)';
  if (p.category === 'grain_whisky') return '띠 정책 · 통 범위를 바꾸거나 그레인 생산을 늘리세요';
  if (isWhiskyCategory(p.category)) return '띠 정책 · 통 범위를 바꾸거나 몰트 생산을 늘리세요';
  const vn = autoRestockVesselNeed(s, p);
  if (vn?.vessel === 'oak') return `탱크 소주를 오크 통에 넣으세요 — 오크에서 ${vn.months}개월 이상 쉰 통이라야 쓴다`;
  if (vn?.vessel === 'onggi') return `탱크 소주를 옹기에 넣으세요(통입 칸 자동 통입 「소주 → 옹기」) — 옹기에서 ${vn.months}개월 이상 쉰 통이라야 쓴다`;
  return p.category === 'soju_distilled' ? '소주 생산 지시를 늘리세요' : '생산 지시를 늘리세요';
}

/**
 * [P1 점검 · ARCH] 처방과 같은 곳으로 보내는 할 일 행선지 — 소주 용기(오크 · 옹기)는 통입 칸, 탱크 소주 · 뉴본은 생산 지시. 위스키 통은 null(띠 정책 · 판매 — 지금 갈래)
 */
export function autoRestockRemedyTarget(s: GameState, p: Product): { action: string; anchor: 'mvp-fill' | 'mvp-orders' } | null {
  if (newmakeRestock(p, s)) return { action: '생산 지시', anchor: 'mvp-orders' };
  if (isWhiskyCategory(p.category)) return null;
  return autoRestockVesselNeed(s, p) ? { action: '통입', anchor: 'mvp-fill' } : { action: '생산 지시', anchor: 'mvp-orders' };
}

/**
 * [결정 #399] 위스키 자동 납품이 쓸 통이 없을 때 그 사유 — 띠 정책 · 상한 · 통 종류 가운데 무엇이 막았나(하나씩 풀어 다시 센다). 막은 것이 없으면(통이 정말 없다) null.
 * 결산 메모 · 판매 줄 경고가 같은 문구를 쓴다. 상태를 바꾸지 않는다
 */
/** [결정 #544 ⑤-a] 「쓸 통이 띠 정책이 남긴 통뿐」 사유의 머리 — 결산 메모 처방이 이것으로 갈린다 */
export const KEPT_ONLY = '쓸 통이 띠 정책이 남긴 통뿐이다';
export function autoRestockShortReason(s: GameState, p: Product): string | null {
  if (!isWhiskyCategory(p.category) || (!RESTOCK_KIND[p.category] && !blendedRestock(p, s))) return null;
  const now = whiskyCasks(s, p);
  const parts: string[] = [];
  // [결정 #399 C] 블렌디드 — 비율에 든 레시피 가운데 쓸 통이 없는 레시피가 있으면 그달은 채우지 못한다
  if (blendedRestock(p, s) && now.allowed.length) {
    const has = new Set(now.allowed.map((c) => c.contents.recipeId));
    const miss = p.restockMix!.filter((x) => !has.has(x.recipeId));
    if (!miss.length) return null;
    parts.push(`섞는 비율대로 채울 ${miss.map((x) => `「${s.production.recipes.find((r) => r.id === x.recipeId)?.name ?? x.recipeId}」`).join(' · ')} 통이 없다`);
  }
  if (now.allowed.length && !parts.length) return null;
  const policy = agePolicyOf(s);
  const kept = keepCounts(s);
  const bands: string[] = [];
  for (const b of AGE_BANDS) {
    const n = now.held[b.id];
    const r = policy?.[b.id];
    if (n && r) bands.push(r.auto === 'off' ? `${b.label} 띠는 자동이 쓰지 않도록 정했다(${n}통)` : `${b.label} 띠는 ${r.keep}통을 남기도록 정했다(지금 ${kept[b.id]}통)`);
  }
  // [결정 #544 ⑤-a · P-PROD-108] 쓸 통이 모두 띠 정책이 남긴 통이면 「통이 모자란다」를 먼저 쓴다 — 띠 정책이 원인으로 읽히지 않게(오너 2판 121개월)
  if (bands.length && !now.allowed.length && !parts.length) parts.push(`${KEPT_ONLY} — ${bands.join(' · ')}`);
  else parts.push(...bands);
  const range = whiskyRange(s, p);
  if (range?.maxMonths != null && whiskyCasks(s, p, { ceiling: true }).allowed.length) parts.push(`상한 ${range.maxMonths}개월(${Math.floor(range.maxMonths / 12)}년) 안에 쓸 통이 없다`);
  if (range?.caskTypes?.length && whiskyCasks(s, p, { types: true }).allowed.length) parts.push('고른 통 종류에 쓸 통이 없다');
  // [결정 #419] 품질 하한 — 샘플 기록이 없어서인지, 기록이 낮아서인지 함께 적는다
  if (range?.minKnownQuality != null && whiskyCasks(s, p, { quality: true }).allowed.length) {
    const reads = knownReads(s);
    const noRead = whiskyCasks(s, p, { quality: true }).allowed.filter((c) => !reads.has(c.id)).length;
    parts.push(`통 품질 ${range.minKnownQuality} 이상(샘플 어림)인 통이 없다${noRead ? ` — 샘플 기록이 없는 통 ${noRead}개(샘플을 뜨면 쓸 수 있다)` : ''}`);
  }
  return parts.length ? parts.join(' · ') : null;
}

// ───────────── 공급 지평 ([결정 #291] P-PROD-54 — AP3-PROD-1, docs/design/prod-stage-t.md) ─────────────
// 가격 정책 고르기(정책 화면 한 줄 · P8 사람형 봇 정책 규칙)가 "공급이 유한하고 보충이 늦은 제품"을 가려내는 잣대. 기존 상태만 읽는다(상태·규칙 불변).
//   지금 채울 수 있는 병 = 자동 납품이 지금 쓸 수 있는 원액(autoRestockSources — 보호 태그·피니시·도수·표기 연수 규칙 그대로)
//   곧 닿는 병 = soonMonths(기본 12) 안에 그 제품 자동 납품 하한에 닿는 통(위스키만 — 같은 거름 규칙, 숙성만 [하한 − soonMonths, 하한))
//   공급 지평(개월) = (재고 + 지금 채울 수 있는 병) ÷ 판매 속도(salesEma) — 판매가 없으면 Infinity
//   보충 끊김(refillGap) = 위스키이고 곧 닿는 병이 0 — 지금 원액을 다 쓰면 soonMonths 안에 다시 채울 수 없다(탱크 주종은 생산이 매달 흐르므로 false)
//   읽는 법(방향 주의 — 2026-11-12 정정): months가 크다 = 손에 물량이 넘친다(재고 적체 → 현금회전 A). "보충이 늦다 → 이익 B·가격 유지 C"는 refillGap && months < soonMonths다
//   (지금 물량이 곧 바닥나고 그 뒤 보충이 없다). 정책 화면 안내는 pricePolicy.ts supplyHintOf가 이 규칙을 쓴다

export interface SupplyHorizon {
  /** 지금 재고(병) */
  stock: number;
  /** 지금 채울 수 있는 병 — 자동 납품 규칙으로 쓸 수 있는 원액 */
  readyBottles: number;
  /** soonMonths 안에 자동 납품 하한에 닿는 통의 병 */
  soonBottles: number;
  /** 판매 속도(병/월, salesEma) */
  salesPerMonth: number;
  /** 공급 지평(개월) = (재고 + 지금 채울 수 있는 병) ÷ 판매 속도. 판매가 없으면 Infinity */
  months: number;
  /** 보충 끊김 — 위스키이고 곧 닿는 병이 0 */
  refillGap: boolean;
}

const lotBottles = (lots: SpiritLot[], p: Pick<Product, 'bottleMl' | 'abv'>): number => {
  const perBottle = (p.bottleMl / 1000) * p.abv;
  return perBottle > 0 ? Math.floor(lots.reduce((t, l) => t + l.volumeL * l.abv, 0) / perBottle) : 0;
};

/** 이 제품의 공급 지평 — 자동 납품 규칙으로 지금·곧 채울 수 있는 병과 판매 속도. 상태를 바꾸지 않는다 */
export function supplyHorizon(s: GameState, p: Product, soonMonths = 12): SupplyHorizon {
  const readyBottles = lotBottles(autoRestockSources(s, p).map((x) => x.lot), p);
  let soonBottles = 0;
  const whisky = isWhiskyCategory(p.category) && autoRestockSupported(p); // 블렌디드는 자동 납품 대상이 아니다 → 0
  if (whisky) {
    // autoRestockSources의 위스키 거름 규칙(보호 태그·피니시·도수·종류)을 그대로 쓰되, 숙성은 [하한 − soonMonths, 하한)
    // (하한을 낮춰 autoRestockSources를 다시 부르면 법정 최소에 묶여 3년 제품의 24~35개월 통을 못 잡는다)
    const floor = autoRestockFloor(s, p);
    const kind = RESTOCK_KIND[p.category];
    const minAbv = isCaskStrength(p) ? 0.4 : p.abv - 1e-9;
    const finish = p.finish ?? null;
    const excluded = autoRestockExcluded(s, p);
    const sameRecipe = recipeFilter(p); // 자동 납품과 같은 레시피 거름 (#293)
    const types = whiskyRange(s, p)?.caskTypes?.length ? new Set<string>(whiskyRange(s, p)!.caskTypes) : null; // [결정 #399] 고른 통 종류
    const near = s.inventory.casks.flatMap((c) => (c.contents && !c.owner && !c.handfill && !c.contaminationKnown && vesselMaterial(c) === 'wood' && (!types || types.has(c.typeId))
      && c.contents.kind === kind && !c.contents.sourced && c.contents.oakMonths >= floor - soonMonths && c.contents.oakMonths < floor
      && c.contents.abv >= minAbv && (finishOf(c.contents)?.typeId ?? null) === finish && !excluded.has(c.id) && sameRecipe(c.contents) ? [c.contents] : []));
    soonBottles = lotBottles(near, p);
  }
  const salesPerMonth = p.salesEma ?? 0;
  const months = salesPerMonth > 0 ? (p.stockBottles + readyBottles) / salesPerMonth : Infinity;
  return { stock: p.stockBottles, readyBottles, soonBottles, salesPerMonth, months, refillGap: whisky && soonBottles === 0 };
}

/**
 * [결정 #462 S3 · P-PROD-85] 이 제품을 **지금** 다시 채울 수 있나 — 자동 납품과 같은 원액 고르기(`autoRestockSources` — 같은 레시피 · 표기 숙성 · 피니시 · 통 범위 · 보호 태그 통 제외)로
 * 쓸 수 있는 원액을 다 쓰면 몇 병인지. 자동 납품을 켰는지와 무관하다(품절 할 일 줄이 「병입할 통 n개」 대신 **제품마다** 「지금 약 n병」을 말하게 — ARCH alerts).
 * 10차 153개월: 품절 5종에 「병입할 통 67개」였으나 자동 납품 규칙으로 채울 수 있는 것은 소주 하나뿐(위스키 넷은 띠 정책이 막음) · 11차 163개월: 품절 7종에 「병입할 통 14개」였으나 여섯은 맞는 원액이 아예 없었다.
 * `byHand`: 띠 정책([결정 #399] — 자동 납품만 막는다)을 빼야 채울 수 있다 = 자동은 못 채우고 손 보충([기존 제품 재고 보충])으로는 된다.
 * 블렌디드(비율 길)는 가장 모자란 레시피에 맞춘다. 캐스크 스트렝스는 통 도수 그대로(원액 부피). 어림 — 병입 손실 · 0.5L 미만 자투리는 세지 않는다. 채울 원액이 없으면 null. 상태 불변
 */
/**
 * 블렌디드 비율([결정 #399 C])대로 만들 수 있는 최대 양 — 레시피마다 (쓸 수 있는 양 ÷ 몫)의 최솟값. 몫 0인 레시피는 보지 않는다(없으면 Infinity).
 * 양의 단위(LPA · 원액 L)는 부르는 쪽 것을 그대로 돌려준다. 목표 상한은 없다(자동 납품은 목표로 자르고, MKT 「맞는 원액」은 최대를 본다).
 * 자동 납품(`autoRestockPlan`) · 지금 채울 수 있는 병(`restockableNow`) · MKT `matchingCaskBottles`가 같은 식을 쓰도록 하나로 (11차 판 PM 2026-12-08, P-MKT-69)
 * 같은 식: `pricePolicy.ts matchingCaskBottles`(MKT, 지금은 한 줄을 따로 가짐) · 갈라짐 막는 시험 `blendedSupply.test.ts`
 */
export function blendedLimit(mix: readonly { recipeId: string; share: number }[], availByRecipe: ReadonlyMap<string, number>): number {
  return Math.min(...mix.filter((m) => m.share > 0).map((m) => (availByRecipe.get(m.recipeId) ?? 0) / m.share));
}

export function restockableNow(s: GameState, p: Product): { bottles: number; sources: number; vessel: 'cask' | 'tank'; byHand?: true } | null {
  if (!autoRestockSupported(p, s)) return null;
  const blended = blendedRestock(p, s);
  const count = (skipPolicy: boolean): { bottles: number; sources: number; vessel: 'cask' | 'tank' } | null => {
    const mix = blended ? p.restockMix!.filter((m) => m.share > 0) : null;
    const src = autoRestockSources(s, p, { policy: skipPolicy }).filter((x) => x.lot.volumeL >= 0.5 && (!mix || mix.some((m) => m.recipeId === x.lot.recipeId)));
    if (!src.length) return null;
    const sum = (list: typeof src, f: (l: SpiritLot) => number) => list.reduce((t, x) => t + f(x.lot), 0);
    // 캐스크 스트렝스 — 물을 타지 않으므로 병 수는 원액 부피로 센다. 그 밖에는 LPA ÷ 병 LPA
    const amount = isCaskStrength(p) ? (l: SpiritLot) => l.volumeL : (l: SpiritLot) => l.volumeL * l.abv;
    const perBottle = isCaskStrength(p) ? p.bottleMl / 1000 : (p.bottleMl / 1000) * p.abv;
    const total = mix ? blendedLimit(mix, new Map(mix.map((m) => [m.recipeId, sum(src.filter((x) => x.lot.recipeId === m.recipeId), amount)]))) : sum(src, amount);
    const bottles = Math.floor(total / perBottle);
    return bottles >= 1 ? { bottles, sources: src.length, vessel: src[0]!.comp.source === 'cask' ? 'cask' : 'tank' } : null;
  };
  const auto = count(false);
  if (auto) return auto;
  const hand = count(true);
  return hand ? { ...hand, byHand: true } : null;
}

/** 이번 달 자동 납품 계획 — 채울 병 수만큼 원액을 고른다. 필요 없거나 원액이 없으면 null */
export function autoRestockPlan(s: GameState, p: Product, monthOfYear = calendar(s).monthOfYear): { components: BlendComponent[]; opts: BottleOptions; target: number; need: number } | null {
  if (!p.autoRestock || !autoRestockSupported(p, s)) return null;
  const target = autoRestockTarget(s, p, monthOfYear);
  const need = target - p.stockBottles;
  if (need < 1) return null;
  const lpaNeed = (need + 1) * (p.bottleMl / 1000) * p.abv; // 병 수 내림을 생각해 1병 여유
  const components: BlendComponent[] = [];
  const take = (list: { comp: Omit<BlendComponent, 'liters'>; lot: SpiritLot }[], lpa: number) => {
    let got = 0;
    for (const x of list) {
      if (got >= lpa) break;
      const liters = Math.min(x.lot.volumeL, (lpa - got) / x.lot.abv);
      if (liters < 0.5) continue;
      components.push({ ...x.comp, liters: Math.floor(liters * 10) / 10 });
      got += Math.floor(liters * 10) / 10 * x.lot.abv;
    }
    return got;
  };
  if (blendedRestock(p, s)) {
    // [결정 #399 C] 블렌디드 — 레시피마다 비율만큼(어린 통부터). 한 레시피라도 모자라면 모두 같은 몫으로 줄여 비율을 지킨다(어느 레시피든 통이 없으면 채우지 않는다)
    const src = autoRestockSources(s, p);
    const byRecipe = p.restockMix!.map((m) => ({ m, list: src.filter((x) => x.lot.recipeId === m.recipeId), avail: src.filter((x) => x.lot.recipeId === m.recipeId).reduce((t, x) => t + x.lot.volumeL * x.lot.abv, 0) }));
    const f = Math.min(1, blendedLimit(p.restockMix!, new Map(byRecipe.map((r) => [r.m.recipeId, r.avail]))) / lpaNeed);
    if (!(f > 0) || f * lpaNeed < (p.bottleMl / 1000) * p.abv) return null;
    for (const r of byRecipe) {
      const before = components.length;
      take(r.list, lpaNeed * r.m.share * f);
      // [11차 판 71개월] 모자란 양이 1 ~ 2병이면 작은 몫의 레시피가 통당 0.5L 미만이라 빠지고(`take`), 남은 레시피만으로 계획이 섰다 —
      // 그레인만 남으면 병입이 「싱글 그레인이라 보충할 수 없다」로 거절해 「건너뜀」 메모가 떴다. 비율이 깨지는 달은 계획을 세우지 않는다(다음 달 모자란 양이 커지면 채운다 · 메모 없음 — 위 9차 뉴본 그레인과 같은 길)
      if (r.m.share > 0 && components.length === before) return null;
    }
  } else take(autoRestockSources(s, p), lpaNeed);
  if (!components.length) return null;
  const opts: BottleOptions = { name: '', targetAbv: isCaskStrength(p) ? 'cask' : p.abv, bottleMl: p.bottleMl, chillFilter: p.chillFiltered, packagingId: p.packagingId, restockId: p.id , ...(p.packaging ? { packaging: p.packaging } : {}) };
  return { components, opts, target, need };
}

// ───────────── [결정 #399 · #386 ④] 알리기 — 「자동 납품을 켜면」 한 줄 · 연달아 못 채운 달 ─────────────

/** 위스키 제품을 손으로 이만큼 보충했으면(최근 12개월, 자동 납품 꺼짐) 병입 화면 보충 줄에 「자동 납품을 켜면」을 보인다 `[튜닝]` */
export const HAND_RESTOCK_HINT = 3;
/** 「연달아 못 채움」 할 일(ARCH alerts)이 뜨는 달 수 `[튜닝]` */
export const AUTO_RESTOCK_STARVED_WARN = 3;
const restockNote = (p: Pick<Product, 'name'>) => `자동 납품 「${p.name}」 +`;
const starvedNote = (p: Pick<Product, 'name'>) => `자동 납품 「${p.name}」 — 쓸 원액이 없어 못 채웠다`;

/**
 * 최근 `windowMonths`개월 동안 이 제품을 손으로 보충한 횟수 — 새 상태 없이 센다(ARCH 2026-11-25 권함):
 * 그 제품의 병입 로트(남은 `commerce.lots` + 결산 판매 사건 `saleEvents`의 로트 id `제품:달:n`) 가운데 기간 안의 것 − 같은 기간 결산 메모 「자동 납품 「제품」 +n병」 수.
 * 첫 병입(제품을 만든 달의 첫 로트)은 보충이 아니라 뺀다. 한계: 팔리지 않고 남지도 않은 로트는 없다고 보고 · 제품 이름을 바꾸면 그 전 메모는 세지 못한다 `[한계]`
 */
export function handRestockCount(s: GameState, p: Product, windowMonths = 12): number {
  const from = s.month - windowMonths;
  const ids = new Set<string>();
  const monthOf = (id: string) => Number(id.split(':').at(-2));
  for (const l of s.commerce.lots ?? []) if (l.productId === p.id && l.bottledMonth > from) ids.add(l.id);
  for (const r of s.history.reports) {
    if (r.month <= from) continue;
    for (const e of r.saleEvents ?? []) if (e.productId === p.id && monthOf(e.lotId) > from) ids.add(e.lotId);
  }
  ids.delete(`${p.id}:${p.createdMonth}:0`);
  const auto = s.history.reports.filter((r) => r.month > from && r.notes.some((n) => n.startsWith(restockNote(p)))).length;
  return Math.max(0, ids.size - auto);
}

/** 「자동 납품을 켜면」 한 줄을 보일까 — v16 위스키 · 자동 납품을 쓸 수 있고 꺼져 있고 · 최근 12개월 손 보충 `HAND_RESTOCK_HINT`번 이상 */
export const autoRestockHint = (s: GameState, p: Product): boolean =>
  rulesVersionOf(s) !== 'legacy-v15' && isWhiskyCategory(p.category) && !p.autoRestock && autoRestockSupported(p, s) && handRestockCount(s, p) >= HAND_RESTOCK_HINT;

/** 자동 납품이 연달아 못 채운 달 수 — 가장 최근 결산부터 「쓸 원액이 없어 못 채웠다」가 이어진 만큼. 자동 납품이 꺼져 있으면 0. ARCH 할 일 warn(`AUTO_RESTOCK_STARVED_WARN`)이 읽는다 */
export function autoRestockStarvedMonths(s: GameState, p: Product): number {
  if (!p.autoRestock) return 0;
  const reps = s.history.reports;
  let n = 0;
  for (let i = reps.length - 1; i >= 0 && reps[i]!.notes.some((x) => x.startsWith(starvedNote(p))); i--) n++;
  return n;
}

// ───────────── [결정 #456] 되풀이 자동 납품 메모 접기 — 「못 채웠다」 · 「목표의 n%까지만」 ─────────────
// 11차 163개월: 자동 납품 메모가 달 평균 9.3줄 — 「쓸 원액이 없어 못 채웠다」 132건 · 「원액이 모자라 목표의 n%까지만」 43건이 같은 제품에서 몇 달씩 되풀이됐다.
// #452 통 다툼 메모와 같은 방식: 같은 까닭이 `AUTO_RESTOCK_NOTE_FOLD`달 넘게 이어지면 짧은 한 줄로 접는다(「목표의 n%까지만」은 [P-PROD-94]부터 「최근 12달에 3번」). 머리말은 그대로라 머리말로 세는 함수(`autoRestockStarvedMonths` ·
// `handRestockCount`)는 그대로 센다. 까닭(메모 전문)이 바뀌면 다시 편다 — 그 뒤 `AUTO_RESTOCK_NOTE_FOLD`달은 전문.

/** 같은 까닭의 「못 채웠다」 · 「목표의 n%까지만」 메모가 이만큼 이어지면 그 뒤로 접는다 `[튜닝]` — #452 통 다툼과 같은 3달 */
export const AUTO_RESTOCK_NOTE_FOLD = 3;
const STARVED_FOLD_TAIL = ' · 같은 까닭 — 할 일 참고)';
const SHORT_MARK = ' — 원액이 모자라 목표의 ';

/**
 * 「못 채웠다」 전문 `full`과 같은 까닭이 바로 앞 결산부터 이어진 달 수(이번 달 빼고). 접힌 메모는 그 앞(더 이른 달)의 전문과 같은 까닭으로 본다 —
 * 뒤에서부터 걸으며 접힌 달은 「보류」로 두었다가 전문을 만나 같으면 더하고, 다르면 버리고 멈춘다
 */
export function autoRestockStarvedRun(s: GameState, p: Pick<Product, 'name'>, full: string): number {
  const head = starvedNote(p);
  const reps = s.history.reports;
  let n = 0;
  let pending = 0;
  for (let i = reps.length - 1; i >= 0; i--) {
    const note = reps[i]!.notes.find((x) => x.startsWith(head));
    if (note == null) break;
    if (note.endsWith(STARVED_FOLD_TAIL)) { pending++; continue; }
    if (note !== full) break;
    n += pending + 1;
    pending = 0;
  }
  return n;
}

/**
 * 「못 채웠다」 메모 — 같은 까닭이 `AUTO_RESTOCK_NOTE_FOLD`달 넘게 이어지면 「… 못 채웠다 (n달째 · 같은 까닭 — 할 일 참고)」. ARCH 할 일 `restock-starved`는 3달부터 떠 있다.
 * 접은 줄이 전문보다 짧지 않으면(「(탱크 원액 필요)」처럼 까닭이 짧은 메모) 전문 그대로
 */
export function autoRestockStarvedNote(s: GameState, p: Pick<Product, 'name'>, full: string): string {
  const n = autoRestockStarvedRun(s, p, full) + 1;
  const folded = `${starvedNote(p)} (${n}달째${STARVED_FOLD_TAIL}`;
  return n > AUTO_RESTOCK_NOTE_FOLD && folded.length < full.length ? folded : full;
}

/** 「목표의 n%까지만」 메모를 접을 때 돌아보는 달 수 `[튜닝]` — 모자람은 띄엄띄엄 온다(11차: 옹기소주 116 · 119 · 122 · 123개월) */
export const AUTO_RESTOCK_SHORT_WINDOW = 12;

/**
 * [결정 #466 · 구 P-PROD-94] 최근 `AUTO_RESTOCK_SHORT_WINDOW`달 결산(이번 달 빼고) 가운데 이 제품 보충 메모에 「목표의 n%까지만」이 있던 달 수(접힌 메모 포함).
 * 처음([결정 #456])에는 「연달아」 셌는데 11차 163 세이브에서 46건 중 2건만 접혔다. 모자람이 석 달에 한 번꼴이라 6달 창도 3건뿐 — 12달 창이면 13건(prod-restock-blend.md §13)
 */
export function autoRestockShortRecent(s: GameState, p: Pick<Product, 'name'>): number {
  const head = restockNote(p);
  return s.history.reports.slice(-AUTO_RESTOCK_SHORT_WINDOW).filter((r) => r.notes.some((x) => x.startsWith(head) && x.includes(SHORT_MARK))).length;
}

/**
 * 보충 메모 — 최근 `AUTO_RESTOCK_SHORT_WINDOW`달에 모자란 달이 `AUTO_RESTOCK_NOTE_FOLD`번 있었으면 「목표 …병 = n개월분」 풀이를 빼고 「(최근 12달 n번째)」를 붙인다.
 * 원액(통 번호)은 남긴다 — 플래그십 후보 메모(`tags.ts noteCandidateUse`)가 그 번호로 제품을 찾는다. 표기가 바뀐 달(`relabel`)은 접지 않는다
 */
export function autoRestockFillNote(s: GameState, p: Pick<Product, 'name'>, a: { added: number; target: number; months: number; used: string; pct: number | null; relabel: string; younger?: string }): string {
  const head = `${restockNote(p)}${a.added.toLocaleString()}병`;
  const short = a.pct != null ? `${SHORT_MARK}${a.pct}%까지만` : '';
  const n = a.pct != null && !a.relabel ? autoRestockShortRecent(s, p) + 1 : 0;
  // [결정 #469] 어린 원액 꼬리는 접힌 꼴에도 남긴다(드문 달 · 새 줄을 만들지 않는다)
  const younger = a.younger ?? '';
  if (n > AUTO_RESTOCK_NOTE_FOLD) return `${head} (원액 ${a.used})${short} (최근 ${AUTO_RESTOCK_SHORT_WINDOW}달 ${n}번째)${younger}`;
  return `${head} (목표 ${a.target.toLocaleString()}병 = ${a.months}개월분, 원액 ${a.used})${short}${a.relabel}${younger}`;
}

/** [결정 #469] 보충 메모 꼬리의 표지 — 결산 메모를 세는 쪽(`uiVolume.ts WATCH_NOTES`)이 이 말로 찾는다 */
export const RESTOCK_YOUNGER_MARK = '어린 원액으로 채웠다';
/**
 * [결정 #469] 자동 납품이 지금 병보다 1년 넘게 어린 원액으로 채운 달 — 손 보충 줄(S2 · `Bottling.tsx`)과 같은 말을 그 달 보충 메모 꼬리에 붙인다(새 결산 메모 줄 없음).
 * 11차 판의 어린 보충은 자동 납품에서 났다(163개월 「마스터스초이스」 아는 75.1 / 참 54.1 — 무연산이라 [결정 #451] 「표기가 내려감」 메모도 없었다).
 * 규칙 · 숫자는 그대로다 — 품질 이월([결정 #346])은 건드리지 않고 그 사실만 말한다. 조건은 `restockYounger`(12개월 이상 어림).
 * 꼬리에 「→」 · 「표기」 · 통 번호 · 「⚠」를 쓰지 않는다(⚠는 [결정 #451] 값 경고의 표지) — 표기 메모를 찾는 쪽(ARCH `unsoldCause.ts` · `uiVolume.ts`)과 후보 통 메모(`tags.ts noteCandidateUse`)가 그 글자로 고른다
 */
export function restockYoungerTail(old: Pick<Product, 'oakMonths'>, batchOakMonths: number | undefined): string {
  const y = restockYounger(old, batchOakMonths);
  return y ? ` · 지금 병보다 ${y.years}년 ${RESTOCK_YOUNGER_MARK}(목재 ${y.from}개월 병에 ${y.to}개월 원액) — 품질 숫자는 이전 병 기준이라 실제는 낮을 수 있다` : '';
}

// ───────────── [결정 #452] 통 다툼 메모 — 권고 셋 · 되풀이면 접기 ─────────────

/** 같은 통 다툼 메모가 이만큼 이어지면 메모를 접고 할 일(ARCH alerts `restock-contest`)로 한 번 올린다 `[튜닝]` — ARCH 안 3달 */
export const AUTO_RESTOCK_CONTEST_FOLD = 3;
const contestNotePrefix = (p: Pick<Product, 'name'>) => `자동 납품 「${p.name}」이 어린 통 `;

/** 통 다툼 메모가 연달아 나온 달 수 — 가장 최근 결산부터 이 제품의 다툼 메모가 이어진 만큼(접힌 메모 포함). 자동 납품이 꺼져 있으면 0. ARCH 할 일이 읽는다 */
export function autoRestockContestMonths(s: GameState, p: Product): number {
  if (!p.autoRestock) return 0;
  const reps = s.history.reports;
  let n = 0;
  for (let i = reps.length - 1; i >= 0 && reps[i]!.notes.some((x) => x.startsWith(contestNotePrefix(p))); i--) n++;
  return n;
}

/**
 * 통 다툼 메모 한 줄 ([결정 #452]) — `n`은 이번 달을 넣은 연속 달 수.
 * `AUTO_RESTOCK_CONTEST_FOLD`달까지는 권고 셋을 적는다: (1) 어린 통을 가져가는 제품의 하한을 올린다 (2) 못 채우는 제품의 하한을 내린다 — 표기가 내려가니 값 확인
 * (3) 아껴 둘 통에 「보호」 태그. 11차: 같은 메모가 21번 나왔고 오너는 (2)를 골라 271,100원 제품이 1년 표기가 됐다(`prod.md` 11절). 그 뒤는 짧게 접는다(머리말이 같아 계속 센다)
 */
export function autoRestockContestNote(s: GameState, p: Product, c: { rival: Product; rivalFloor: number; youngCasks: number }, n: number): string {
  const head = `${contestNotePrefix(p)}${c.youngCasks}개를 가져간다 — 「${c.rival.name}」(${Math.floor(c.rivalFloor / 12)}년 이상 통)은 통이 모자라 못 채우는 중`;
  if (n > AUTO_RESTOCK_CONTEST_FOLD) return `${head} (${n}달째 — 할 일 참고)`;
  return `${head}. 고르기: ${autoRestockContestChoices(s, p, c)}`;
}

/** 통 다툼 권고 셋 ([결정 #452]) — 결산 메모 · 할 일(ARCH) · 판매 화면 다툼 줄(MKT)이 같은 문구를 쓰게 한 곳에 둔다 */
export function autoRestockContestChoices(s: GameState, p: Product, c: { rival: Product; rivalFloor: number }): string {
  const myYears = Math.floor(autoRestockFloor(s, p) / 12);
  const rivalLabel = c.rival.ageYears ?? Math.floor(c.rivalFloor / 12);
  const drop = myYears < rivalLabel ? ` — 표기가 ${rivalLabel}년 → ${myYears >= 1 ? `${myYears}년` : '1년 미만'}으로 내려가니 값을 확인` : '';
  return `(1) 「${p.name}」 통 하한을 ${Math.floor(c.rivalFloor / 12)}년으로 올린다 (2) 「${c.rival.name}」 통 하한을 내린다${drop} (3) 아껴 둘 통에 「보호」 태그(자동 납품이 쓰지 않는다)`;
}

// ───────────── [결정 #451] 표기가 내려가면 값을 함께 — 눈에 띄게 할 문턱 ─────────────

/** 보충 뒤 지금 값이 새 기준가의 이 배수 이상이면(값이 앞 표기에 맞춘 그대로) 눈에 띄게 알린다 `[튜닝]` — 11차 넷은 × 5.9 ~ 6.9였다 */
export const LABEL_SHIFT_LOUD_MULTIPLE = 1.5;

/** 결산 메모 · 병입 화면 보충 줄이 「⚠」(주황)로 보일까 — 표기를 아예 잃거나, 지금 값이 새 기준가 × `LABEL_SHIFT_LOUD_MULTIPLE` 이상 */
export function labelShiftLoud(sh: Pick<LabelShift, 'change' | 'demandNow' | 'demandAfter' | 'price' | 'suggestedAfter'>): boolean {
  if (sh.change.lost) return true;
  const { multiple } = labelShiftParts(sh);
  return multiple != null && multiple >= LABEL_SHIFT_LOUD_MULTIPLE;
}

/** 용기 통이 필요한 제품의 "못 채웠다" 사유 (#369) — 탱크로 대신하지 않는다 */
const vesselNeedText = (s: GameState, p: Product): string | null => {
  const vn = autoRestockVesselNeed(s, p);
  return vn ? ` (${vn.vessel === 'onggi' ? '옹기' : '오크 통'}에서 ${vn.months}개월 이상 쉰 같은 레시피 통이 필요 — 탱크 원액으로 대신하지 않는다)` : null;
};

/** 위스키 「못 채웠다」 사유 — [결정 #399] 정책 · 상한 · 통 종류가 막았으면 그 사유, 아니면 지금 문구(표기 · 피니시 · 도수) */
const whiskyShortText = (s: GameState, p: Product): string => {
  const why = autoRestockShortReason(s, p);
  if (why) return ` (${why} — ${why.startsWith(KEPT_ONLY) ? '통입을 늘리거나 자동 납품 개월을 줄이세요(남긴 통을 쓰려면 띠 정책을 바꾸거나 손으로 병입)' : '띠 정책 · 통 범위를 바꾸거나 손으로 병입하세요'})`;
  const floor = autoRestockFloor(s, p);
  const ceil = autoRestockCeiling(s, p);
  const age = whiskyRange(s, p) ? `${floor}개월 이상${ceil < Infinity ? ` ~ ${ceil}개월 이하` : ''}` : p.ageYears ? `${p.ageYears}년 이상` : '법정 숙성 이상';
  return ` (${age} 숙성·같은 피니시·도수 ${Math.round(p.abv * 1000) / 10}% 이상 통이 필요)`;
};

/** 판매 직전(틱 5단계 맨 앞): 자동 납품을 켠 제품을 차례로 채운다. 결과는 리포트 메모에 남는다 */
export function applyAutoRestock(s: GameState, report: MonthReport, monthOfYear = calendar(s).monthOfYear): void {
  for (const p0 of [...s.commerce.products]) {
    if (!p0.autoRestock) continue;
    const p = s.commerce.products.find((x) => x.id === p0.id);
    if (!p) continue;
    // 통 다툼 (#297 ①) — 하한이 더 긴 제품이 굶는 달에 이 제품이 어린 통을 가져가면 알린다(가져가는 것은 그대로 — 판단은 플레이어)
    const contest = autoRestockContest(s, p, monthOfYear);
    if (contest) report.notes.push(autoRestockContestNote(s, p, contest, autoRestockContestMonths(s, p) + 1));
    const plan = autoRestockPlan(s, p, monthOfYear);
    if (!plan) {
      // 원액이 있는데 계획이 빈 달(모자란 양이 1병 안팎이라 원액 0.5L 미만 — 9차 판 65개월째 뉴본 그레인)은 「원액이 없다」가 틀린 안내라 메모하지 않는다(채우는 양은 그대로)
      if (p.stockBottles < autoRestockTarget(s, p, monthOfYear) && (!autoRestockSources(s, p).length || (blendedRestock(p, s) && autoRestockShortReason(s, p)))) report.notes.push(autoRestockStarvedNote(s, p, `${starvedNote(p)}${isWhiskyCategory(p.category) ? whiskyShortText(s, p) : vesselNeedText(s, p) ?? ' (탱크 원액 필요)'}`));
      continue;
    }
    const pv = previewBlend(s, plan.components, plan.opts);
    if (!pv.ok) { report.notes.push(`자동 납품 「${p.name}」 건너뜀 — ${pv.errors.join(' / ')}`); continue; }
    // 병입 때 나가는 현금 = 포장·병입 인건비 (원액 원가는 이미 쓴 돈) — 병당 원가에서 원액 몫을 뺀다
    const spirit = plan.components.reduce((tot, c) => { const l = c.source === 'cask' ? s.inventory.casks.find((k) => k.id === c.id)?.contents : s.inventory.lots.find((k) => k.id === c.id); return tot + (l ? c.liters * l.abv * l.costPerLPA : 0); }, 0);
    const cost = Math.max(0, Math.round(pv.unitCost * pv.bottles - spirit));
    if (s.finance.cash < cost) { report.notes.push(`자동 납품 「${p.name}」 건너뜀 — 현금 부족(병입비 약 ${cost.toLocaleString()}원)`); continue; }
    const before = p.stockBottles;
    const labelBefore = productAgeLabel(p); // [P-MKT-59 · #444 ⑤] 표기가 바뀐 달만 메모에 덧붙인다(11차: 「오크소주」가 1개월 통으로 표기를 잃었는데 기록이 없었다)
    const finishOff = restockFinishOff(p, pv.finishMonths); // [결정 #362] 이 보충으로 피니시 표기 효과가 꺼지면 알린다(채우는 것은 그대로 — 판단은 플레이어)
    // [결정 #451] 표기가 바뀌면 수요 · 값 배수를 함께 — 보충 전 상태(아는 품질)로 센다(보충 뒤로 세면 「지금 = 새」가 된다). 표기가 그대로인 달은 셈하지 않는다
    const batchAge = { ageYears: pv.ageYears, oakMonths: pv.minOakMonths, restMonths: pv.minRestMonths };
    const shift = restockLabelChange(p, batchAge) ? labelShift(knownState(s), p, monthOfYear, batchAge) : null;
    const younger = restockYoungerTail(p, pv.minOakMonths); // [결정 #469] 보충 전 제품의 목재 개월과 견준다(보충 뒤에는 짧은 쪽으로 내려간다)
    const res = executeBlend(s, plan.components, plan.opts);
    if (res.error || !res.product) { report.notes.push(`자동 납품 「${p.name}」 실패 — ${res.error ?? ''}`); continue; }
    const used = plan.components.map((c) => c.source === 'cask' ? c.id : '탱크').filter((v, i, a) => a.indexOf(v) === i).join(', ');
    const pct = res.product.stockBottles < plan.target ? Math.round((res.product.stockBottles / plan.target) * 100) : null;
    const labelAfter = productAgeLabel(res.product);
    const relabel = labelBefore && labelAfter !== labelBefore
      ? shift ? ` — ${labelShiftLoud(shift) ? '⚠ ' : ''}${labelShiftText(shift)}` : ` — 표기 「${labelBefore}」 → ${labelAfter ? `「${labelAfter}」` : '없음'}`
      : '';
    report.notes.push(autoRestockFillNote(s, res.product, { added: res.product.stockBottles - before, target: plan.target, months: autoRestockMonths(p0), used, pct, relabel, younger }));
    if (finishOff) report.notes.push(`자동 납품 「${res.product.name}」 — 피니시 ${finishOff.after}개월 원액이 섞여 피니시 표기 효과가 꺼졌다(${finishOff.min}개월 이상이어야 켜진다 · 전 ${finishOff.before}개월)`);
    // 결산표에 보이게 — 현금은 executeBlend가 이미 뺐다(리포트 표시용)
    report.expenses[AUTO_RESTOCK_EXPENSE] = (report.expenses[AUTO_RESTOCK_EXPENSE] ?? 0) + cost;
  }
}

// ───────────── [결정 #537] 원액 수지 — 몰트 통 전망 (화면 읽기 전용 · MKT 판매 칸 · 할 일 한 줄이 읽는다) ─────────────
// 오너 최종 시험 1판(85개월): 자동 납품이 몰트를 12 ~ 36개월에 다 가져가 예비 4통만 남았는데, 108개월 전에는 알리는 줄이 없었다.
// 이 두 함수는 상태를 읽기만 한다(sim 출력 · 세이브 불변). 단위는 플레이어가 보는 「통」 — 200L 통 · 통입 도수 63.5%(손 통입 기본 · 자동 통입 상한과 같다)

/** 알코올 L(LPA) → 통 몫 — lpa ÷ (통 크기 × 통입 도수). 0 이하이거나 숫자가 아니면 0 */
export function lpaToCasks(lpa: number, sizeL = 200, entryAbv = 0.635): number {
  if (!(lpa > 0) || !(sizeL > 0) || !(entryAbv > 0)) return 0;
  return lpa / (sizeL * entryAbv);
}

/**
 * 몰트 통 전망 — `over12`: 위스키 숙성 기준(지역 최소 개월, 한국 12개월)을 채운 자사 몰트 나무 통 수(고객 소유 · 아는 오염 · 매입 원액 빼고),
 * `reserved`: 그중 플래그십 예비(`reserveCaskIds` — 자동 기능이 쓰지 않는다), `prodCasksPerMonth`: 몰트 생산 지시가 매달 만드는 원액의 통 몫
 * (설비 · 인력으로 실제 만들 수 있는 배치 수 × 정상 배치 LPA — `whiskyOutlook`의 지시 몫과 같은 셈)
 */
export function maltCaskOutlook(s: GameState): { over12: number; reserved: number; prodCasksPerMonth: number } {
  const min = whiskyMinMonths(regionOf(s).whisky);
  const reserve = reserveCaskIds(s);
  let over12 = 0, reserved = 0;
  for (const c of s.inventory.casks) {
    const l = c.contents;
    if (!l || c.owner || c.contaminationKnown || l.sourced || l.kind !== 'malt' || vesselMaterial(c) !== 'wood' || l.oakMonths < min) continue;
    over12++;
    if (reserve.has(c.id)) reserved++;
  }
  const feasible = new Map(orderPlan(s, { steady: true }).map((x) => [x.recipeId, x.feasible]));
  let lpa = 0;
  for (const o of s.production.orders) {
    const r = s.production.recipes.find((x) => x.id === o.recipeId);
    if (!r || r.kind !== 'malt' || o.batchesPerMonth <= 0) continue;
    const b = steadyBatch(s, r);
    if (b) lpa += b.lpa * (feasible.get(r.id) ?? o.batchesPerMonth);
  }
  return { over12, reserved, prodCasksPerMonth: lpaToCasks(lpa) };
}
