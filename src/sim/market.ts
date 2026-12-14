import { DISTRIBUTION, logisticsCost } from './content/catalog';
import { finishLabelOn } from './finishLabel';
import { agedWhitePerception, BRANDS, FINISH_LABEL, PRICE_CURVE, SKU, STYLE, STYLE_WEIGHTS } from './content/market';
import { rivalShare } from './rivals';
import { awarenessOf, brandLuxuryFactor, brandMarketing, brandOf, houseBrand, secondBrands } from './brands';
import { consumerPrice, refPricePerL, regionOf, siteOf, traditionalTaxFactor, type RegionDef } from './content/regions';
import { outboundLogistics } from './sites';
import { DUTY_FREE, dutyFreeDemand, dutyFreeEditionAppeal } from './dutyFree';
import { agePerception, isWhiskyCategory } from './blending';
import { overhangFactor, retailCapacityCases, RETAIL } from './retail';
import { ownershipOversold, OWNERSHIP } from './investment';
import { clamp } from './flavor';
import { hexOf } from './blendRadar';
import { RARE, trendFactor } from './blendTable';
import { calendar, staffOf } from './util';
import { mod } from './modifiers';
import { flavorTrendFactorOf, trendWalkOf } from './mktKnobs'; // F6b 난이도 손잡이(취향 #313)
import { packagingAppealFactor } from './packaging';
import type { ExportEntry, ExportSale, GameState, MonthReport, Product, ProductCategory } from './types';
import { EXPORT_MARKETS, EXPORT_SALES, tariffKey, type ExportMarketDef } from './content/exports';
import { rngFor, type Rng } from './rng';
import { sellFromLots } from './lots'; // F3 판매 사건(코어 입구) — 로트·사건만, stockBottles 차감은 여기서
import { hidesProductQuality, knownProductQuality } from './productView'; // F5d 읽기 한 함수(코어)
import { coverageShare } from './staffTaskRules'; // [결정 #412] 시음회 맞바꿈(MGT 잎)

// 수요 공식 (PRD §9.2) — 수치 [튜닝]

/** 유통 커버리지: 영업 직원 네트워크 스탯 기반 */
export function coverage(s: GameState): number {
  return clamp(0.03 + staffOf(s, 'sales').reduce((t, x) => t + 0.04 * coverageShare(x, s) + (x.stats.b / 100) * 0.12 * coverageShare(x, s), 0), 0, 1); // [결정 #412 · #440] 시음회가 열리는 달의 영업은 몫 × 0.5(MGT staffTaskRules) — 평소 업무 · 여는 달이 아니면 × 1
}

/** 영업 협상 스탯: 유통 마진 최대 10% 절감 → 소비자가 배수 */
export function markupFactor(s: GameState): number {
  const best = Math.max(0, ...staffOf(s, 'sales').map((x) => x.stats.c));
  return (1 - 0.1 * (best / 100)) * mod(s, 'consumerPrice:all');
}

/** 제품의 병당 소비자가 (지역 세제·유통 마진·영업 협상·이벤트 반영) */
export function productConsumerPrice(s: GameState, p: Pick<Product, 'price' | 'bottleMl' | 'abv' | 'traditional'>, region: RegionDef = regionOf(s)): number {
  return consumerPrice(region, p.price, p.bottleMl, p.abv, markupFactor(s), traditionalTaxFactor(region, p.traditional, s.commerce.traditionalReleasedL, s.commerce.traditionalPrevYearL));
}

/** 소비자가 내역 (병당) — 판매 화면의 주세 내역. 합계는 productConsumerPrice와 같다 */
export interface PriceBreakdown {
  /** 출고가 — 우리가 받는 값(매출) */
  price: number;
  /** 종가세(출고가 × 세율 × 경감) */
  adValoremTax: number;
  /** 교육세(주세의 n%) */
  educationTax: number;
  /** 종량세(LPA당) */
  specificTax: number;
  /** 주세 경감 배수 (전통주 구간 경감, 없으면 1) */
  reliefFactor: number;
  /** 부가세 */
  vat: number;
  /** 도소매 마진 (영업 협상·이벤트 반영) */
  retail: number;
  consumer: number;
}

export function priceBreakdown(s: GameState, p: Pick<Product, 'price' | 'bottleMl' | 'abv' | 'traditional'>, region: RegionDef = regionOf(s)): PriceBreakdown {
  const relief = traditionalTaxFactor(region, p.traditional, s.commerce.traditionalReleasedL, s.commerce.traditionalPrevYearL);
  const lpa = (p.bottleMl / 1000) * p.abv;
  const adValoremTax = p.price * region.tax.adValorem * relief;
  const educationTax = adValoremTax * region.tax.education;
  const specificTax = region.tax.specificPerLPA * lpa * relief;
  const taxed = p.price + adValoremTax + educationTax + specificTax;
  const vat = taxed * region.tax.vat;
  const consumer = productConsumerPrice(s, p, region);
  return { price: p.price, adValoremTax, educationTax, specificTax, reliefFactor: relief, vat, retail: consumer - taxed - vat, consumer };
}

/**
 * 매력도의 위스키 숙성 배수 ([결정 #290] B1-1 → [결정 #301] c3h): 3년(pivotMonths)까지는 agePerception 그대로(어린 할인 포함),
 * 3년 넘는 몫은 기울기를 slopeAbove(½)만 — 3년 넘는 숙성 가치의 나머지는 권장가·기대가가 맡는다.
 * c3 원안(3년에서 자름)은 기본 정책 A에서 "25% 장기 보유"가 "전량 3년"보다 손해(t −1.1 ~ −2.1)라 #273을 깼고, ½은 무승부(t −0.3 ~ +0.6) — `[튜닝]`
 */
export const AGE_APPEAL = { pivotMonths: 36, slopeAbove: 0.5 } as const;
export function ageAppeal(oakMonths: number, category: ProductCategory): number {
  const a = agePerception(oakMonths, category), c = agePerception(AGE_APPEAL.pivotMonths, category);
  return a > c ? c + (a - c) * AGE_APPEAL.slopeAbove : a;
}

/**
 * 향미 방향 항 f2 "스타일 = 플레이어 선택" ([결정 #290] B1-9) — 몰트 위스키만, 시장 key(국내 = 지역 id, 수출 = 시장 id)의 가중표(content/market.ts STYLE_WEIGHTS).
 * 피트 배수 = 1 + peatShare × (w_peat − 1) · 통 배수 = 1 + Σ 통 계열 비중 × (w_통 − 1). 비중을 선형으로 써서 블렌드에 계단이 없다.
 * 기본 레시피(언피트 × ex-버번, 기록 전 제품 = peatShare·caskMix 없음)는 모든 시장 ×1 → 총수요 보존.
 * incense: 이 판에 걸린 인센스 프리미엄 배수(>1이면 미즈나라 가중과 큰 쪽 하나만 — 순수 미즈나라면 max(인센스, w_미즈나라)).
 * 피니시 통: "피니싱은 개월 가중으로"(구조 규칙) — 통 구성은 개월 가중 기록(`caskMonthsMix`, PROD #374)을 먼저 읽는다. 피니싱한 원액이 섞였을 때만 기록되고,
 * 없으면 `caskMix`와 같다. 기록 전에 병입한 피니시 제품(옛 세이브)은 마지막 통만 아니까 피니시 통 몫을 중립(×1)으로 둔다(3개월 피니시가 통째로 그 통 대접을 받지 않게)
 */
export function styleFit(p: Pick<Product, 'category' | 'peatShare' | 'caskMix' | 'caskMonthsMix' | 'finish'>, key: string, incense = 1): number {
  if (p.category !== 'whisky') return 1;
  const w = STYLE_WEIGHTS[key];
  if (!w) return 1;
  const peat = 1 + clamp(p.peatShare ?? 0, 0, 1) * (w.peat - 1);
  let cask = 1;
  const months = p.caskMonthsMix;
  for (const c of months ?? p.caskMix ?? []) {
    if (!months && p.finish && c.typeId === p.finish) continue;
    let wc = w.casks[c.typeId] ?? 1;
    if (c.typeId === 'mizunara_hogshead' && incense > 1) wc = Math.max(1, wc / incense);
    cask += c.share * (wc - 1);
  }
  return peat * cask;
}

