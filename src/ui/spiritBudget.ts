// [결정 #537] 「원액 수지」 화면 수리 (MKT · PROD 합의 — docs/playtest/final/owner-1/mkt.md §3 A1 · A2).
// 오너 최종 시험 1판: 자동 납품 13개 제품이 5년 차부터 통 유입(생산)보다 원액을 많이 가져가 2 ~ 4년 통이 0이 됐는데,
// 그것을 말하는 줄이 없었다(첫 경고는 59 · 68개월). 셈은 화면 전용 — 상태를 바꾸지 않는다(sim 출력 · 세이브 그대로).
// - 사용 쪽(MKT): 자동 납품을 켠 제품의 판매 평균(`salesEma` — 결산에서 보이는 값) × 병 LPA. `productMonthlyPace`는 쓰지 않는다 —
//   품절 제품은 「혼자 팔 때 수요」라 과대하다(오너 판 「3년」 목표 938병 · 판매 평균 월 7병). 품절 제품은 「다시 채우면」(자동 납품 목표 재고)으로 따로 보인다.
//   방문객 뉴메이크 소포장(tourism.ts)도 탱크 몰트 · 그레인을 쓴다(오너 판 85개월 상한 약 2,590 LPA — 자동 납품 뉴본 2,066 LPA보다 컸다).
// - 통 쪽: 할 일은 `maltCaskFlow`(이 파일 — 12개월 넘은 통 · 지난 6달 실제 통입 `filledMonth`)로 센다. 지시 생산(PROD `maltCaskOutlook`)은 통입이 멈춰도
//   같은 값이라 「바닥」이 실제보다 수 배 ~ 수백 배 늦게 나왔다(PROD 85 ~ 112개월 헤드리스 측정 · P-PROD-103 (B)). 지시 몫은 판매 탭 참고 문구에만 쓴다
// - 뉴메이크(탱크) · 방문객 뉴메이크는 통을 거치지 않으므로 사용에서 빼고, 통입이 적은 까닭으로 문구에 붙인다
import { autoRestockTarget, blendedRestock, lpaToCasks, maltCaskOutlook, newmakeRestock } from '../sim/economics';
import { autoFillOn } from '../sim/autoFill';
import { whiskyMinMonths } from '../sim/blending';
import { regionOf } from '../sim/content/regions';
import { vesselMaterial } from '../sim/maturation';
import { reserveCaskIds } from '../sim/tags';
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

/** 「들어옴」을 셀 지난 개월 수 — 실제 통입(`filledMonth`) 창. 3달이면 봇 판에서도 거짓 경보(PROD 85 ~ 112개월 측정) */
export const FILL_WINDOW_MONTHS = 6;
/** 「바닥까지」가 이 개월 이하일 때만 할 일을 띄운다 — 문턱 없이는 봇처럼 통입하는 판에서도 뜬다(PROD 측정) */
export const BUDGET_SHOW_MONTHS = 24;
/** 「바닥까지」가 이 개월 이하이거나 12개월 넘은 통이 사용 3개월치 미만 · 예비 수 이하면 warn */
export const BUDGET_WARN_MONTHS = 12;
/** 12개월 넘은 통이 매달 사용의 이 개월치보다 적으면 「바로 가져간다」로 쓴다 */
export const LOW_STOCK_MONTHS = 3;
/**
 * [결정 #543 · #544 ⑤] 이 개월 넘게 한 병도 못 판 품절 제품은 「몰트 통」 사용에서 뺀다 — 품절 달에 판매 평균이 줄지 않으므로(p74)
 * 손으로 버려 둔 제품의 옛 판매 평균이 사용에 남아 할 일이 거짓으로 뜬다
 */
export const LONG_OUT_MONTHS = 12;
// 위 다섯은 화면 문구 · 표시 문턱이다(`[튜닝]` 아님 — sim 출력에 닿지 않는다)

const ownMaltWood = (c: GameState['inventory']['casks'][number]) => {
  const l = c.contents;
  return !!l && !c.owner && !c.contaminationKnown && !c.handfill && !l.sourced && l.kind === 'malt' && vesselMaterial(c) === 'wood';
};