/** 매력도. styleKey = 향미 방향 항 f2의 시장(기본 = 국내 지역 s.regionId, 수출은 그 시장 id) */
export function appeal(p: Product, s?: Pick<GameState, 'world' | 'month' | 'regionId' | 'difficulty'>, styleKey: string | undefined = s?.regionId): number {
  const aged = p.category === 'whisky' || p.category === 'blended_whisky' || p.category === 'grain_whisky';
  // 숙성 가치 ([결정 #290] B1-1 → [결정 #301] c3h): 매력도의 3년 넘는 숙성 기울기는 절반 — 나머지는 권장가·기대가(expectedPricePerL)가 맡는다.
  // 어린 위스키 할인(3년 미만 < ×1.18)은 그대로. 숙성 소주 표기(#217)는 그대로
  const ageBonus = aged ? ageAppeal(p.oakMonths ?? (p.ageYears ?? 0) * 12, p.category) : agedWhitePerception(p.category, p.oakMonths, p.restMonths);
  const lux = packagingAppealFactor(p); // 패키징 매력 배수 — 조합 점수(#248) 0~30 → 1.0~1.15, 프리셋은 옛 PACKAGING[id].luxury와 같다
  // 시장 국면: 피트·셰리 유행
  // 시장 국면: 향미 트렌드 이동 (결정 #125 — 옛 피트·셰리 계단식 보정치를 육각형 축 기반 연속 배수로 대체)
  // F6b [결정 #313] 향미 유행의 세기 — 난이도 `taste.flavorTrendStrength`가 배수의 1에서의 거리를 늘리고 줄인다(Normal ×1 = 그대로)
  const tf = s ? flavorTrendFactorOf(s, trendFactor(s, p.hex ?? hexOf(p.flavor))) : 1;
  const trend = s ? mod(s, 'appeal:all') * tf : 1;
  // 블렌딩 테이블 (결정 #124): 평론가 의뢰 블렌드는 기간 한정 가산, 코어 레인지는 일관성(0.9~1.1), 레어 싱글 캐스크
  const blendBonus = !p.blend ? 1
    : p.blend.source === 'critic' ? (s && p.blend.untilMonth != null && s.month < p.blend.untilMonth ? 1 + (p.blend.appealBonus ?? 0) : 1)
    : p.blend.source === 'core' ? 0.9 + 0.2 * (p.blend.score / 100)
    : 1;
  const rare = p.rareSingleCask ? RARE.singleCaskAppeal : 1;
  const region = s ? regionOf(s) : null;
  // 매입 원액 병입의 브랜드 가치: 싸게 사 온 원액일수록 감점, 비싼 원액이면 감점이 줄어든다
  const brand = 1 - (region?.sourcedPenalty ?? 0.4) * p.sourcedShare * (1 - (p.sourcedPrestige ?? 0));
  // 지역 프리미엄 표기(재패니즈 위스키 등)를 못 채운 위스키
  const label = region?.whisky.premiumLabel && aged && !p.premiumLabel ? region.whisky.premiumLabel.appealWithout : 1;
  // 지역 특산물
  const specialty = p.specialty ? region?.specialties?.find((x) => x.id === p.specialty)?.appealBonus ?? 1 : 1;
  // 입지 특성 (결정 #86~): 대형 유통 입점은 숙성 위스키의 프리미엄 이미지를 깎는다 / 미즈나라 인센스 향은 일본 프리미엄 / 면세 한정판
  const premium = s && aged ? mod(s, 'appeal:premium') : 1;
  const incense = region?.incensePremium && (p.flavor.incense ?? 0) >= 8 ? region.incensePremium : 1;
  // 향미 방향 항 f2 (결정 #290 B1-9) — 스타일 보너스 × 향미 트렌드 ≤ STYLE.capWithTrend(트렌드만으로 넘는 몫은 그대로, 스타일 보너스만 줄인다)
  const fit = styleKey ? styleFit(p, styleKey, incense) : 1;
  const style = fit > 1 ? Math.min(fit, Math.max(1, STYLE.capWithTrend / tf)) : fit;
  const edition = dutyFreeEditionAppeal(p);
  // 브랜드 방패 ([결정 #235] A): 브랜드 럭셔리 B_b와 제품 L_p의 차이 — 세컨드 브랜드가 열리는 모드에서만
  const shield = brandLuxuryFactor(s as Partial<GameState> | undefined, p);
  const finish = finishLabelOn(p) ? FINISH_LABEL.appeal : 1; // [결정 #362] 피니시 표기 — 매력도 배수(#270 A, 통 종류와 무관)
  return finish * Math.pow(Math.max(p.quality, 1) / 60, 1.6) * (0.6 + 0.4 * (p.typicity / 100)) * lux * ageBonus * brand * label * specialty * trend * premium * incense * edition * blendBonus * rare * shield * style;
}

/** 브랜드 가치가 낮은 매입 원액 병입은 저가 하이볼 수요라 가격에 훨씬 민감하다 */
export const sourcedElasticityFactor = (p: Pick<Product, 'sourcedShare' | 'sourcedPrestige'>) => 1 + 0.6 * p.sourcedShare * (1 - (p.sourcedPrestige ?? 0));

// ── 같은 카테고리 제품끼리 수요 나눔 (#154, PRD §9.2 · §15.3 #12) ──
// 옛 공식: 제품마다 도달률 ÷ √n → 똑같은 제품을 n개 내면 총수요 √n배, 약한 제품을 하나 더 내도 강한 제품이 1/√2로 깎였다.
// 새 공식(CES): 단독 수요 x_i로 총수요 = (Σx^ρ)^(1/ρ), 제품 i의 몫 ∝ x_i^ρ → 배수 = (x_i^ρ / Σx^ρ)^(1 − 1/ρ)

/** 단독 수요 목록 → 제품별 나눔 배수 (같은 카테고리·같은 채널끼리). 단독 수요가 0인 제품은 0 */
export function skuSplit(xs: readonly number[], rho = SKU.rho): number[] {
  const pow = xs.map((x) => (x > 0 ? Math.pow(x, rho) : 0));
  const total = pow.reduce((t, x) => t + x, 0);
  return pow.map((x) => (total > 0 && x > 0 ? Math.pow(x / total, 1 - 1 / rho) : x > 0 ? 1 : 0));
}

/** 같은 카테고리 제품이 n개이고 단독 수요가 모두 같다고 볼 때의 배수 — 제품 수만 아는 호출자(미리보기)용 */
export const skuSplitEqual = (n: number, rho = SKU.rho) => Math.pow(Math.max(1, n), 1 / rho - 1);

/** 제품 목록을 카테고리별로 묶어 나눔 배수를 매긴다. standalone = 단독 수요(병 단위여도 같은 카테고리 안에서는 L로 바꿔 비교) */
function splitByCategory(items: readonly { p: Product; standaloneBottles: number }[]): Map<string, number> {
  const byCat = new Map<ProductCategory, { p: Product; standaloneBottles: number }[]>();
  for (const it of items) byCat.set(it.p.category, [...(byCat.get(it.p.category) ?? []), it]);
  const out = new Map<string, number>();
  for (const list of byCat.values()) {
    // 중첩 나눔 ([결정 #235] B, PRD §11.2.1): 카테고리 안을 브랜드 라인별로 먼저 묶어 ρ_in(SKU.rho)으로 나누고,
    // 브랜드 묶음끼리 다시 ρ_out(SKU.rhoBrand)으로 나눈다. 배수 = 브랜드 안 배수 × 브랜드 배수. 브랜드가 하나면 옛 식과 같다
    const byBrand = new Map<string, { p: Product; standaloneBottles: number }[]>();
    for (const it of list) byBrand.set(it.p.brandId ?? '', [...(byBrand.get(it.p.brandId ?? '') ?? []), it]);
    const groups = [...byBrand.values()];
    const totals: number[] = [];
    for (const g of groups) {
      const litres = g.map((x) => (x.standaloneBottles * x.p.bottleMl) / 1000);
      const f = skuSplit(litres);
      g.forEach((x, i) => out.set(x.p.id, f[i]!));
      totals.push(Math.pow(litres.reduce((t, l) => t + (l > 0 ? Math.pow(l, SKU.rho) : 0), 0), 1 / SKU.rho));
    }
    if (groups.length < 2) continue;
    const h = skuSplit(totals, SKU.rhoBrand);
    groups.forEach((g, k) => g.forEach((x) => out.set(x.p.id, out.get(x.p.id)! * h[k]!)));
  }
  return out;
}

// ── 가격 반응 곡선 (결정 #198, PRD §9.2) ──
// 옛 공식: 수요 ∝ (소비자가/기준가)^(−ε) — 탄력성이 어디서나 같다. 위스키는 ε 1.1 × 영업 매력 보정 ≈ 1.0이라
// 값을 몇 배로 바꿔도 매출이 그대로였고(3차 플레이테스트: 출고가 8천 원~195만 원 모두 월 550만 원), 비쌀수록 무조건 이득이었다.
// 새 공식: 이 제품의 기대 소비자가 E(기준가 × √(품질/60) × 숙성 인식 — 권장 출고가의 소비자가)에서 옛 곡선과 값·기울기가 같고,
// 국소 탄력성 = ε × (소비자가/E)^K — 기대가보다 비쌀수록 가파르고(값을 크게 올리면 수요가 무너진다), 쌀수록 완만하다(값을 크게 내려도 수요가 끝없이 늘지 않는다).
//   ln 수요 = −ε·ln(E/기준가) − ε·((소비자가/E)^K − 1)/K          K → 0이면 옛 공식

/** 이 제품을 사는 사람이 기대하는 소비자가(원/L) — 권장 출고가(blending.ts suggestedPrice)가 맞추는 값과 같다 */
export function expectedPricePerL(region: RegionDef, p: Pick<Product, 'category' | 'abv' | 'quality' | 'oakMonths' | 'ageYears' | 'restMonths'> & Pick<Product, 'finish' | 'finishMonths'>): number {
  const aged = isWhiskyCategory(p.category);
  // 위스키는 숙성 인식, 숙성 소주·고량주는 숙성 표기(#217) — 매력도(appeal)와 같은 배수
  const ageBonus = aged ? agePerception(p.oakMonths ?? (p.ageYears ?? 0) * 12, p.category) : agedWhitePerception(p.category, p.oakMonths, p.restMonths);
  const finish = finishLabelOn(p) ? FINISH_LABEL.expectedPrice : 1; // [결정 #362] 피니시 표기 — 기대 가격 배수(#270 A)
  return refPricePerL(region, p.category, p.abv) * Math.sqrt(Math.max(p.quality, 20) / 60) * ageBonus * finish;
}

/** 가격 계수 — consumer·ref·expected는 원/L, elasticity는 기대가에서의 탄력성 */
export function priceResponse(consumerPerL: number, refPerL: number, expectedPerL: number, elasticity: number, k = PRICE_CURVE.k): number {
  const base = Math.pow(expectedPerL / refPerL, -elasticity);
  if (k <= 0) return base * Math.pow(consumerPerL / expectedPerL, -elasticity);
  return base * Math.exp((-elasticity * (Math.pow(consumerPerL / expectedPerL, k) - 1)) / k);
}

export interface DemandBreakdown {
  marketL: number;
  /** 도달률(인지도 × 커버리지 × 점유 상한) — 나눔 전 */
  reach: number;
  /** 같은 카테고리 제품끼리 나눔 배수 (1 = 혼자) */
  split: number;
  appeal: number;
  consumerPricePerL: number;
  refPricePerL: number;
  priceFactor: number;
  demandBottles: number;
}

/** 국내 수요 — sameCategoryCount는 같은 카테고리 제품 수(단독 수요가 같다고 보는 근사, skuSplitEqual). 정확한 나눔은 domesticDemands */
export function demandFor(s: GameState, p: Product, sameCategoryCount: number, monthOfYear: number, region: RegionDef = regionOf(s)): DemandBreakdown {
  return demandWithSplit(s, p, skuSplitEqual(sameCategoryCount), monthOfYear, region);
}

/** 이번 달 국내 수요 — 재고 있는 제품끼리 카테고리별로 정확히 나눈다(runSales·판매 화면). 재고 없는 제품은 없다 */
export function domesticDemands(s: GameState, monthOfYear: number, region: RegionDef = regionOf(s)): Map<string, DemandBreakdown> {
  const alone = s.commerce.products.filter((p) => p.stockBottles > 0).map((p) => ({ p, d: demandWithSplit(s, p, 1, monthOfYear, region) }));
  const f = splitByCategory(alone.map((x) => ({ p: x.p, standaloneBottles: x.d.demandBottles })));
  return new Map(alone.map(({ p, d }) => { const k = f.get(p.id) ?? 1; return [p.id, { ...d, split: k, demandBottles: d.demandBottles * k }]; }));
}

/**
 * 품절 제품을 다시 채웠을 때의 이번 달 국내 수요 — 재고 있는 같은 범주 제품과 손님을 나눈 뒤 값(`domesticDemands`와 같은 나눔).
 * 판매 화면 품절 배지 「다시 채우면 수요 약 n병/월」이 읽는다. 전에는 나누기 전 값(`demandFor(…, 1)`)이라 9차 판 134개월째 옹기소주가 2,062병(나눈 뒤 약 1,500)으로
 * 크게 보였다(MKT 분석 `docs/playtest/9/mkt.md` 「134개월」 §4.1 · PM 2026-11-24). 상태 · 판매 셈 불변. 화면은 `knownState`를 넘겨 아는 품질로 센다
 */
export function restockedDemand(s: GameState, p: Product, monthOfYear: number, region: RegionDef = regionOf(s)): DemandBreakdown {
  const q: Product = p.stockBottles > 0 ? p : { ...p, stockBottles: 1 };
  const alone = [...s.commerce.products.filter((x) => x.stockBottles > 0 && x.id !== p.id), q].map((x) => ({ p: x, d: demandWithSplit(s, x, 1, monthOfYear, region) }));
  const f = splitByCategory(alone.map((x) => ({ p: x.p, standaloneBottles: x.d.demandBottles })));
  const d = alone.at(-1)!.d;
  const k = f.get(p.id) ?? 1;
  return { ...d, split: k, demandBottles: d.demandBottles * k };
}

/** 품절 손실 어림(T8)이 보는 기간 — 이 안에 팔린 적이 없으면 「그만 판 제품」으로 보고 뺀다 */
export const STOCKOUT_LOOKBACK_MONTHS = 6;

/**
 * 품절 손실 어림 ([결정 #410] T8 · `docs/playtest/9/mkt.md` §4) — **판매 전** 재고 0이고 최근 6개월 결산에 판 병이 있는 진열 제품마다
 * 「다시 채웠다면 이번 달 국내 수요」(`restockedDemand` — 품절 배지와 같은 셈, 같은 범주 나눔, 잡음 없음)를 병으로 적는다.
 * 보관한 제품(`productArchive`) · 면세 전용 한정판은 빠진다. 판매 셈과 같은 길이라 참 품질로 센다 — 화면은 아는 품질로 다시 세거나 병 수만.
 * 난수 · 상태 불변(기록만). 판매 중 바닥난 제품은 그달 `sales[].demandBottles`에 이미 있다
 */