/**
 * 자가 몰트 통 수지 — 통을 거치는 쪽만 센다(PROD 권고 (B)).
 * - `freeLpa` · `free`: 위스키 기준 개월(한국 12)을 넘은 자가 몰트 나무 통 가운데 예비가 아닌 것(자동 납품이 가져갈 수 있는 쪽 — 손 담기 · 아는 오염 빼고)
 * - `fillLpa`: 지난 `FILL_WINDOW_MONTHS`달 실제로 통입한 몰트(`filledMonth` — 손 · 자동 모두) ÷ 개월. 옮겨 담은 통(오크 개월이 통입 뒤 개월보다 긴 통)은 뺀다
 */
export function maltCaskFlow(s: GameState): { free: number; freeLpa: number; reserved: number; fillLpa: number } {
  const min = whiskyMinMonths(regionOf(s).whisky);
  const reserve = reserveCaskIds(s);
  let free = 0, freeLpa = 0, reserved = 0, filled = 0;
  for (const c of s.inventory.casks) {
    if (!ownMaltWood(c)) continue;
    const l = c.contents!;
    if (c.filledMonth != null) {
      const ago = s.month - c.filledMonth;
      if (ago >= 0 && ago <= FILL_WINDOW_MONTHS && l.oakMonths <= ago + 1) filled += l.volumeL * l.abv;
    }
    if (l.oakMonths < min) continue;
    if (reserve.has(c.id)) { reserved++; continue; }
    free++;
    freeLpa += l.volumeL * l.abv;
  }
  return { free, freeLpa, reserved, fillLpa: filled / FILL_WINDOW_MONTHS };
}

/** 지난 `LONG_OUT_MONTHS`달 결산에 한 병도 판 기록이 없는 품절 제품인가(결산이 그만큼 쌓이지 않았으면 아니다) */
export function longOut(s: GameState, p: Product): boolean {
  if (p.stockBottles > 0) return false;
  const rs = s.history.reports.slice(-LONG_OUT_MONTHS);
  return rs.length >= LONG_OUT_MONTHS && !rs.some((r) => r.sales.some((x) => x.productId === p.id && x.bottles > 0));
}

/** 할 일 「몰트 통」 한 줄의 재료 */
export interface MaltBudget {
  /** 12개월 넘은 자가 몰트 통(예비 빼고) · 예비 통 수 */
  over12: number;
  reserved: number;
  /** 자동 납품이 매달 통에서 가져가는 몰트 · 지난 6달 실제 통입(통 몫) */
  useCasks: number;
  fillCasks: number;
  /** 뉴메이크 자동 납품 · 방문객 뉴메이크가 통입 전에 탱크에서 가져가는 몰트(통 몫) — 들어옴이 적은 까닭 */
  tankCasks: number;
  /** 12개월 넘은 통(예비 빼고)이 바닥나는 어림 개월 — LPA ÷ (사용 − 들어옴). 들어옴 ≥ 사용이면 Infinity */
  monthsLeft: number;
  /** 자동 통입이 꺼져 있는가 */
  autoFillOff: boolean;
  /** 품절이라 「다시 채우면」을 기다리는 몰트 자동 납품 제품이 있는가 */
  starved: boolean;
  level: 'warn' | 'info';
}

/**
 * 띄우는 조건(둘 중 하나):
 * - 사용 > 들어옴이고 바닥까지 `BUDGET_SHOW_MONTHS`개월 이하
 * - 품절 몰트 자동 납품 제품이 있고 12개월 넘은 통(예비 빼고)이 예비 수 이하 — 이미 마른 판(PROD 검토 (나) · 오너 1판 85개월)
 * 사용 = 자동 납품 몰트(통 · `tank=false`)의 판매 평균 — 품절 제품도 판매 평균을 넣는다(PROD 검토 (가): 마를수록 품절이 늘어 줄이 사라지던 역방향을 막는다).
 * 다만 `LONG_OUT_MONTHS`달 넘게 못 판 품절 제품은 뺀다([결정 #543] — 판매 평균이 품절 달에 줄지 않는다)
 */