export function stockoutDemands(s: GameState, monthOfYear: number): { productId: string; bottles: number }[] {
  const sold = new Set(s.history.reports.slice(-STOCKOUT_LOOKBACK_MONTHS).flatMap((r) => r.sales.filter((x) => x.bottles > 0).map((x) => x.productId)));
  const out: { productId: string; bottles: number }[] = [];
  for (const p of s.commerce.products) {
    if (p.stockBottles > 0 || p.dutyFreeOnly || !sold.has(p.id)) continue;
    const bottles = Math.round(restockedDemand(s, p, monthOfYear).demandBottles);
    if (bottles > 0) out.push({ productId: p.id, bottles });
  }
  return out;
}

function demandWithSplit(s: GameState, p: Product, split: number, monthOfYear: number, region: RegionDef): DemandBreakdown {
  const m = region.market[p.category];
  // 면세 전용 한정판은 국내 매대에 없다 (결정 #87). 입지 수요 배수(관광·인바운드, 결정 #86)
  if (p.dutyFreeOnly) return { marketL: 0, reach: 0, split, appeal: appeal(p, s), consumerPricePerL: 0, refPricePerL: refPricePerL(region, p.category, p.abv), priceFactor: 0, demandBottles: 0 };
  const marketL = (m.baseCases * 9 / 12) * region.seasonality[monthOfYear - 1]! * (s.world.trend[p.category] ?? 1) * mod(s, `demand:${p.category}`) * mod(s, 'demand:all') * (siteOf(s).demandFactor ?? 1) * (1 - rivalShare(s, p.category)); // 경쟁 AI 몫 (S-12 훅 — 경쟁사가 없으면 0)
  const reach = awarenessOf(s, p) * coverage(s) * m.shareCap * SKU.domesticShareCap; // 국내 점유 상한 × B1-6 배수
  const a = appeal(p, s);
  const bottleL = p.bottleMl / 1000;
  const consumerPricePerL = productConsumerPrice(s, p, region) / bottleL;
  const charm = Math.max(0, ...staffOf(s, 'sales').map((x) => x.stats.a));
  const elasticity = m.elasticity * (1 - 0.15 * (charm / 100)) * sourcedElasticityFactor(p);
  const ref = refPricePerL(region, p.category, p.abv);
  const priceFactor = m.baseCases > 0 ? priceResponse(consumerPricePerL, ref, expectedPricePerL(region, p), elasticity) : 0;
  // 재고 적체(할인 이미지)·첫 출시 오픈런·캐스크 오너십 과다 판매(매니아 신뢰↓)
  const launch = p.launchBoost && s.month < p.launchBoost.untilMonth ? p.launchBoost.factor : 1;
  const oversold = ownershipOversold(s) ? OWNERSHIP.oversellAppeal : 1;
  const demandBottles = (marketL * reach * split * a * priceFactor * overhangFactor(p, s.month) * launch * oversold) / bottleL;
  return { marketL, reach, split, appeal: a, consumerPricePerL, refPricePerL: ref, priceFactor, demandBottles };
}

/** [결정 #424] 「재고를 n개월에 다 팔 값」의 n — T9 문서 §6 `[튜닝]` */
export const SELL_THROUGH_MONTHS = 6;
/** 지금 값보다 이만큼 넘을 때만 보인다(작은 차이는 화면 잡음) `[튜닝]` */
export const SELL_THROUGH_MIN_GAP = 1.05;

/**
 * [결정 #424] 판매 화면 「재고를 6개월에 다 팔 값 ≈ X」 (T9의 10차 전 최소 몫 · `mkt-suggested-price.md` §6) — **화면만**(틱이 부르지 않는다 · 상태 · 난수 불변).
 * 앞으로 months달 국내 수요(같은 범주 나눔 · 잡음 없음)의 합이 지금 재고와 같아지는 출고가. 형제 제품 값 · 재고는 그대로 둔다고 본다(수출 · 면세 제외).
 * **`ks`는 아는 품질 상태(`knownState`)여야 한다** — 참 품질을 읽지 않는다(I2). 지금 값으로 months달 안에 재고가 남으면(다 못 팔면) null.
 * `supplyBottles`를 주면 지금 재고 대신 그 병 수를 공급으로 본다 — 자동 납품 제품은 「재고 + 채울 원액」(PM 2026-11-26 U7 · 화면만). 공급 셈은 병 수뿐이라 품질을 읽지 않는다
 * 계절은 모든 제품 수요에 같은 배수라 범주 나눔 비율이 그대로다 → 한 달 수요 × Σ계절 / 이달 계절로 센다(값마다 한 번만 센다)
 */
export function sellThroughPrice(ks: GameState, productId: string, monthOfYear: number, months: number = SELL_THROUGH_MONTHS, supplyBottles?: number): number | null {
  const p = ks.commerce.products.find((x) => x.id === productId);
  if (!p || p.dutyFreeOnly || p.stockBottles <= 0 || p.price <= 0) return null;
  const supply = supplyBottles ?? p.stockBottles;
  const seas = regionOf(ks).seasonality;
  const now = seas[monthOfYear - 1]!;
  if (!(now > 0)) return null;
  const span = Array.from({ length: months }, (_, i) => seas[(monthOfYear - 1 + i) % 12]!).reduce((t, x) => t + x, 0) / now;
  const demandAt = (price: number): number => {
    const q = { ...p, price };
    const t = { ...ks, commerce: { ...ks.commerce, products: ks.commerce.products.map((x) => (x.id === p.id ? q : x)) } };
    return (domesticDemands(t, monthOfYear, regionOf(ks)).get(p.id)?.demandBottles ?? 0) * span;
  };
  if (demandAt(p.price) <= supply) return null;
  let lo = p.price, hi = p.price * 2;
  for (let i = 0; i < 8 && demandAt(hi) > supply; i++) { lo = hi; hi *= 2; }
  if (demandAt(hi) > supply) return null; // 256배로도 다 팔리면 셈이 뜻이 없다
  for (let i = 0; i < 30 && hi - lo > 100; i++) { const m = (lo + hi) / 2; if (demandAt(m) > supply) lo = m; else hi = m; }
  return Math.round(hi / 100) * 100;
}

/**
 * [결정 #441] ① 정책 D 「원액 소화」 · 한 화면 가격표 — 공급(병)이 months달 국내 수요 합과 같아지는 출고가를 [lo, hi] 안에서 **양쪽으로** 찾는다.
 * `sellThroughPrice`와 같은 셈(아는 품질 `ks` · 계절 배수 · 같은 범주 나눔 · 잡음 없음 · 형제 값 그대로)인데, 지금 값보다 낮은 쪽도 찾는다(원액이 넉넉하면 내린다).
 * hi에서도 다 팔리면 `{ price: hi, at: 'cap' }`, lo에서도 남으면 `{ price: lo, at: 'floor' }`. 값은 100원 단위. 진열에 없거나(재고 0) 계절이 0이면 null.
 * 상태 · 난수 불변(읽기만)
 */
export function sellOutPrice(ks: GameState, productId: string, monthOfYear: number, months: number, supplyBottles: number, lo: number, hi: number): { price: number; at: 'cap' | 'floor' | null } | null {
  const p = ks.commerce.products.find((x) => x.id === productId);
  if (!p || p.dutyFreeOnly || p.stockBottles <= 0 || !(lo > 0) || !(hi >= lo)) return null;
  const seas = regionOf(ks).seasonality;
  const now = seas[monthOfYear - 1]!;
  if (!(now > 0)) return null;
  const span = Array.from({ length: months }, (_, i) => seas[(monthOfYear - 1 + i) % 12]!).reduce((t, x) => t + x, 0) / now;
  const demandAt = (price: number): number => {
    const t = { ...ks, commerce: { ...ks.commerce, products: ks.commerce.products.map((x) => (x.id === p.id ? { ...p, price } : x)) } };
    return (domesticDemands(t, monthOfYear, regionOf(ks)).get(p.id)?.demandBottles ?? 0) * span;
  };
  const r100 = (v: number) => Math.max(100, Math.round(v / 100) * 100);
  if (demandAt(hi) >= supplyBottles) return { price: r100(hi), at: 'cap' };
  if (demandAt(lo) <= supplyBottles) return { price: r100(lo), at: 'floor' };
  let a = lo, b = hi; // demandAt(a) > supply ≥ demandAt(b) — 수요는 값에 대해 줄어든다
  for (let i = 0; i < 40 && b - a > 100; i++) { const m = (a + b) / 2; if (demandAt(m) > supplyBottles) a = m; else b = m; }
  return { price: r100(b), at: null };
}

/** 가격을 바꾸면 — 판매 화면의 가격 비교. 판매 가능 = min(재고, 수요 기댓값). 소매 처리 역량·±10% 난수는 넣지 않는다 */
/** 가격 비교 한 줄. lineup*은 국내 진열 전체(이 제품 포함) — 같은 카테고리 나눔(#154) 때문에 이 제품 값을 내리면 형제 제품 판매를 뺏어 온다([결정 #212]) */
export interface PriceOption { price: number; consumer: number; demandBottles: number; sellBottles: number; revenue: number; contribution: number; lineupRevenue: number; lineupContribution: number }

/**
 * F5d(#338 ④ · ⑤) — **계획**(가격 비교 · 자동 가격 · 가격 정책)은 아는 품질로 본다: 진열 전체의 품질을 `knownProductQuality`의 추정으로 바꾼 사본.
 * 실제 판매(`runSales` 틱)는 참 품질 그대로 — 추정과 실적이 어긋나면 리뷰 갱신(reviews.ts)이 좁힌다. 옛 판 · 공개 제품은 그대로(같은 객체)
 */
export function knownView(s: GameState, p: Product): Product {
  if (!hidesProductQuality(s) || !p.qualityKnown) return p;
  return { ...p, quality: knownProductQuality(s, p).q };
}

/** F5d — 진열 전체를 아는 품질로 바꾼 상태 사본(계획 · 화면용). 옛 판은 같은 객체 */
/**
 * 소매 처리 역량 전망 (9차 판 64개월째 MKT 분석 §3 · PM 2026-11-24 — 화면만, 판매 셈 · 상태 불변) — 지금 진열 · 값 · 재고 그대로 두고 앞으로 months달 동안
 * 달(계절)만 바꿔 국내 수요를 9L 케이스로 센다. **플레이어가 아는 정보로만**(`knownState` — F5d 참 품질이 새지 않게, I2). 제품마다 지금 재고까지만 센다
 * (앞으로 병입 · 보충은 모른다). 잡음 없는 기댓값. 첫 칸 = 다음 결산 달
 */
export function retailCapacityOutlook(s: GameState, months = 12): { monthsAhead: number; monthOfYear: number; cases: number; capacity: number }[] {
  const ks = knownState(s);
  const capacity = retailCapacityCases(s);
  const moy0 = calendar(s).monthOfYear;
  const out: { monthsAhead: number; monthOfYear: number; cases: number; capacity: number }[] = [];
  for (let k = 0; k < months; k++) {
    const monthOfYear = ((moy0 - 1 + k) % 12) + 1;
    const d = domesticDemands(ks, monthOfYear);
    let cases = 0;
    for (const p of ks.commerce.products) {
      const x = d.get(p.id);
      if (x) cases += (Math.min(x.demandBottles, p.stockBottles) * p.bottleMl) / 9000;
    }
    out.push({ monthsAhead: k + 1, monthOfYear, cases: Math.round(cases), capacity });
  }
  return out;
}

export function knownState(s: GameState): GameState {
  return hidesProductQuality(s) ? { ...s, commerce: { ...s.commerce, products: s.commerce.products.map((x) => knownView(s, x)) } } : s;
}

export function priceOptions(s: GameState, p0: Product, monthOfYear: number, factors: readonly number[] = [0.8, 0.9, 1, 1.1, 1.25, 1.5]): PriceOption[] {
  const logistics = outboundLogistics(s);
  // F5d: 이 제품과 형제 모두 아는 품질로(형제의 참값이 진열 나눔으로 새지 않게). 옛 판은 같은 배열 — 바이트 동일
  const p = knownView(s, p0);
  s = knownState(s);
  return factors.map((f) => {
    const q: Product = { ...p, price: Math.max(100, Math.round((p.price * f) / 100) * 100) };
    // 값이 바뀌면 같은 카테고리 안의 몫도 바뀐다 — 이 제품만 바꾼 진열로 다시 나눈다 (재고가 없으면 혼자일 때)
    const lineup = s.commerce.products.some((x) => x.id === p.id) ? s.commerce.products.map((x) => (x.id === p.id ? q : x)) : [...s.commerce.products, q];
    const dm = domesticDemands({ ...s, commerce: { ...s.commerce, products: lineup } }, monthOfYear);
    const d = dm.get(q.id) ?? demandFor(s, q, 1, monthOfYear);
    const sell = Math.min(q.stockBottles, Math.round(d.demandBottles));
    const revenue = sell * q.price;
    const contribution = sell * bottleMargin(q, logistics).perBottle;
    // 진열 전체 = 이 제품 + 다른 국내 제품(각자 재고 한도). 면세·수출 몫은 넣지 않는다(근사)
    let lineupRevenue = revenue, lineupContribution = contribution;
    for (const x of lineup) {
      const dx = x.id === q.id ? undefined : dm.get(x.id);
      if (!dx) continue;
      const n = Math.min(x.stockBottles, Math.round(dx.demandBottles));
      lineupRevenue += n * x.price;
      lineupContribution += n * bottleMargin(x, logistics).perBottle;
    }
    return { price: q.price, consumer: productConsumerPrice(s, q), demandBottles: d.demandBottles, sellBottles: sell, revenue, contribution, lineupRevenue, lineupContribution };
  });
}

// ── 수출이 국내를 굶기는지 ([결정 #257], 오너 2026-11-10 — 후반 확인 판: 「더 퍼스트」 국내 품절을 몰랐다) ──

/** 지난달 수출된 제품 중 국내 수요를 다 못 채운 것 — 재고가 모자라면 병당 순수입이 높은 판로부터 채우므로(#109 margin) 수출이 먼저 가져간다. 화면 표시용 */
export interface ExportShortfall { productId: string; name: string; domesticSold: number; domesticDemand: number; unmet: number; exported: number }
export function exportShortfalls(r: Pick<MonthReport, 'sales' | 'exports'> | undefined): ExportShortfall[] {
  if (!r?.exports?.length) return [];
  const ex = new Map<string, number>();
  for (const x of r.exports) ex.set(x.productId, (ex.get(x.productId) ?? 0) + x.bottles);
  return r.sales
    .filter((x) => (ex.get(x.productId) ?? 0) > 0 && x.demandBottles - x.bottles >= 1)
    .map((x) => ({ productId: x.productId, name: x.name, domesticSold: x.bottles, domesticDemand: Math.round(x.demandBottles), unmet: Math.round(x.demandBottles - x.bottles), exported: ex.get(x.productId)! }))
    .sort((a, b) => b.unmet - a.unmet);
}

// ── 수출 (#95) ──

const AGED_CATEGORIES: ProductCategory[] = ['whisky', 'blended_whisky', 'grain_whisky'];

/** 수출 1병 운임 (700ml 기준 운임을 병 크기로 비례) */
export const exportFreightPerBottle = (s: Pick<GameState, 'regionId'>, p: Pick<Product, 'bottleMl'>, m: ExportMarketDef) => Math.round(m.freightPerBottle[s.regionId] * (p.bottleMl / 700));

/** 수출가(FOB, 병당 우리가 받는 값) = 출고가 × 수출가 배수 — 수입사 제안가로 시작해 플레이어가 조정 (#95·#101·#108). 계약 전 미리보기는 1 */
export const exportFob = (p: Pick<Product, 'price'>, priceFactor = 1) => Math.round(p.price * priceFactor);

/** 관세 이벤트(#103) 반영 실효 관세율 */
export function effectiveTariff(s: Pick<GameState, 'regionId'> & Partial<Pick<GameState, 'world' | 'month'>>, m: ExportMarketDef): number {
  const k = s.world?.modifiers && s.month != null ? mod(s as GameState, tariffKey(m.id)) : 1;
  return (1 + m.tariff[s.regionId]) * k - 1;
}