export function maltBudget(s: GameState, ks: GameState): MaltBudget | null {
  if (!s.scenario || rulesVersionOf(s) === 'legacy-v15') return null;
  let use = 0, tank = 0;
  let any = false, starved = false;
  for (const p of s.commerce.products) {
    const u = productSpiritUse(s, ks, p);
    if (!u || u.malt <= 0) continue;
    if (u.refill && longOut(s, p)) continue;
    const monthly = u.refill ? (p.salesEma ?? 0) * bottleLpa(p) * (u.malt / (u.malt + u.grain)) : u.malt;
    if (u.tank) { tank += monthly; continue; }
    any = true;
    if (u.refill) starved = true;
    use += monthly;
  }
  if (!any) return null; // 통을 쓰는 몰트 자동 납품이 없으면 이 줄의 일이 아니다
  tank += visitorNewmakeUse(s).malt;
  const f = maltCaskFlow(s);
  const monthsLeft = use > f.fillLpa ? f.freeLpa / (use - f.fillLpa) : Infinity;
  const dry = starved && f.free <= f.reserved;
  if (!(monthsLeft <= BUDGET_SHOW_MONTHS) && !dry) return null;
  const useCasks = lpaToCasks(use);
  const thin = f.free < useCasks * LOW_STOCK_MONTHS;
  const level = monthsLeft <= BUDGET_WARN_MONTHS || thin || f.free <= f.reserved ? 'warn' : 'info';
  return {
    over12: f.free, reserved: f.reserved, useCasks, fillCasks: lpaToCasks(f.fillLpa), tankCasks: lpaToCasks(tank),
    monthsLeft, autoFillOff: !autoFillOn(s), starved, level,
  };
}

/** 통 몫 표기(단위 「통」 포함) — 0.1 미만은 「0.1통 미만」, 10 미만은 소수 한 자리, 그 위는 정수 */
export const casksText = (n: number): string => (n < 0.1 ? '0.1통 미만' : n < 10 ? `${(Math.round(n * 10) / 10).toFixed(1)}통` : `${Math.round(n)}통`);

/**
 * 할 일 한 줄 문구 — 숫자만([결정 #544] ⑤ · 오너 1판 216자가 목록에서 두세 줄로 접혔다). 까닭 · 셈은 판매 탭 제품 줄,
 * 할 일 버튼(「판매 · 자동 납품」)이 맡는다
 */
export function maltBudgetText(b: MaltBudget): string {
  const head = `몰트 통: 12개월↑ ${b.over12}개${b.reserved > 0 ? `(예비 ${b.reserved})` : ''}`;
  const fill = `통입 월 ${b.fillCasks > 0 ? casksText(b.fillCasks) : '0통'}${b.fillCasks > 0 || !b.autoFillOff ? '' : '(자동 통입 꺼짐)'}`;
  const tank = b.tankCasks >= 0.1 ? ` · 뉴메이크 탱크 ${casksText(b.tankCasks)}` : '';
  const thin = b.over12 <= 0 || b.over12 < b.useCasks * LOW_STOCK_MONTHS;
  const end = thin ? '2 ~ 4년 통이 안 쌓인다' : `약 ${Math.max(1, Math.round(b.monthsLeft))}개월 뒤 바닥`;
  return `${head} · 자동 납품 월 ${casksText(b.useCasks)} ↔ ${fill}${tank} → ${end}`;
}

/** 판매 탭 자동 납품 줄 — 이 제품이 가져가는 몰트 · 그레인(통 몫). 몰트를 쓰면 몰트 생산 몫을 함께 */
export function productUseText(s: GameState, ks: GameState, p: Product): string | null {
  const u = productSpiritUse(s, ks, p);
  if (!u || u.malt + u.grain <= 0) return null;
  const parts = [u.malt > 0 ? `${u.tank ? '탱크 ' : ''}몰트 약 ${casksText(lpaToCasks(u.malt))}` : '', u.grain > 0 ? `${u.tank ? '탱크 ' : ''}그레인 약 ${casksText(lpaToCasks(u.grain))}` : ''].filter(Boolean).join(' · ');
  const prod = u.malt > 0 ? ` (몰트 지시 월 ${casksText(maltCaskOutlook(s).prodCasksPerMonth)})` : '';
  return u.refill ? `품절 — 다시 채우면 ${parts} 몫을 한 번에${prod}` : `한 달에 ${parts} 몫을 가져간다${prod}`;
}