/** 수출 시장 소비자가 (병당): ((FOB + 운임) × (1 + 관세) × (1 + 현지 종가세) + 현지 주세) × 유통 배수 × (1 + 부가세). 국내 주세는 수출 면세 */
export function exportShelfPrice(s: Pick<GameState, 'regionId'> & Partial<Pick<GameState, 'world' | 'month'>>, p: Pick<Product, 'price' | 'bottleMl' | 'abv'>, m: ExportMarketDef, priceFactor = 1): number {
  const lpa = (p.bottleMl / 1000) * p.abv;
  return ((exportFob(p, priceFactor) + exportFreightPerBottle(s, p, m)) * (1 + effectiveTariff(s, m)) * (1 + (m.adValorem ?? 0)) + m.excisePerLPA * lpa) * m.channelMultiple * (1 + m.vat);
}

/** 수출 1병 순수입 = 수출가 − 운임 (#109 판로 배분 기준. 현지 마케팅 분담은 고정비라 뺀다) */
export const exportNetPerBottle = (s: Pick<GameState, 'regionId'>, p: Pick<Product, 'price' | 'bottleMl'>, m: ExportMarketDef, priceFactor = 1) => exportFob(p, priceFactor) - exportFreightPerBottle(s, p, m);
/** 국내 1병 순수입 = 출고가 − 유통비(채널 수수료 + 출고 물류). 주세는 소비자에게 넘어가므로 빼지 않는다 (#109) */
export const domesticNetPerBottle = (s: Pick<GameState, 'regionId' | 'siteId'>, p: Pick<Product, 'price' | 'bottleMl'>) => p.price - distributionCostPerBottle(p.price, p.bottleMl, outboundLogistics(s));

/** 이 시장에 팔 수 있는 제품인가 (주종·현지 위스키 숙성 규정) */
export function exportEligible(p: Pick<Product, 'category' | 'oakMonths' | 'ageYears'>, m: ExportMarketDef): boolean {
  if (!m.categories[p.category]) return false;
  if (AGED_CATEGORIES.includes(p.category) && (p.oakMonths ?? (p.ageYears ?? 0) * 12) < m.minWhiskyMonths) return false;
  return true;
}

/** 수출 수요 — sameCategoryCount는 같은 카테고리 제품 수(근사). 정확한 나눔은 exportDemands */
export function exportDemandFor(s: GameState, p: Product, entry: ExportEntry, sameCategoryCount: number): number {
  return exportDemandWithSplit(s, p, entry, skuSplitEqual(sameCategoryCount));
}

/** 이 수출 시장의 이번 달 수요(병) — 재고 있는 제품끼리 카테고리별로 나눈다 */
export function exportDemands(s: GameState, entry: ExportEntry): Map<string, number> {
  // 「수출 안 함」(#266) 제품은 수출 진열에서 빠진다 — 같은 주종 다른 제품의 수출 몫(SKU 나눔)에도 끼지 않는다
  const alone = s.commerce.products.filter((p) => p.stockBottles > 0 && !p.noExport).map((p) => ({ p, standaloneBottles: exportDemandWithSplit(s, p, entry, 1) }));
  const f = splitByCategory(alone);
  return new Map(alone.map((x) => [x.p.id, x.standaloneBottles * (f.get(x.p.id) ?? 1)]));
}

function exportDemandWithSplit(s: GameState, p: Product, entry: ExportEntry, split: number): number {
  const m = EXPORT_MARKETS[entry.marketId];
  const c = m.categories[p.category];
  if (!c || !exportEligible(p, m) || p.noExport) return 0;
  const marketL = (c.baseCases * 9 / 12) * (m.regionScale?.[s.regionId] ?? 1) * (s.world.trend[p.category] ?? 1) * mod(s, 'demand:all') * mod(s, `export:${m.id}`) * mod(s, 'export:all');
  const reach = entry.awareness * c.shareCap * split;
  const bottleL = p.bottleMl / 1000;
  const ref = c.refConsumerPricePerL * Math.pow(p.abv / c.refAbv, 0.7);
  const priceFactor = Math.pow(exportShelfPrice(s, p, m, entry.priceFactor ?? 1) / bottleL / ref, -c.elasticity * sourcedElasticityFactor(p));
  return (marketL * reach * appeal(p, s, m.id) * priceFactor * overhangFactor(p, s.month)) / bottleL; // 향미 방향 항은 그 시장 취향(f2)
}

/** 해외 명성 (#96): 진출 시장의 현지 인지도 상한을 높이고, 바닥(명성 × 0.5)을 깐다. 매달 1.5%씩 식는다 */
export const ACCLAIM = { maxBonus: 0.4, floor: 0.5, decay: 0.015 };
export const exportAwarenessMax = (s: { commerce: Pick<GameState['commerce'], 'acclaim'> }, id: keyof typeof EXPORT_MARKETS) => Math.min(0.95, EXPORT_MARKETS[id].awareness.max + ACCLAIM.maxBonus * (s.commerce.acclaim ?? 0));

/** 수출 인지도: 매달 상승(계약 마케팅 분담이 클수록 빠르게, #101) + 국내 인지도 후광(면세점만, #102) + 해외 명성 상한·바닥(#96) */
export function updateExportAwareness(s: GameState): void {
  for (const e of s.commerce.exports ?? []) {
    if (e.readyMonth > s.month) continue;
    const m = EXPORT_MARKETS[e.marketId];
    const a = m.awareness;
    const max = exportAwarenessMax(s, e.marketId);
    // 마케팅 분담 = 시장 기준 월 비용이면 ×1, 0이면 ×0.3, 2배면 ×1.5 (체감)
    const push = e.marketingPerMonth == null ? 1 : 0.3 + 0.7 * Math.sqrt(e.marketingPerMonth / m.monthlyCost) * (e.marketingPerMonth > m.monthlyCost ? 0.85 : 1);
    const target = Math.min(max, e.awareness + a.perMonth * push * (1 - e.awareness) * mod(s, 'awareness_gain'));
    e.awareness = clamp(Math.max(target, awarenessOf(s) * a.domesticSpill, (s.commerce.acclaim ?? 0) * ACCLAIM.floor), 0, max);
  }
  if (s.commerce.acclaim) s.commerce.acclaim = Math.max(0, s.commerce.acclaim * (1 - ACCLAIM.decay));
}

export interface SalesResult { productId: string; name: string; bottles: number; revenue: number; demandBottles: number; distribution: number; overflowBottles?: number; /** 면세 채널 판매 병수 (bottles에 포함, 주세 없음) — 결정 #87 */ dutyFree?: number }

/** 소매 처리 역량 집계 (runSales가 채운다) */
export interface RetailSummary { capacityCases: number; soldCases: number; overflowCases: number; lostBottles: number }

/** 병당 유통비 = 채널 수수료(출고가 비례) + 물류비 × 입지 출고 물류 배수 (결정 #86) */
export function distributionCostPerBottle(price: number, bottleMl: number, outbound = 1): number {
  return price * DISTRIBUTION.channelFeeRate + logisticsCost(bottleMl) * outbound;
}

/** 이 제품의 면세 채널 수요 (제주) — sameCategoryCount는 같은 카테고리 제품 수(근사). 정확한 나눔은 dutyFreeDemands */
export function productDutyFreeDemand(s: GameState, p: Product, sameCategoryCount: number, monthOfYear: number): number {
  return dutyFreeDemand(s, p, skuSplitEqual(sameCategoryCount), monthOfYear, (x) => appeal(x, s), coverage(s));
}

/** 이번 달 면세 채널 수요(병) — 재고 있는 제품(국내·면세 전용 모두)끼리 카테고리별로 나눈다. 면세점이 없으면 빈 맵 */
export function dutyFreeDemands(s: GameState, monthOfYear: number): Map<string, number> {
  if (!siteOf(s).dutyFree) return new Map();
  const cov = coverage(s);
  const alone = s.commerce.products.filter((p) => p.stockBottles > 0).map((p) => ({ p, standaloneBottles: dutyFreeDemand(s, p, 1, monthOfYear, (x) => appeal(x, s), cov) }));
  const f = splitByCategory(alone);
  return new Map(alone.map((x) => [x.p.id, x.standaloneBottles * (f.get(x.p.id) ?? 1)]));
}

/** 병당 공헌이익과 공헌이익률 (출고가 − 생산 원가 − 유통비) */
export function bottleMargin(p: Pick<Product, 'price' | 'unitCost' | 'bottleMl'>, outbound = 1): { perBottle: number; rate: number } {
  const perBottle = p.price - p.unitCost - distributionCostPerBottle(p.price, p.bottleMl, outbound);
  return { perBottle, rate: p.price > 0 ? perBottle / p.price : 0 };
}

/**
 * 판매 수요 잡음(±10%)은 제품 단위 스트림에서 뽑는다 — S5(결정 #290 ⑤, architecture §10.8 ②): 국내 `sales:<제품>`, 수출 `sales:<제품>:<시장>`,
 * 면세 `sales:<제품>:df`. 공유 스트림이던 때는 제품 하나를 더하거나 배열 순서가 바뀌면 다른 제품의 잡음까지 바뀌었다. <제품> = `noiseKeyOf`(생성 순번).
 * `_rng`는 옛 호출 모양을 지키려 남긴 자리다(판매는 더 쓰지 않는다)
 */
const salesNoise = (s: GameState, stream: string) => rngFor(s.seed, s.month, `sales:${stream}`).range(0.9, 1.1);
/**
 * 잡음 스트림의 제품 키 — 생성 순번 `#<seq>`(난수 빈틈 메움: 전역 `nid`는 받지 않은 제안·통·로트 id에도 밀려, 같은 판에서 제안 하나를 거절만 해도
 * 다음 제품의 id가 달라지고 그 제품의 잡음이 바뀌었다). 옛 세이브의 제품(seq 없음)은 옛 키(id) 그대로 — 옛 판 바이트 동일
 */
export const noiseKeyOf = (p: Pick<Product, 'id' | 'seq'>): string => (p.seq != null ? `#${p.seq}` : p.id);

export function runSales(s: GameState, _rng: Rng, monthOfYear: number, report?: MonthReport): { results: SalesResult[]; retail: RetailSummary; exports: ExportSale[] } {
  // 1) 제품별 수요 — 같은 카테고리 제품끼리 채널별로 나눈다 (#154). 판매 전 재고 기준으로 한 번에 계산
  const domestic = domesticDemands(s, monthOfYear);
  const dutyFree = dutyFreeDemands(s, monthOfYear);
  const active = (s.commerce.exports ?? []).filter((e) => e.readyMonth <= s.month);
  const exportD = new Map(active.map((e) => [e, exportDemands(s, e)]));
  const wants: { p: Product; demand: number; want: number }[] = [];
  for (const p of s.commerce.products) {
    if (p.stockBottles <= 0) { p.lastMonthSold = 0; p.salesEma = (p.salesEma ?? 0) * 0.7; continue; }
    const demand = Math.round(domestic.get(p.id)!.demandBottles * salesNoise(s, noiseKeyOf(p)));
    wants.push({ p, demand, want: Math.min(p.stockBottles, demand) });
  }
  // 1-b) 수출 수요 (#95·#109): 재고가 모자라면 병당 순수입이 높은 판로부터 채운다(EXPORT_SALES.allocation, 같으면 국내 먼저).
  //      숙성 원액은 정해진 양뿐이라, 수요 비율로 나누면 싸게 파는 판로가 비싸게 파는 판로의 몫을 빼앗는다.
  //      수출가를 올리면(#108) 수출이 먼저 채워진다. 수출은 수입상이 받아 가므로 소매 처리 역량을 쓰지 않는다
  const exportWants = new Map<string, { entry: ExportEntry; demand: number; want: number }[]>();
  for (const w of wants) {
    const list = active.map((entry) => ({ entry, demand: Math.round((exportD.get(entry)!.get(w.p.id) ?? 0) * salesNoise(s, `${noiseKeyOf(w.p)}:${entry.marketId}`)), want: 0 })).filter((x) => x.demand > 0);
    if (!list.length) continue;
    exportWants.set(w.p.id, list);
    if (EXPORT_SALES.allocation === 'margin') {
      const chans = [
        { net: domesticNetPerBottle(s, w.p), demand: w.demand, set: (n: number) => { w.want = n; } },
        ...list.map((x) => ({ net: exportNetPerBottle(s, w.p, EXPORT_MARKETS[x.entry.marketId], x.entry.priceFactor ?? 1), demand: x.demand, set: (n: number) => { x.want = n; } })),
      ].sort((a, b) => b.net - a.net); // 안정 정렬 — 같으면 국내 먼저
      let left = w.p.stockBottles;
      for (const c of chans) { const n = Math.min(left, c.demand); c.set(n); left -= n; }
      continue;
    }
    if (EXPORT_SALES.allocation === 'domestic') continue; // 수출 몫은 국내 판매 뒤 남은 재고로 (아래)
    const total = w.demand + list.reduce((t, x) => t + x.demand, 0);
    const f = Math.min(1, w.p.stockBottles / Math.max(1, total));
    w.want = Math.floor(w.demand * f);
    for (const x of list) x.want = Math.floor(x.demand * f);
  }
  // 2) 소매 처리 역량 (결정 #65): 역량까지는 정상 채널, 역량의 2배까지는 고비용 채널(할인·추가 수수료), 그 너머는 못 판다
  //    영업은 케이스당 공헌이익이 큰 제품부터 민다 → 역량이 모자라면 저마진 제품부터 밀려난다
  const cap = retailCapacityCases(s);
  const cases = (bottles: number, ml: number) => (bottles * ml) / 9000;
  const marginPerCase = (p: Product) => (bottleMargin(p).perBottle * 9000) / p.bottleMl;
  // 케이스당 공헌이 같으면 제품 id 순 — 배열 순서가 역량 배분을 바꾸지 않게(S5와 같은 취지)
  const order = [...wants].sort((a, b) => marginPerCase(b.p) - marginPerCase(a.p) || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0));
  let normalLeft = cap;
  let overflowLeft = cap * RETAIL.overflowShare;
  const alloc = new Map<string, { sold: number; over: number }>();
  for (const w of order) {
    const perBottle = w.p.bottleMl / 9000;
    const normal = Math.min(w.want, Math.floor(normalLeft / perBottle));
    normalLeft -= normal * perBottle;
    const over = Math.min(w.want - normal, Math.floor(overflowLeft / perBottle));
    overflowLeft -= over * perBottle;
    alloc.set(w.p.id, { sold: normal + over, over });
  }
  const soldCases = wants.reduce((t, w) => t + cases(alloc.get(w.p.id)!.sold, w.p.bottleMl), 0);
  const overflowCases = wants.reduce((t, w) => t + cases(alloc.get(w.p.id)!.over, w.p.bottleMl), 0);
  const out: SalesResult[] = [];
  let lost = 0;
  for (const { p, demand, want } of wants) {
    const { sold, over } = alloc.get(p.id)!;
    lost += want - sold;
    p.stockBottles -= sold;
    p.lastMonthSold = sold;
    p.totalSold += sold;
    // F3 판매 사건 1(MKT): 국내 소매 — 정상 채널과 초과(고비용) 채널을 따로(둘 다 domestic·cash·출고가). 로트가 없는 제품은 무동작
    if (report) { sellFromLots(s, report, p.id, sold - over, { kind: 'domestic', settlement: 'cash', unitPrice: p.price, channel: 'retail' }); if (over > 0) sellFromLots(s, report, p.id, over, { kind: 'domestic', settlement: 'cash', unitPrice: p.price, channel: 'overflow' }); }
    p.salesEma = p.salesEma == null ? sold : 0.7 * p.salesEma + 0.3 * sold;
    const extraFee = over * p.price * (RETAIL.overflowFeeRate - DISTRIBUTION.channelFeeRate);
    out.push({ productId: p.id, name: p.name, bottles: sold, revenue: sold * p.price, demandBottles: demand, distribution: Math.round(sold * distributionCostPerBottle(p.price, p.bottleMl, outboundLogistics(s)) + extraFee), overflowBottles: over });
  }
  // 3) 지정면세점 채널 (제주, 결정 #87) — 면세점이 진열·판매하므로 소매 처리 역량을 쓰지 않고, 섬 안에서 팔려 육지 출고 물류 할증도 없다
  if (siteOf(s).dutyFree) {
    for (const p of s.commerce.products) {
      if (p.stockBottles <= 0) { p.lastMonthDutyFree = 0; continue; }
      const df = Math.min(p.stockBottles, Math.round((dutyFree.get(p.id) ?? 0) * salesNoise(s, `${noiseKeyOf(p)}:df`)));
      p.lastMonthDutyFree = df;
      if (df <= 0) continue;
      p.stockBottles -= df;
      p.lastMonthSold += df;
      p.totalSold += df;
      if (report) sellFromLots(s, report, p.id, df, { kind: 'dutyfree', settlement: 'cash', unitPrice: p.price }); // F3 판매 사건 2(MKT): 지정면세점
      const r = out.find((x) => x.productId === p.id);
      const dist = Math.round(df * distributionCostPerBottle(p.price, p.bottleMl));
      if (r) { r.bottles += df; r.revenue += df * p.price; r.demandBottles += df; r.distribution += dist; r.dutyFree = df; }
      else out.push({ productId: p.id, name: p.name, bottles: df, revenue: df * p.price, demandBottles: df, distribution: dist, dutyFree: df });
    }
  }
  const exports: ExportSale[] = [];
  for (const { p } of wants) {
    const list = exportWants.get(p.id) ?? [];
    if (EXPORT_SALES.allocation === 'domestic' && list.length) {
      const f = Math.min(1, p.stockBottles / Math.max(1, list.reduce((t, x) => t + x.demand, 0)));
      for (const x of list) x.want = Math.floor(x.demand * f);
    }
    for (const x of list) {
      const bottles = Math.min(x.want, p.stockBottles);
      if (bottles <= 0 && x.demand <= 0) continue;
      p.stockBottles -= bottles;
      p.lastMonthSold += bottles;
      p.totalSold += bottles;
      // F3 판매 사건 3(MKT): 수출 — 대금 지급 기한이 있으면 매출채권(sales.ts가 receivables에 넣는다), 없으면 현금. 단가는 FOB
      if (report && bottles > 0) sellFromLots(s, report, p.id, bottles, { kind: 'export', settlement: x.entry.paymentDelay ? 'receivable' : 'cash', unitPrice: exportFob(p, x.entry.priceFactor ?? 1) });
      x.entry.totalBottles += bottles;
      const m = EXPORT_MARKETS[x.entry.marketId];
      x.entry.bottlesThisYear = (x.entry.bottlesThisYear ?? 0) + bottles;
      exports.push({ marketId: x.entry.marketId, productId: p.id, name: p.name, bottles, revenue: bottles * exportFob(p, x.entry.priceFactor ?? 1), demandBottles: x.demand, freight: bottles * exportFreightPerBottle(s, p, m) });
    }
  }
  return { results: out, retail: { capacityCases: cap, soldCases: Math.round(soldCases), overflowCases: Math.round(overflowCases), lostBottles: lost }, exports };
}

/** 인지도 계수 [튜닝] — 월 500만 원 마케팅 단독이면 평형 인지도 ≈ 0.4 */
export const AWARENESS = { marketing: 0.012, wordOfMouth: 0.000003, decay: 0.012 };
/** 판매 기록에 제품이 없을 때(이론상 없음) 입소문에 쓰는 품질 */
const WOM_DEFAULT_QUALITY = 50;

/**
 * 인지도 갱신 — 브랜드 라인별 (PRD §11.2 ④, 결정 #155). 브랜드 b의 자체 성장
 *   G_b = 마케팅(브랜드 b의 마케팅비) + 입소문(브랜드 b 제품의 이번 달 판매 병수 × 그 제품의 품질/60)
 *   하우스  A_h ← A_h + (G_h + s × Σ G_세컨드) × (1 − A_h) − 망각 × A_h
 *   세컨드  A_b ← A_b + (G_b + s × G_h) × (1 − A_b) − 망각 × A_b          s = BRANDS.spillover (#52·#53)
 * 세컨드 브랜드가 없으면 옛 회사 인지도 성장식과 같다. 판매는 판매 시점의 브랜드로 센다.
 * 면세 판매 1병은 입소문에서 DUTY_FREE.wordOfMouthWeight병으로 친다 — 출도 관광객이 육지로 가져간다 (결정 #87).
 * 반환: 그중 면세 판매 입소문 몫(브랜드별 자체 증가분의 합)
 */
export function updateAwareness(s: GameState, sales: SalesResult[]): number {
  // 입소문 = 이번 달 판 병 × 그 병의 품질 (결정 #163 — 옛 '역대 전 제품 평균 품질'을 대체, §15.3 #18).
  // 기억은 인지도 자체가 맡는다(월 망각 AWARENESS.decay) — 품질 평균에 따로 기간을 두지 않는다
  const qBottles = new Map<string, { all: number; dutyFree: number }>(); // 브랜드별 Σ 병 × 품질/60
  for (const x of sales) {
    const p = s.commerce.products.find((q) => q.id === x.productId);
    const id = p ? brandOf(s, p).id : houseBrand(s).id;
    const q = (p?.quality ?? WOM_DEFAULT_QUALITY) / 60;
    const b = qBottles.get(id) ?? { all: 0, dutyFree: 0 };
    b.all += (x.bottles + (DUTY_FREE.wordOfMouthWeight - 1) * (x.dutyFree ?? 0)) * q;
    b.dutyFree += DUTY_FREE.wordOfMouthWeight * (x.dutyFree ?? 0) * q;
    qBottles.set(id, b);
  }
  const own = new Map(s.commerce.brands.map((b) => {
    const n = qBottles.get(b.id) ?? { all: 0, dutyFree: 0 };
    const g = AWARENESS.marketing * Math.log10(1 + brandMarketing(s, b) / 1_000_000) * mod(s, 'awareness_gain') + AWARENESS.wordOfMouth * n.all;
    return [b.id, { g, df: AWARENESS.wordOfMouth * n.dutyFree }];
  }));
  const house = houseBrand(s);
  const gHouse = own.get(house.id)!.g;
  const gSeconds = secondBrands(s).reduce((t, b) => t + own.get(b.id)!.g, 0);
  let dutyFreeGain = 0;
  for (const b of s.commerce.brands) {
    const a = b.awareness;
    const o = own.get(b.id)!;
    const g = b.isHouse ? gHouse + BRANDS.spillover * gSeconds : o.g + BRANDS.spillover * gHouse;
    b.awareness = clamp(a + g * (1 - a) - AWARENESS.decay * a, 0.001, 0.95);
    dutyFreeGain += o.df * (1 - a);
  }
  return dutyFreeGain;
}

/** 카테고리 트렌드 — 평균 회귀 랜덤 워크. 워크 값(σ·회귀·범위)은 `mktKnobs.ts trendWalkOf`(기준값 `content/market.ts TREND_WALK` × 난이도 [결정 #313]) */
export function updateTrends(s: GameState, rng: Rng): void {
  const w = trendWalkOf(s);
  for (const k of Object.keys(s.world.trend) as ProductCategory[]) {
    const t = s.world.trend[k];
    s.world.trend[k] = clamp(t * Math.exp(rng.normal(0, w.sigma)) + w.reversion * (1 - t), w.lo, w.hi);
  }
}
