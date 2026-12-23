// 위기 경고·이번 달 할 일·지난달 현금 흐름·대출 상환 예정 — 화면용 계산 (코어 UI, 1차 MVP 플레이테스트 2026-11-08 대응 ①~④)
// 게임 규칙·상태를 바꾸지 않는다. 시뮬레이션과 같은 식(step.ts 파산 판정, loans.ts runFinance 대출 납부)을 읽기만 한다.
// 1차 MVP 판: 117개월째 파산, 대출 누적 20억 실행(파산 때 잔액 약 7.2억) — 현금 부족을 몰랐고, 돈이 어디로 나가는지, 언제 상환이 몰리는지 보이지 않았다 (mvp.md §7.4)

import { isFlagshipCandidate } from '../sim/delegateCheck';
import { caskOutlookQuality, refillOutlookQuality } from '../sim/agedOutlook'; // [H1] 12년 품질 어림(PROD)
import { regionOf } from '../sim/content/regions';
import { midGoalsOf, GRADE, sDelayMonths, sNetWorthTarget, calendar, campaignMinOakMonths, campaignWon, rulesVersionOf, domesticDemands, knownState, BANKRUPT_AFTER_MONTHS, CASH_FLOW_LINES, isBulkKind, selfFundedCash, slotsDifferFromCasks, pendingOrderSlots, slotsUsed, spotQuote, warehouseCapacity, whiskyMinMonths, type Action, type Cask, type CashFlowKey, type GameState, type MonthReport, type Product, stagesOf } from '../sim';
import { AUTO_SAMPLE_EXPENSE, AUTO_SAMPLE_MIN_AGE } from '../sim/blendTable';
import { siblingCrowding, UNSOLD_CAUSE, unsoldCauses } from './unsoldCause'; // [결정 #455] 까닭 ① ~ ③ — 판정 · 문구는 MKT 한 곳(#1449)
import { CATEGORY } from '../sim/content/categories';
import { EQUIPMENT } from '../sim/content/catalog';
import { isLocked } from '../sim/scenario';
import { FINISH_LABEL } from '../sim/content/market'; // [결정 #448] 피니시 표기 효과 문턱 · 배수(MKT 규칙 값 — 화면은 읽기만)
import { undefendedDisasters } from '../sim/events';
import { autoPickHandfill, handfillCask, hasHandfillZone } from '../sim/handfill';
import { exportShortfalls } from '../sim/market';
import { retailBreakRemaining, retailCancellationCost } from '../sim/deals';
import { OVERHANG, overhangFactor, overhangMonths } from '../sim/retail';
import { autoFillPreview, ONGGI_IDLE_NOTE_MONTHS, onggiAutoFillOn } from '../sim/autoFill';
import { AUTO_RESTOCK_CONTEST_FOLD, autoRestockContest, autoRestockContestChoices, autoRestockContestMonths, autoRestockRemedy, autoRestockRemedyTarget, AUTO_RESTOCK_STARVED_WARN, autoRestockPlan, autoRestockShortReason, autoRestockSources, autoRestockStarvedMonths, autoRestockSupported, guardedFlagshipCasks, productMonthlyPace, restockableNow } from '../sim/economics';
import { reserveCaskIds } from '../sim/tags';
import { tanninOutlook } from '../sim/warehouse'; // [결정 #411] 12년 탄닌 전망(PROD 계산 — 통 표와 같은 값)
import { candidateHorizon, caskEligibility, isCampaignCandidate } from '../sim/ledger';
import { specialistOffers, SPECIALIST_STAGE } from '../sim/hr';
import { bestEligibleMaltQuality } from './sGrade'; // [결정 #439] ⏳ 줄의 품질 조건
import { TASK_VALUES, onTask } from '../sim/staffTaskRules'; // U1(10차 70) — 「숙성 점검」 맛볼 통(MGT 값)
import { agingCheckPicks } from '../sim/staffTasks';
import { AUTO_RESTOCK_EXPENSE, caskRunway, CUTBACK_HINT, productionCutback, productionValue, sojuSupply, sojuSupplyAlert, SOJU_RESTART_MONTHS, SOJU_STOCK_WARN_MONTHS, tankLotWaitMonths, whiskySupplyForecast } from '../sim/economics';
import { monthlyFixedCost } from '../sim/loans';
import { maltBudget, maltBudgetText } from './spiritBudget'; // [결정 #537] 원액 수지(MKT)
import { capacityReport } from '../sim/production';
import { FINISH, finishCount, finishLabel, finishOf, vesselMaterial } from '../sim/maturation';
import { taintShown } from '../sim/taint'; // [결정 #382] 오염 원액 꼬리표(코어)

// ───────────── ① 파산 카운트다운 ─────────────

export interface CashAlert {
  level: 'danger' | 'warn';
  /** 연속 현금 부족 개월 (월말 기준, step.ts phaseSettle) */
  negativeMonths: number;
  /** 앞으로 월말이 몇 번 더 마이너스면 파산하는가 (1 = 이번 달 말) */
  monthEndsLeft: number;
  /** 최근 3개월 자체 현금 흐름(차입·투자·선급금·설비 구매 제외)으로 본 런웨이 — 흑자거나 기록이 없으면 null */
  runwayMonths: number | null;
  /** 최근 3개월 평균 자체 순현금 */
  avgSelfFunded: number | null;
  kind: 'negative' | 'belowZeroNow' | 'runway';
}

/** 런웨이 경고 기준(개월) — 이 속도로 이 안에 현금이 바닥나면 미리 경고한다 (화면 안내 기준, 게임 규칙 아님) */
/** 자동 통입 줄 앵커 — PROD `panels/AutoFill.tsx` `AUTOFILL_ANCHOR`와 같은 값(테스트가 묶는다). 그 파일을 import하면 store·React가 딸려 와 봇(mvp-human — cashAlert만 씀)이 node에서 깨진다 */
export const AUTOFILL_ROW_ANCHOR = 'autofill-row';
export const RUNWAY_WARN_MONTHS = 3;

/**
 * 런웨이에 넣는 한 달 현금 흐름 = 자체 현금 흐름(차입·투자 유치·선급금 제외)에서 **설비 구매를 뺀** 값.
 * 설비는 한 번 나가는 돈이라 "이 속도"가 아니다 — 시작하자마자 비지터 센터(8천만)를 지으면 첫 달에 "약 3개월 뒤 바닥" 경보가 떴다
 * (실제 런웨이 약 17개월, 다음 달 사라짐 — 결정 대기 19 실험에서 발견). 빈 통 구매는 매달 되풀이되므로 남긴다
 */
export const recurringCash = (r: MonthReport) => selfFundedCash(r) - (r.offTurn?.equipment ?? 0);

export function runway(s: GameState): { avg: number | null; months: number | null } {
  const recent = s.history.reports.slice(-3);
  if (!recent.length) return { avg: null, months: null };
  const avg = recent.reduce((t, r) => t + recurringCash(r), 0) / recent.length;
  return { avg, months: avg < 0 ? Math.floor(Math.max(0, s.finance.cash) / -avg) : null };
}

/**
 * 지금 보여야 할 현금 경고. 파산 = 월말 현금 마이너스가 BANKRUPT_AFTER_MONTHS번 이어질 때.
 * - 현금 부족 n개월째: 위험(빨강) — 월말이 (B − n)번 더 마이너스면 파산
 * - 지금 현금이 마이너스(턴 사이 지출): 이번 달 말까지 메우지 못하면 1개월째
 * - 흑자 아님 + 런웨이 RUNWAY_WARN_MONTHS개월 이하: 주의(노랑)
 */
export function cashAlert(s: GameState): CashAlert | null {
  if (s.status !== 'running') return null;
  const n = s.finance.negativeCashMonths;
  const r = runway(s);
  const base = { negativeMonths: n, monthEndsLeft: Math.max(1, BANKRUPT_AFTER_MONTHS - n), runwayMonths: r.months, avgSelfFunded: r.avg };
  if (n > 0) return { ...base, level: 'danger', kind: 'negative' };
  if (s.finance.cash < 0) return { ...base, level: 'danger', kind: 'belowZeroNow' };
  if (r.months != null && r.months <= RUNWAY_WARN_MONTHS) return { ...base, level: 'warn', kind: 'runway' };
  return null;
}

// ───────────── ② 대출 상환 예정 ─────────────

export interface LoanMonth { month: number; interest: number; principal: number; payment: number }

/**
 * 앞으로 months개월 대출 원리금 — loans.ts runFinance와 같은 식(거치 기간은 이자만, 그 뒤 원리금 균등, 잔액 한도).
 * 0 = 이번 달 말 결산에서 나갈 돈. 새 대출·조기 상환은 반영하지 않는다
 */
export function loanSchedule(s: GameState, months = 12): LoanMonth[] {
  const out: LoanMonth[] = Array.from({ length: months }, (_, i) => ({ month: s.month + i, interest: 0, principal: 0, payment: 0 }));
  for (const l of s.finance.loans) {
    let bal = l.balance;
    for (let i = 0; i < months && bal > 0; i++) {
      const m = s.month + i;
      const interest = Math.round(bal * (l.annualRate / 12));
      const principal = m < l.startMonth + l.graceMonths ? 0 : Math.min(bal, l.monthlyPayment - interest);
      bal -= principal;
      out[i]!.interest += interest;
      out[i]!.principal += principal;
      out[i]!.payment += interest + principal;
    }
  }
  return out;
}

/** 거치가 끝나 월 납부가 크게 뛰는 첫 달 — 이번 달보다 20% 넘게 오르는 달 (없으면 null) */
export function paymentJump(sched: LoanMonth[]): { month: number; from: number; to: number } | null {
  const first = sched[0]?.payment ?? 0;
  for (const m of sched.slice(1)) if (m.payment > first * 1.2 && m.payment - first >= 1_000_000) return { month: m.month, from: first, to: m.payment };
  return null;
}

// ───────────── ③ 이번 달 할 일 ─────────────

export type TodoTarget = { tab: string } | { anchor: string };
/** 할 일 줄에서 바로 실행하는 버튼(이동 대신) — 되돌릴 수 있는 설정만(#240 되돌릴 수 없는 버튼 원칙) */
export interface TodoQuick { label: string; action: Action; done: string }
export interface Todo { id: string; level: 'danger' | 'warn' | 'info'; text: string; action: string; target: TodoTarget; quick?: TodoQuick; /** [결정 #448] 줄에 「닫기」 — 닫으면 이 판(시드)에서 다시 뜨지 않는다(브라우저 저장 · 상태 밖) */ closable?: true; /** [결정 #462 S3] 기한이 이번 달 — 목록이 길어 접혀도 늘 보인다 */ pin?: true }

const SOJU = 'soju_distilled';
const WHISKY_CATS = new Set(['whisky', 'grain_whisky', 'blended_whisky']);

/** 범주 묶음의 재고 개월 수 — 최근 3개월 판매 기준. 판매가 없으면 재고가 있으면 Infinity, 없으면 0 */
function stockMonths(s: GameState, inCat: (c: string) => boolean): { stock: number; months: number } {
  // 면세 전용 한정판(제주)은 국내 재고가 아니다 — 재고와 판매 양쪽에서 같이 뺀다
  const domestic = s.commerce.products.filter((p) => inCat(p.category) && !p.dutyFreeOnly);
  const ids = new Set(domestic.map((p) => p.id));
  const stock = domestic.reduce((t, p) => t + p.stockBottles, 0);
  const recent = s.history.reports.slice(-3);
  const sold = recent.reduce((t, r) => t + r.sales.filter((x) => ids.has(x.productId)).reduce((u, x) => u + x.bottles, 0), 0);
  const per = recent.length ? sold / recent.length : 0;
  return { stock, months: per > 0 ? stock / per : stock > 0 ? Infinity : 0 };
}

/**
 * 결품 — 재고가 있지만 이번 달 수요(같은 범주 나눔 반영)보다 적어 다음 턴에 바닥날 제품, 이미 품절인 제품(면세 한정판 제외).
 * 판매 화면과 같은 수요 계산(domesticDemands)이다. 실제 판매는 ±10%·소매 역량에 따라 조금 다르다
 */
/** [결정 #381] 품절 목록에 남기는 기간 — 이 개월 안에 한 병이라도 판 제품만 `[튜닝]` */
export const STOCKOUT_RECENT_MONTHS = 12;
/** 최근 n개월 결산에서 한 병 이상 팔린 제품 id (결산 기록 — 공개 정보) */
export function recentlySoldIds(s: Pick<GameState, 'history' | 'month'>, months: number): Set<string> {
  const ids = new Set<string>();
  for (const r of s.history.reports) if (r.month >= s.month - months) for (const x of r.sales) if (x.bottles > 0) ids.add(x.productId);
  return ids;
}

const monthsText = (m: number) => (m % 12 === 0 ? `${m / 12}년` : `${m}개월`);
/** 품절 제품 한 묶음 — 이름 · (채울 수 있으면) 어림 병 수 */
export interface StockoutGroup { name: string; bottles?: number }
/**
 * [통합 목록 S3 2차 · P-PROD-85] 품절 제품을 「지금 무엇을 할 수 있나」로 나눈다 — 10차 153개월: 품절 5종에 「병입할 통 67개」였지만 자동 납품 규칙으로 채울 수 있는 것은 소주 하나뿐이었고,
 * 11차 163개월: 품절 7종에 「병입할 통 14개」였지만 여섯은 맞는 원액이 아예 없었다. 계산은 PROD `restockableNow`(자동 납품과 같은 원액 고르기) 그대로 — 상태를 읽기만 한다.
 * - `fill`: 지금 채울 수 있다(자동 납품 규칙 그대로) · `byHand`: 손 보충([기존 제품 재고 보충])만 된다 — 자동 납품의 통 범위([결정 #399])가 막는다
 * - `none`: 이 제품에 맞는 원액이 없다 → 생산 지시 · 숙성 · `other`: 자동 납품 대상이 아닌 제품(직접 블렌딩 · 병입)
 */
export function stockoutGroups(s: GameState, empty: { id: string }[]): { fill: StockoutGroup[]; byHand: StockoutGroup[]; none: StockoutGroup[]; other: StockoutGroup[] } {
  const g = { fill: [] as StockoutGroup[], byHand: [] as StockoutGroup[], none: [] as StockoutGroup[], other: [] as StockoutGroup[] };
  for (const e of empty) {
    const p = s.commerce.products.find((x) => x.id === e.id);
    if (!p) continue;
    if (!autoRestockSupported(p, s)) { g.other.push({ name: p.name }); continue; }
    const r = restockableNow(s, p);
    if (!r) g.none.push({ name: p.name });
    else (r.byHand ? g.byHand : g.fill).push({ name: p.name, bottles: r.bottles });
  }
  return g;
}

export function stockoutSoon(s: GameState): { soon: { id: string; name: string; stock: number; demand: number }[]; empty: { id: string; name: string }[] } {
  // F5d(#338) · 외부 검토 D1 누수 L2: 판매 화면처럼 아는 품질로 센 수요(`knownState`) — 참 품질 수요로 세면 결품 판정이 참 품질을 드러낸다
  const d = domesticDemands(knownState(s), calendar(s).monthOfYear);
  const soon: { id: string; name: string; stock: number; demand: number }[] = [];
  const empty: { id: string; name: string }[] = [];
  // [결정 #381] 「품절」은 최근 STOCKOUT_RECENT_MONTHS 안에 판(또는 그 안에 만든) 제품만 — 9차 판: 33 ~ 35개월 전에 끊긴 뉴본 3종이 매달 목록을 채웠다
  const recent = recentlySoldIds(s, STOCKOUT_RECENT_MONTHS);
  for (const p of s.commerce.products) {
    if (p.dutyFreeOnly) continue;
    if (p.stockBottles <= 0) { if (recent.has(p.id) || p.createdMonth >= s.month - STOCKOUT_RECENT_MONTHS) empty.push({ id: p.id, name: p.name }); continue; }
    const dem = Math.round(d.get(p.id)?.demandBottles ?? 0);
    if (dem > 0 && p.stockBottles < dem) soon.push({ id: p.id, name: p.name, stock: p.stockBottles, demand: dem });
  }
  return { soon, empty };
}

/** 샘플 기록이 이만큼 오래된 통은 "샘플 시기" — 자동 샘플(#177)이 뜨는 기준과 같게 둔다 */
export const SAMPLE_STALE_MONTHS = AUTO_SAMPLE_MIN_AGE;
/** "샘플 시기"인 통 — 오크 숙성 SAMPLE_STALE_MONTHS개월 이상이고 자기 샘플 기록이 그만큼 오래됐거나 없다 (할 일·증류소 탭 숙성고 요약이 같이 쓴다) */
export const staleSampleCasks = (s: GameState) =>
  s.inventory.casks.filter((c) => c.contents && !c.owner && c.contents.oakMonths >= SAMPLE_STALE_MONTHS && s.month - (c.sampleLog?.at(-1)?.month ?? -Infinity) >= SAMPLE_STALE_MONTHS);

/** 재고가 이보다 적으면 "병입할 때" — 화면 안내 기준 */
export const RESTOCK_MONTHS = 2;
/** 핵심 전문가 할 일을 해금 소식 뒤 몇 개월 띄우나 (화면 안내 기준) — 7차 판 뒤 9 → 21개월(판정 무렵인 144개월까지) */
export const SPECIALIST_TODO_MONTHS = 21;

/**
 * 원액 현물 판매가 파는 것 (#203, 3차 MVP 플레이테스트 — "파산 경고를 보고 패닉에 몰트 원액을 8번(1.58억) 팔았다", mvp.md §7.9).
 * 새 식을 만들지 않는다: 지금 받는 돈 = B2B 현물 판매 화면과 같은 견적(`spotQuote`), 위스키 병 수 = 공급 전망(#178 `whiskySupplyForecast`)의
 * 탱크·숙성 중인 통 몫, 매출 = 생산 가치(#185 `productionValue`)의 1년 숙성 권장 출고가. 탱크 뉴메이크와 숙성 중인 통을 나눈다.
 * 이미 법정 숙성을 채운 통은 "지금 위스키"라 병 수 대신 통 수만 센다. 우리 원액(위탁 통·매입 원액 제외)이 없으면 null
 */
export interface SpiritStake { count: number; spotNow: number; bottles: number; revenue: number | null }
export function spotSaleStake(s: GameState): { tank: SpiritStake | null; casks: SpiritStake | null; ready: { count: number; spotNow: number } | null; minMonths: number } | null {
  const v = productionValue(s);
  const min = v.minMonths;
  const f = whiskySupplyForecast(s, Math.max(1, Math.ceil(min / 12)), min);
  const price = v.pricePerBottle;
  const mine = s.inventory.casks.filter((c) => c.contents && !c.owner && isBulkKind(c.contents) && !c.contents.sourced);
  const lots = s.inventory.lots.filter((l) => isBulkKind(l) && !l.sourced);
  const aging = mine.filter((c) => c.contents!.oakMonths < min);
  const ready = mine.filter((c) => c.contents!.oakMonths >= min);
  const stake = (count: number, spotNow: number, bottles: number): SpiritStake | null => (count ? { count, spotNow, bottles, revenue: price != null ? bottles * price : null } : null);
  const tank = stake(lots.length, lots.reduce((t, l) => t + spotQuote(s, l, l.volumeL), 0), f.reduce((t, y) => t + y.fromTank, 0));
  const casks = stake(aging.length, aging.reduce((t, c) => t + spotQuote(s, c.contents!, c.contents!.volumeL, c), 0), f.reduce((t, y) => t + y.fromCasks, 0));
  const r = ready.length ? { count: ready.length, spotNow: ready.reduce((t, c) => t + spotQuote(s, c.contents!, c.contents!.volumeL, c), 0) } : null;
  return tank || casks || r ? { tank, casks, ready: r, minMonths: min } : null;
}

/**
 * 12년 플래그십 후보 통 (#240) — 판이 끝나기 전에 플래그십 숙성(MVP 144개월)을 채울 수 있는 우리 몰트·그레인 통. 식은 #238의
 * `isFlagshipCandidate`(sim/delegateCheck.ts) 하나만 쓴다(같은 숫자를 두 식으로 만들지 않는다). 고객 소유(캐스크 오너십) 통은 뺀다.
 * 시나리오에서 이 수가 0이 되면 15년 목표(플래그십 판매)를 이룰 수 없다 — 5차 판이 70개월째 맡기기로 그렇게 됐다(mvp.md §7.16)
 */
export const flagshipCandidates = (s: GameState) => s.inventory.casks.filter((c) => !c.owner && isFlagshipCandidate(s, c));
/** [결정 #365 고침] 중반 목표 「12년 후보」 통(`progress.ts reserveCandidateCount`와 같은 식) — 판정은 아는 오염 통도 센다. 화면은 빼지 않고 "그중 n통 오염"을 함께 보인다 */
export const reserveCandidateCasks = (s: GameState) => s.inventory.casks.filter((c) => isCampaignCandidate(s, c, candidateHorizon(s, 'hint')));
/** 후보 통 중 **아는** 오염 통 수 (#365 — 모르는 오염은 숨은 값이라 세지 않는다, #310) */
export const knownContaminated = (casks: readonly Cask[]) => casks.filter((c) => c.contaminationKnown).length;
/** [결정 #382] 아는 오염 통은 아닌데, 아는 오염 통에서 꺼낸 원액이 `TAINT_SHOW_SHARE`(5%) 이상 섞인 원액이 든 통 — 9차: K11(아는 곰팡이)의 원액을 K675로 옮기자 「오염」 표시가 사라졌다.
 * 꼬리표는 **아는** 오염에서만 생긴다(`taint.ts` — I1 / I2) */
export const taintedSpirit = (c: Pick<Cask, 'contaminationKnown' | 'contents'>) => !c.contaminationKnown && taintShown(c.contents);
/** 결점 향이 섞였다고 아는 통 — 아는 오염 통(#365) 또는 오염 원액이 든 통(#382). 빼지 않고 경고만 한다 */
export const knownTainted = (c: Pick<Cask, 'contaminationKnown' | 'contents'>) => !!c.contaminationKnown || taintedSpirit(c);
/** 후보 묶음 경고 꼬리 「 — ⚠ 그중 a통은 아는 오염 · b통은 오염 원액이 섞인 통(결점 향이 섞인다)」 — 둘 다 0이면 ''. 오염 원액이 없으면 #365 문구 그대로 */
export function contamNote(casks: readonly Cask[]): string {
  const a = knownContaminated(casks);
  const b = casks.filter(taintedSpirit).length;
  if (!a && !b) return '';
  return ` — ⚠ 그중 ${[a ? `${a}통은 아는 오염` : '', b ? `${b}통은 오염 원액이 섞인 통` : ''].filter(Boolean).join(' · ')}(결점 향이 섞인다)`;
}
/** 화면 줄 풀이 — 오염 원액이 든 통(#382). 옮긴 통에서는 결점 향이 더 늘지 않는다(늘어나는 것은 오염된 통 안에서만 — `warehouse.ts`) */
export const TAINT_SPIRIT_NOTE = '아는 오염 통에서 꺼낸 원액이 섞였다 — 이미 밴 결점 향(곰팡내)은 남아 병입하면 제품에 섞인다(이 통에서 더 늘지는 않는다)';
/** 이 수 이하로 남으면 할 일 맨 위 (#261) `[튜닝]` */
/**
 * 새로 열린 단계가 가리키는 탭 — 할 일 "새로 열림"과 소식 창이 같은 것을 쓴다.
 * 7차 판: 11년 차 핵심 전문가(`action:pickSpecialist`만 연다)가 이 표에 없어 [판매] 탭으로 보냈다(오너 "못봤다") → 직원 탭
 */
export function stageTarget(st: { unlock: readonly string[] }): { tab: string; label: string } {
  const u = (k: string) => st.unlock.includes(k);
  if (u('system:commissions')) return { tab: 'blendlab', label: '블렌딩 테이블' };
  if (u('system:exports')) return { tab: 'exports', label: '수출' };
  if (u('system:caskBids') || u('system:siteDeals')) return { tab: 'b2b', label: '원액 B2B' };
  // [결정 #412] 직원 맡길 일 · 교육 · 해고 단계(MGT `y1_staff` — system:hr는 잠근 채 행동 키만 연다)도 직원 탭
  if (u('system:hr') || u('action:pickSpecialist') || u('action:assignStaffTask') || u('action:trainStaff')) return { tab: 'staff', label: '직원' };
  // #345 ② 피니싱(GAP-PROD-4): 홈 「숙성 중인 캐스크」 칸에서 고른다 — 숙성고 탭은 샌드박스만
  if (u('action:transferCask')) return { tab: 'home', label: '숙성 중인 캐스크' };
  return { tab: 'sales', label: '판매' };
}

export const FLAGSHIP_LOW = 3;
/**
 * [#388 ① A3] 단계로 열린 시설 가운데 아직 사지 않은 것 — 열린 달(단계 정의의 month) 순.
 * 9차 판: 108개월에 열린 VIP 라운지를 오너가 "존재를 인지하지도 못했다" — 설비 목록은 홈의 기본 접힘 묶음 「레시피·크래프팅 레버 · 설비」 안에 있고,
 * 알림은 열린 달 소식 창 · 할 일 몇 달뿐이었다. 공개 정보(단계 · 잠금 · 보유 설비)만 읽는다. "본 적 있음"은 화면 쪽(`seenFacilities.ts`, 세이브 밖)
 */
export function newFacilities(s: GameState): { id: string; name: string; openedMonth: number }[] {
  if (!s.scenario) return [];
  const done = new Set(s.scenario.stagesDone ?? []);
  const owned = new Set(s.production.equipment.map((e) => e.catalogId));
  const out: { id: string; name: string; openedMonth: number }[] = [];
  for (const st of stagesOf(s)) {
    if (!done.has(st.id)) continue;
    for (const k of st.unlock) {
      if (!k.startsWith('facility:')) continue;
      const id = k.slice('facility:'.length);
      const def = EQUIPMENT[id];
      if (!def || owned.has(id) || isLocked(s, k) || out.some((x) => x.id === id)) continue;
      out.push({ id, name: def.nameKo, openedMonth: st.month });
    }
  }
  return out.sort((a, b) => a.openedMonth - b.openedMonth || a.id.localeCompare(b.id));
}

/**
 * [결정 #407] 승리 미루기 알림 — 12년 적격 원액이 생긴 뒤(승리 전 · v16) S 등급 순자산 기준이 미룬 만큼 오른다는 한 줄. 값은 MGT `sNetWorthTarget`(이번 달에 팔면의 문턱).
 * 미룬 개월은 **출하할 수 있게 된 달(첫 적격 달 + 1)부터** 센다(MGT `sDelayMonths` — 판정 달 − 첫 적격 달 − 2, PM 확인 2026-11-25). 적격 기록이 없거나 · 승리했거나 · 옛 판이면 null
 */
/**
 * [결정 #538] 여러 달 진행 버튼(분기 · 1년 · 다음 알림까지) 옆 한 줄 · title — 12년 적격 통이 있고 승리 병입 전이면.
 * 오너 2판: 144개월 「12년 적격」으로 멈춘 뒤 약 5초 만에 분기 · 1년 진행 → 승리 병입 156개월(S 문턱 20.30 → 23.05억).
 * `flagshipReady` 멈춤은 처음 적격이 된 달 한 번뿐이라, 그 뒤 여러 달 진행에는 아무 말이 없었다. 막지 않고 알리기만(v16 · 승리 뒤에는 없음)
 */
export function winDelayButtonNote(s: GameState): string | null {
  const sc = s.scenario;
  if (!sc || rulesVersionOf(s) === 'legacy-v15' || campaignWon(s)) return null;
  const k = GRADE.sDelayPerMonthV16[sc.tierId];
  const w = flagshipReady(s);
  if (!k || !w || w.bottled || !w.casks.length) return null;
  return `12년 적격 통 ${w.casks.length}개 — 병입하지 않고 진행하면 승리가 늦어지고 S 기준이 달마다 +${fmtWon(k)}`;
}

export function winDelayNote(s: GameState): string | null {
  const sc = s.scenario;
  if (!sc || rulesVersionOf(s) === 'legacy-v15' || campaignWon(s) || s.progress.firstEligibleMonth == null) return null;
  const k = GRADE.sDelayPerMonthV16[sc.tierId];
  const target = sNetWorthTarget(s);
  if (!k || target == null) return null;
  const n = sDelayMonths(s);
  // [결정 #439] 순자산만 말하면 「빨리 내라」로만 읽힌다(10차 판) — S의 품질 조건(80)과 지금 적격 원액의 예상을 나란히. 「기다리면 n개월 뒤」는 말하지 않는다
  const q = bestEligibleMaltQuality(s);
  const qText = ` · S는 12년 품질 ${GRADE.sFlagshipQuality}도 본다${q != null ? `(지금 적격 원액 예상 약 ${Math.round(q)} ${q >= GRADE.sFlagshipQuality ? '✓' : '✗'})` : ''}`;
  return n > 0
    ? `12년 적격 원액을 출하할 수 있다 — 출하를 미루면 달마다 S 등급 순자산 기준이 ${fmtWon(k)}씩 오른다(지금 ${fmtWon(target)} · 출하할 수 있게 된 뒤 ${n}개월 미뤄 +${fmtWon(n * k)})${qText}`
    : `12년 적격 원액을 출하할 수 있다 — 지금 출하하면 S 등급 순자산 기준은 그대로(${fmtWon(target)}), 미루면 다음 달부터 달마다 ${fmtWon(k)}씩 오른다${qText}`;
}

/** [결정 #385] 현금이 고정비 이만큼을 넘으면 「놀고 있는 현금」 줄 `[튜닝]` */
export const IDLE_CASH_MONTHS = 24;

/** 마지막 핸드필 판매 뒤 지난 개월과 그때까지 6개월 평균 핸드필 매출 — 결산 메모(`handfill.ts`)에서 읽는다. 판매 기록이 없으면(처음부터 미지정) null */
export function handfillIdle(s: GameState): { months: number; monthly: number } | null {
  const reps = s.history.reports;
  let i = reps.length - 1;
  // 마지막 핸드필 **판매** 달부터 센다 — "비었다" 메모만 찾으면 지정 통이 메모 없이 풀린 경우(병입 · 원액 판매로 비워져 지정이 풀림)를 놓친다
  // (9차 판 64개월: K306이 155L 남은 채 병입 달에 비어 "비었다" 메모가 없었다 → 화면 「20개월째」 · 기록 16개월, docs/playtest/9/arch.md ②)
  while (i >= 0 && !reps[i]!.notes.some((n) => /^핸드필 \d/.test(n))) i--;
  if (i < 0) return null;
  const won = (n: string) => Number(n.match(/^핸드필 \d[\d,]*병 \(([\d,]+)원\)/)?.[1]?.replace(/,/g, '') ?? 0);
  const before = reps.slice(Math.max(0, i - 5), i + 1).map((r) => r.notes.reduce((t, n) => t + won(n), 0));
  return { months: s.month - reps[i]!.month, monthly: before.length ? before.reduce((t, x) => t + x, 0) / before.length : 0 };
}

/**
 * 12년 승리 준비 (6차 판 — 146개월에 적격이 됐는데 화면이 "0개월 뒤 도달"만 보여 12개월 늦게 병입, `docs/playtest/6/arch.md` ①).
 * 새 캠페인(v16)·승리 전만. `casks` = 지금 승리 적격인 통(승리 판정과 같은 `caskEligibility` — 자가·같은 입지·몰트·목재 ≥ 기준, 고객 소유 아님),
 * `bottled` = 이미 병입해 재고가 남은 적격 로트의 제품(다음 판매가 승리). 화면만 읽는다
 */
export function flagshipReady(s: GameState): { casks: { id: string; woodMonths: number }[]; reserved: number; bottled: { name: string; stock: number } | null } | null {
  if (!s.scenario || rulesVersionOf(s) !== 'v16' || campaignWon(s)) return null;
  const reserve = reserveCaskIds(s);
  const casks = s.inventory.casks.flatMap((c) => { const e = caskEligibility(s, c); return e.eligible ? [{ id: c.id, woodMonths: e.woodMonths }] : []; });
  const lotProducts = new Set((s.commerce.lots ?? []).filter((l) => l.eligibleAtBottling).map((l) => l.productId));
  const p = s.commerce.products.find((x) => lotProducts.has(x.id) && x.stockBottles > 0);
  return { casks, reserved: casks.filter((c) => reserve.has(c.id)).length, bottled: p ? { name: p.name, stock: p.stockBottles } : null };
}
/**
 * 이 제품의 다음 자동 납품이 쓸 통 중 플래그십 후보 수 (#261 — 자동 납품 설정 표의 "이 제품은 지금 후보 통을 쓴다" 표시용, 화면은 판매 탭 소유 파트).
 * 플래그십을 팔았으면 0
 */
export function restockCandidateUse(s: GameState, p: Product): number {
  if (!s.scenario || campaignWon(s)) return 0;
  const plan = autoRestockPlan(s, p);
  if (!plan) return 0;
  return plan.components.filter((x) => { const c = x.source === 'cask' ? s.inventory.casks.find((k) => k.id === x.id) : undefined; return !!c && !c.owner && isFlagshipCandidate(s, c); }).length;
}

/** 고른 통 가운데 플래그십 후보가 몇 개이고, 쓰고 나면 몇 개 남는지 — 확인 미리보기(③ 남는 자원 경고)용 */
export function flagshipImpact(s: GameState, caskIds: string[]): { using: number; left: number; before: number; final: boolean } {
  const all = flagshipCandidates(s);
  const ids = new Set(caskIds);
  const using = all.filter((c) => ids.has(c.id)).length;
  // final: (옛 판) 목표까지 남은 달이 플래그십 숙성보다 짧아 새로 넣는 통은 후보가 될 수 없다 — 이때 후보 0은 15년 목표를 이룰 수 없다는 뜻.
  // 새 캠페인(v16)은 판 끝이 없어(#308) 새 통도 언젠가 적격이 된다 → 늘 false(MGT 지적 2026-11-14)
  const sc = s.scenario;
  const final = !!sc && rulesVersionOf(s) === 'legacy-v15' && sc.goal.months - s.month < campaignMinOakMonths(s);
  return { using, left: all.length - using, before: all.length, final };
}

/** 몰트·그레인을 마지막으로 만든 뒤 지난 개월 수 (월 결산의 실제 생산 기준). 이번 달에 멈췄으면 0 */
export function maltStoppedMonths(s: GameState): number {
  const kindOf = new Map(s.production.recipes.map((r) => [r.id, r.kind]));
  let n = 0;
  for (const r of [...s.history.reports].reverse()) {
    if (r.production.some((b) => b.lpa > 0 && (kindOf.get(b.recipeId) === 'malt' || kindOf.get(b.recipeId) === 'grain'))) break;
    n++;
  }
  return n;
}

/**
 * 이번 달 할 일 우선순위 (#203) — 위기 > 생산 멈춤 > 비지터 센터 > 결품 > 통입·병입 > 샘플. 목록에 없는 id는 병입 다음.
 * 결품(#204, 다음 달 매출을 잃는다)은 #203 뒤에 들어와 목록에 없었고 샘플 바로 위로 밀려 있었다 → 비지터 센터 다음
 */
// IB 입찰(#224)은 답할 기한이 있는 제안이라 결품 바로 다음으로 올렸다 — 후반 확인 판 오너: 제안이 왔는데 못 봐서 사라졌다(#253)
export const TODO_ORDER = ['flagship-low', 'flagship-ready', 'loan-jump', 'malt-stopped', 'cutback', 'visitor', 'stockout', 'retail-short', 'batch-short', 'overhang', 'unsold', 'contam-cand', 'slots-over', 'casks-low', 'cask-bid', 'specialist', 'aging-check-idle', 'export-starve', 'malt-budget', 'restock-starved', 'restock-short', 'restock-contest', 'finish-long', 'handfill', 'fill', 'soju-supply', 'soju-glut', 'defense', 'whisky', 'aged3', 'finish-try', 'soju', 'idle-cash', 'onggi-idle', 'reserve-tannin', 'sample'];
// 꼬리 8개(defense·whisky·aged3·soju·idle-cash·onggi-idle·reserve-tannin·sample)는 info만 낸다 — warn·danger를 낼 수 있는 새 id는 그 앞에 둔다(warn이 info 뒤에 묻히지 않게, PM 대조 7차 완료: soju-glut)
// `stage-<단계>` 할 일(#215)은 #416 맨 위 띠로 옮겼다 — 아래 순위 처리는 옛 id가 다시 들어와도 맨 위에 두려는 것
// 「id:제품」 꼴(닫기를 다툼마다 따로 — #452)은 앞부분으로 순위를 매긴다
const todoRank = (id: string) => { if (id.startsWith('stage-')) return -1; const i = TODO_ORDER.indexOf(id.split(':')[0]!); return i < 0 ? TODO_ORDER.indexOf('sample') - 0.5 : i; };
// danger 등급은 새 기능 바로 아래로 올린다(같은 danger끼리는 위 순서) — 6차 판: 오래 통입 대기(fill danger)가 할 일 3번째에 묻혔다
const todoKey = (t: Todo) => (t.level === 'danger' && !t.id.startsWith('stage-') ? -1 + todoRank(t.id) / 100 : todoRank(t.id));

/** [결정 #462 S3] 한 번에 펼쳐 보이는 할 일 줄 수 `[잠정 · 튜닝]` — 40시드 사람형 봇 판에서 6년 차부터 달 평균 8줄을 넘고 10년 차 뒤 11 ~ 12줄이다(`ui-volume.md`) */
export const TODO_SHOWN = 6;
/** [결정 #462 S3] 접힌 줄을 「외 n줄 — 종류 이름」으로 알릴 때의 짧은 이름. 새 할 일 종류를 넣으면 여기에도 한 줄(시험이 빠진 것을 잡는다) */
export const TODO_LABEL: Record<(typeof TODO_ORDER)[number], string> = {
  'flagship-low': '12년 후보 부족', 'flagship-ready': '12년 병입', 'loan-jump': '대출 납부 오름', 'malt-stopped': '몰트 생산 멈춤', cutback: '줄인 생산', visitor: '비지터 센터',
  stockout: '품절 · 결품', 'retail-short': '납품 미달', 'batch-short': '생산 미달', overhang: '쌓인 재고', unsold: '안 팔리는 재고', 'contam-cand': '후보 통 오염',
  'slots-over': '숙성고 넘침', 'casks-low': '빈 통 부족', 'cask-bid': 'IB 입찰', specialist: '전문가 선택', 'aging-check-idle': '숙성 점검 헛돎', 'export-starve': '수출이 재고를 가져감',
  'malt-budget': '몰트 원액 수지', 'restock-starved': '자동 납품 못 채움', 'restock-short': '자동 납품 원액 없음', 'restock-contest': '자동 납품 통 다툼', 'finish-long': '오랜 피니싱', handfill: '핸드필 통 없음', fill: '통입 대기',
  'soju-supply': '소주 생산 부족', 'soju-glut': '소주 넘침', defense: '방재 설비', whisky: '위스키 병입', aged3: '3년 넘은 통', 'finish-try': '피니싱 해 보기',
  soju: '소주 병입', 'idle-cash': '쌓인 현금', 'onggi-idle': '빈 옹기', 'reserve-tannin': '예비 통 나무 맛', sample: '샘플',
};
export const todoLabel = (id: string): string => (TODO_LABEL as Record<string, string>)[id.split(':')[0]!] ?? '그 밖';

/**
 * [결정 #462 S3] 긴 할 일 목록을 「보이는 줄」과 「접힌 줄」로 나눈다 — 줄을 지우지 않는다(접힌 줄은 「외 n줄 더 보기」로 한 번에 펼친다).
 * - 늘 보이는 것: danger · 기한이 이번 달(`pin`). 이것만으로 상한을 넘으면 넘는 대로 다 보인다
 * - 남는 자리는 warn → info 순서로, 같은 등급 안에서는 원래 순서(`TODO_ORDER`)대로 채운다
 * - 접힐 줄이 하나뿐이면 접지 않는다(「외 1줄」 한 줄이 그 줄 자리를 그대로 쓴다)
 * 보이는 줄 · 접힌 줄 모두 받은 순서를 지킨다
 */
export function splitTodos(todos: readonly Todo[], cap = TODO_SHOWN, ages?: ReadonlyMap<string, number>): { shown: Todo[]; folded: Todo[] } {
  if (todos.length <= cap + 1) return { shown: [...todos], folded: [] };
  const keep = new Set<Todo>(todos.filter((t) => t.level === 'danger' || t.pin));
  // [통합 목록 S3 3차 · `[잠정]`] `ages`(줄마다 이어서 본 달 수)를 주면 같은 등급 안에서 **새 줄을 먼저** 펼친다 — 오래 떠 있던 줄이 먼저 접힌다. 등급 순서(주의 → 안내)는 그대로
  const fresh = (t: Todo) => !ages || (ages.get(t.id) ?? 0) < TODO_STALE_MONTHS;
  for (const level of ['warn', 'info'] as const) for (const pass of [true, false]) for (const t of todos) if (keep.size < cap && t.level === level && fresh(t) === pass) keep.add(t);
  const folded = todos.filter((t) => !keep.has(t));
  return folded.length <= 1 ? { shown: [...todos], folded: [] } : { shown: todos.filter((t) => keep.has(t)), folded };
}

/** 접힌 줄 한 줄 요약 — 「주의 2: 핸드필 통 없음 · 소주 생산 부족 / 안내 3: 통입 대기 · 쌓인 현금 · 샘플」(같은 종류는 「× n」) */
/** [통합 목록 S3 3차] 이만큼 이어서 본 줄은 「오래된 줄」 — 상한 안에서 새 줄 다음으로 밀린다 `[잠정 · 튜닝]` */
export const TODO_STALE_MONTHS = 6;
/** 몇 달을 건너뛰고 봐도(여러 달 진행) 지난번 화면에 있던 줄이면 이어진 것으로 친다. 그 밖에는 본 달 사이가 이 달 수 이하인 줄을 잇는다 — 2면 한 달 빠졌다 돌아온 줄(깜빡이는 줄 — PROD #1475 대조 지적) */
export const TODO_FLICKER_MONTHS = 2;
const strHash = (x: string): string => { let h = 5381; for (let i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
/**
 * [통합 목록 S3 3차] 할 일 줄의 「같은 줄」 열쇠 — 종류 + 숫자를 뺀 글. 글이 바뀌면(다른 제품 이름 · 다른 처방 · 묶음이 바뀜) 새 줄로 친다 — 오래된 줄 안에서 바뀐 내용을 가리지 않게(PM 조건 가).
 * 숫자만 바뀐 것(「약 4,155병」 → 「약 3,900병」 · 「n개월 뒤」)은 같은 줄이다
 */
export const todoLineKey = (t: Pick<Todo, 'id' | 'text'>): string => `${t.id}#${strHash(t.text.replace(/[\d,.]+/g, '#'))}`;
/**
 * [통합 목록 S3 3차] 줄마다 이어서 본 달 수 — 본 줄 기록(`store/uiMarks.ts todoSeen` · 상태 밖)을 읽어 나이를 내고, 이번 달 것을 더한 새 기록을 돌려준다. 순수 함수.
 * 기록 꼴: `열쇠:처음 본 달:마지막 본 달` + `@view:마지막으로 화면을 본 달`. 지난번 화면에도 있었거나 `TODO_FLICKER_MONTHS` 안에 본 줄이면 이어진다.
 * 되돌리기 · 옛 파일을 불러와 달이 앞으로 가면 그 달 뒤에 처음 본 줄은 새 줄로 친다. 기록은 이번 달 줄 + 최근 줄만 남긴다(`UI_MARK_MAX`보다 훨씬 작다)
 */
export function todoAges(todos: readonly Pick<Todo, 'id' | 'text'>[], seen: readonly string[], month: number): { ages: Map<string, number>; next: string[] } {
  const rec = new Map<string, { first: number; last: number }>();
  let prevView = -1;
  for (const e of seen) {
    if (e.startsWith('@view:')) { prevView = Number(e.slice(6)); continue; }
    const m = /^(.+):(-?\d+):(-?\d+)$/.exec(e);
    if (m) rec.set(m[1]!, { first: Number(m[2]), last: Number(m[3]) });
  }
  const ages = new Map<string, number>();
  const now = new Map<string, { first: number; last: number }>();
  for (const t of todos) {
    const k = todoLineKey(t);
    const r = rec.get(k);
    const goes = !!r && r.first <= month && (r.last === prevView || Math.abs(month - r.last) <= TODO_FLICKER_MONTHS);
    const first = goes ? r!.first : month;
    now.set(k, { first, last: month });
    ages.set(t.id, month - first);
  }
  const keepOld = [...rec].filter(([k, r]) => !now.has(k) && r.last <= month && month - r.last <= TODO_FLICKER_MONTHS).slice(-200);
  const next = [...[...now].map(([k, r]) => `${k}:${r.first}:${r.last}`), ...keepOld.map(([k, r]) => `${k}:${r.first}:${r.last}`), `@view:${month}`];
  return { ages, next };
}

export function foldedSummary(folded: readonly Todo[]): string {
  const names = (level: Todo['level']) => {
    const count = new Map<string, number>();
    for (const t of folded) if (t.level === level) count.set(todoLabel(t.id), (count.get(todoLabel(t.id)) ?? 0) + 1);
    return [...count].map(([k, n]) => (n > 1 ? `${k} × ${n}` : k));
  };
  const warn = [...names('danger'), ...names('warn')], info = names('info');
  return [warn.length ? `주의 ${folded.filter((t) => t.level !== 'info').length}: ${warn.join(' · ')}` : '', info.length ? `안내 ${folded.filter((t) => t.level === 'info').length}: ${info.join(' · ')}` : ''].filter(Boolean).join(' / ');
}

/** [결정 #455] 재고가 있는데 연달아 0병인 달이 이만큼이면 할 일 `[튜닝]` (ARCH 안 3달) */
export const UNSOLD_TODO_MONTHS = 3;
/** [결정 #455] 「값이 기준가보다 높다」로 꼽는 배수 `[튜닝]` — 기준가 근처의 손 값은 까닭으로 치지 않는다 */
export const UNSOLD_PRICE_OVER = UNSOLD_CAUSE.priceOver;

/**
 * [결정 #455] 이 제품이 재고가 있는데 연달아 한 병도 안 나간 달 수(가장 최근 결산부터).
 * 「재고가 있었다」 = 그달 결산 `sales`에 줄이 있다(국내 판매 셈은 판매 전 재고가 있는 제품마다 줄을 남긴다 — 0병이어도).
 * 「안 나갔다」 = 모든 판로 0병 — 판매 사건(F3 `saleEvents`: 국내 · 면세 · 수출 · 대형 유통 · 핸드필)으로 센다(없는 옛 결산은 `sales`). 새 상태 없음
 */
export function unsoldMonths(s: GameState, p: Product): number {
  const reps = s.history.reports;
  let n = 0;
  for (let i = reps.length - 1; i >= 0; i--) {
    const r = reps[i]!;
    if (!r.sales.some((x) => x.productId === p.id)) break;
    const sold = r.saleEvents ? r.saleEvents.some((e) => e.productId === p.id && e.bottles > 0) : r.sales.some((x) => x.productId === p.id && x.bottles > 0);
    if (sold) break;
    n++;
  }
  return n;
}

/**
 * [결정 #455] 안 팔리는 재고와 까닭 후보 — 순서: ① 숙성 표기가 내려감(자동 납품 메모 「표기 … →」 — 그 0병 구간 안) ② 값이 기준가보다 높음(기준가로 내린 이번 달 국내 수요 어림)
 * ③ 같은 종류에서 손님이 다른 제품으로 쏠림(같은 범주 나눔 몫 — MKT `siblingCrowding` · #1449. 옛 ③ 「더 싼 형제가 지난달 팔렸다」를 바꿈). 기준가 · 수요는 아는 품질(`knownState` — I2). 손 보충으로 표기가 내려간 것은 기록이 없어 ①로 못 짚는다 `[한계]` — ②가 같은 까닭을 값으로 말한다
 */
export function unsoldStock(s: GameState): { p: Product; months: number; reasons: string[] }[] {
  if (!s.scenario) return [];
  const ks = knownState(s);
  const moy = calendar(s).monthOfYear;
  const out: { p: Product; months: number; reasons: string[] }[] = [];
  for (const p of s.commerce.products) {
    if (p.stockBottles <= 0 || p.dutyFreeOnly) continue;
    const months = unsoldMonths(s, p);
    if (months < UNSOLD_TODO_MONTHS) continue;
    // 까닭 ① 표기 ② 값 ③ 같은 범주 몫 — 판정 · 문구는 MKT `unsoldCauses` 한 곳(#1449 · 판매 화면과 같은 셈)
    // ③은 할 일 줄에서만 짧게(MKT 문구는 약 110자 — 줄 전체가 270자를 넘는다 · `ui-volume.md`: 할 일은 이미 길다). 숫자는 같은 `siblingCrowding`
    const kp = ks.commerce.products.find((x) => x.id === p.id);
    const reasons = unsoldCauses(s, ks, p, moy, months).map((c) => {
      const sc = c.kind === 'sibling' && kp ? siblingCrowding(ks, kp, moy) : null;
      return sc ? `같은 종류(${CATEGORY[p.category].nameKo})는 수요를 나눈다 — ${sc.siblingOut ? `「${sc.sibling.name}」(지금 품절)이 다시 진열되면 손님이 그쪽으로` : `손님이 「${sc.sibling.name}」 쪽으로`} 쏠려 이 제품은 월 약 ${Math.round(sc.together).toLocaleString()}병(혼자면 약 ${Math.round(sc.alone).toLocaleString()}병 · 어림)` : c.text;
    });
    out.push({ p, months, reasons });
  }
  return out.sort((a, b) => b.p.stockBottles * b.p.price - a.p.stockBottles * a.p.price || a.p.id.localeCompare(b.p.id));
}

/** [P-ARCH-99] 「3년 숙성 위스키를 판다」 안내를 띄우는 마감 전 개월 수 `[튜닝]` */
export const AGED3_TODO_MONTHS = 24;
/** 3년 표기에 필요한 목재 숙성(개월) — 표기 연수는 가장 어린 원액 기준(blending.ts) */
const AGED3_OAK_MONTHS = 36;

/**
 * [P-ARCH-99] 중반 목표 「3년 숙성 위스키를 판다」 — 아직 결과가 없고 마감 AGED3_TODO_MONTHS개월 안이며, 3년 넘은 자사 몰트 · 그레인 통(플래그십 예비 · 아는 오염 통 빼고)이 있는데
 * 3년 이상 표기 위스키 제품이 목록에 없으면 통 수와 남은 달. 판정(`progress.ts midGoalMet`)은 그대로다 — 화면만
 */
export function aged3Todo(s: GameState): { casks: number; left: number } | null {
  if (!s.scenario || campaignWon(s)) return null;
  const goal = midGoalsOf(s).find((g) => g.id === 'aged3_sold');
  if (!goal || (s.progress.midGoals ?? []).some((g) => g.id === 'aged3_sold')) return null;
  const left = goal.byMonth - s.month;
  if (left <= 0 || left > AGED3_TODO_MONTHS) return null;
  if (s.commerce.products.some((p) => WHISKY_CATS.has(p.category) && (p.ageYears ?? 0) >= 3)) return null;
  const reserve = reserveCaskIds(s);
  const casks = s.inventory.casks.filter((c) => c.contents && !c.owner && !c.contaminationKnown && !reserve.has(c.id) && (c.contents.kind === 'malt' || c.contents.kind === 'grain') && c.contents.oakMonths >= AGED3_OAK_MONTHS).length;
  return casks > 0 ? { casks, left } : null;
}

/**
 * [결정 #448] 피니싱을 한 번도 안 했으면 한 번 권한다(prod-finishing.md §3.3 — 11차 오너 「피니싱은 어떻게 쓰는지 모르겠다」 · 피니싱 0번).
 * 피니싱이 열렸고(`action:transferCask`, y5_finish 60개월) · 지금 피니싱 중인 통이 없고 · 피니시 표기 제품이 없고 · 몰트 위스키 제품이 있고 ·
 * 옮길 만한 통(3년↑ 자기 몰트 통, 아는 오염 · 플래그십 예비 제외)이 있을 때. 줄의 「닫기」로 닫으면 이 판에서 다시 뜨지 않는다(`closable`)
 */
export function finishTry(s: GameState): { casks: number } | null {
  if (!s.scenario || campaignWon(s) || isLocked(s, 'action:transferCask')) return null;
  if (s.inventory.casks.some((c) => c.contents && finishOf(c.contents)) || s.inventory.lots.some((l) => finishCount(l) > 0) || s.commerce.products.some((p) => p.finish)) return null; // 탱크로 뺀 피니싱 원액도 「해 봤다」(PROD 의견)
  if (!s.commerce.products.some((p) => p.category === 'whisky')) return null;
  const reserve = reserveCaskIds(s);
  const casks = s.inventory.casks.filter((c) => c.contents && !c.owner && !c.contaminationKnown && !reserve.has(c.id) && c.contents.kind === 'malt' && c.contents.oakMonths >= AGED3_OAK_MONTHS).length;
  return casks > 0 ? { casks } : null;
}

/**
 * 이번 달 할 일 — 급한 순서. 시나리오 게임(MVP) 증류소 탭에 보인다. 규칙이 아니라 놓치기 쉬운 신호를 모은 안내다
 * (현금 위기는 화면 맨 위 경고가 따로 맡는다 — 여기서는 대출 거치 종료만)
 */
/**
 * 지금 병입할 수 있는 원액 — 할 일 '위스키 재고'(A7)와 '품절'(P-ARCH-66)이 **같은 셈**을 쓴다(PROD 요청 — 두 줄의 통 수가 달라 보이면 안 된다).
 * 위스키: 숙성 기준(지역 최소 개월)을 채운 자사·고객 소유 아닌 몰트·그레인 통, 플래그십 예비는 따로 센다 · 소주: 탱크 소주 L
 */
export function bottleableNow(s: GameState): { ready: number; readyReserved: number; tankSojuL: number } {
  const min = whiskyMinMonths(regionOf(s).whisky);
  const reserved = reserveCaskIds(s);
  const ripe = s.inventory.casks.filter((c) => c.contents && !c.owner && (c.contents.kind === 'malt' || c.contents.kind === 'grain') && c.contents.oakMonths >= min);
  const ready = ripe.filter((c) => !reserved.has(c.id)).length;
  const tankSojuL = s.inventory.lots.filter((l) => l.kind === 'soju').reduce((t, l) => t + l.volumeL, 0);
  return { ready, readyReserved: ripe.length - ready, tankSojuL };
}

/**
 * 피니싱이 너무 길어진 통 (#345 ② GAP-PROD-4) — 마지막 통 구간(`finishOf`)이 경고 문턱(`FINISH.longWarnMonths` — [결정 #448] 12개월, 권장 상한 6개월과 따로)을 넘은, 고객 소유가 아닌 통.
 * 숙성 개월 · 통 종류만 읽는다(원액 맛 · 품질을 읽지 않음 — 넘었다고 반드시 나빠지는 것이 아니라 "시즈닝 향이 덮을 수 있다"는 안내)
 */
export function finishOverdue(s: GameState): { id: string; months: number; label: string }[] {
  const hi = FINISH.longWarnMonths;
  return s.inventory.casks.flatMap((c) => {
    const f = c.contents && !c.owner ? finishOf(c.contents) : null;
    return f && f.months > hi ? [{ id: c.id, months: f.months, label: finishLabel(f.typeId) }] : [];
  });
}

/** [결정 #411] T1-b — 이 이상이면 알린다(12년 예상 탄닌 감점) `[튜닝 — 단계 T]` */
export const RESERVE_TANNIN_WARN = 10;
/** [결정 #411] 목재 이 개월까지만 — 새 셰리 벗은 약 48개월에 탄닌 상한을 넘어 그 뒤에는 손쓸 수 있는 것이 거의 없다(9차 arch.md 「159개월」 ③) */
export const RESERVE_TANNIN_UNTIL = 48;
/**
 * [결정 #411] 12년 후보(플래그십 예비 — 통 표 「◆ 플래그십 예비」) 통 가운데 목재 48개월 이하 · 12년 감점 어림이 10 이상인 통 — 감점 큰 순.
 * 값은 통 표와 같은 PROD `tanninOutlook`(활성도 · 칸 · 달만 읽는다 — 숨김 값 없음). 옮긴 원액(앞 통 활성도를 모름)은 뺀다. 없으면 null
 */
export function reserveTanninNote(s: GameState): { ids: string[]; lo: number; hi: number } | null {
  if (!s.scenario || campaignWon(s)) return null;
  const reserve = reserveCaskIds(s);
  const hits = s.inventory.casks
    .filter((c) => reserve.has(c.id) && c.contents && c.contents.oakMonths <= RESERVE_TANNIN_UNTIL)
    .map((c) => ({ id: c.id, o: tanninOutlook(s, c) }))
    .filter((x): x is { id: string; o: NonNullable<typeof x.o> } => !!x.o && !x.o.moved && x.o.penalty >= RESERVE_TANNIN_WARN)
    .sort((a, b) => b.o.penalty - a.o.penalty || a.id.localeCompare(b.id));
  if (!hits.length) return null;
  const pen = hits.map((x) => Math.round(x.o.penalty));
  return { ids: hits.map((x) => x.id), lo: Math.min(...pen), hi: Math.max(...pen) };
}

/**
 * U1(10차 70개월 — 오너가 34개월에 맡겼는데 36개월 동안 맛볼 통이 0이었다) — 「숙성 점검」이 지금 맛볼 수 있는 통 수와, 0이면 첫 통이 기준(목재 7년)에 닿기까지 남은 개월.
 * 지금 수는 `staffTasks.ts agingCheckPicks` 그대로, 기다릴 개월은 같은 거름의 나무 통 가운데 가장 긴 목재로 센다. 기준에 닿을 나무 통이 없으면 `wait` null. 공개 정보(목재 개월 · 통 종류)만 읽는다
 */
export function agingCheckReach(s: GameState): { now: number; wait: number | null } {
  const min = TASK_VALUES.agingCheck.minOakMonths;
  // 지금 맛볼 통은 일이 실제로 고르는 함수 그대로(옹기로 옮긴 84개월↑ 원액도 맛본다 — MGT 확인). 기다릴 개월만 나무 통으로 센다(나무 밖에서는 목재 개월이 늘지 않는다)
  const now = agingCheckPicks(s, Number.MAX_SAFE_INTEGER).length;
  if (now > 0) return { now, wait: 0 };
  const pool = s.inventory.casks.filter((c) => c.contents && !c.owner && !c.handfill && !c.contaminationKnown && vesselMaterial(c) === 'wood');
  const oldest = pool.reduce((m, c) => Math.max(m, c.contents!.oakMonths), -1);
  return { now: 0, wait: oldest < 0 ? null : min - oldest };
}

/** U1 — 「숙성 점검」을 맡았는데 맛볼 통이 0인 디스틸러(이름). 없으면 null */
export function agingCheckIdle(s: GameState): { names: string[]; wait: number | null } | null {
  if (!s.scenario || rulesVersionOf(s) === 'legacy-v15') return null;
  const on = s.hr.staff.filter((x) => onTask(x, 'aging_check'));
  if (!on.length) return null;
  const r = agingCheckReach(s);
  return r.now > 0 ? null : { names: on.map((x) => x.name), wait: r.wait };
}

/**
 * [결정 #425] 빈 옹기가 논 개월 — PROD `inventory.onggiIdleSince`(빈 옹기가 있는데 「소주 → 옹기」 자동 통입이 꺼진 상태가 시작된 달, 틱이 적고 지운다).
 * 3개월(`ONGGI_IDLE_NOTE_MONTHS`) 미만 · 기록 없음 · 옛 판 · 켜져 있으면 null. 결산 메모는 3개월째와 그 뒤 12개월마다지만, 할 일은 풀릴 때까지 매달 보인다
 */
export function onggiIdle(s: GameState): { jars: number; months: number } | null {
  const since = s.inventory.onggiIdleSince;
  if (since == null || rulesVersionOf(s) === 'legacy-v15' || onggiAutoFillOn(s)) return null;
  const months = s.month - since;
  const jars = s.inventory.casks.filter((c) => !c.contents && !c.owner && vesselMaterial(c) === 'onggi').length;
  return jars > 0 && months >= ONGGI_IDLE_NOTE_MONTHS ? { jars, months } : null;
}

/** [결정 #535] 손 통입 「통입 대기」 할 일이 세는 탱크 로트의 최소 양(L) — 오너 시험 판 「원액이 각각 300L 이상이면 그때 경고」. 화면 문턱만(sim 무관) */
export const TANK_WAIT_MIN_LOT_L = 300;

export function monthTodos(s: GameState): Todo[] {
  const out: Todo[] = [];
  // 새로 열린 기능(#215)은 할 일에서 뺐다 — [결정 #416] 증류소 탭 맨 위 「새로 열림」 띠(NewChoicesBanner · newChoices.ts)가 한 곳에서 알린다(PM 2026-11-25: 겹침 정리)
  // 남은 플래그십 후보가 적다 (#261) — 옛 판: 후보 집합이 닫힌 뒤(목표까지 남은 달 < 플래그십 숙성)에만. 새 캠페인(v16, F4): 판 끝이 없으니 후보(목재 108개월↑, 안내 지평) 수만 본다. 0통은 증류소 탭 KPI가 빨갛게 말한다
  const legacyRules = rulesVersionOf(s) === 'legacy-v15';
  if (s.scenario && !campaignWon(s) && (!legacyRules || s.scenario.goal.months - s.month < campaignMinOakMonths(s))) {
    const n = flagshipCandidates(s).length;
    const why = legacyRules ? '하나라도 남겨야 15년 안에 플래그십을 낸다' : '하나라도 남겨야 승리 출고(12년 싱글 몰트 첫 판매)를 할 수 있다';
    if (n > 0 && n <= FLAGSHIP_LOW) out.push({ id: 'flagship-low', level: 'danger', text: `남은 12년 플래그십 후보 ${n}통 — ${why}. 예비 ${reserveCaskIds(s).size}통 — 남길 통을 "플래그십 예비"로 묶으세요(자동 기능이 쓰지 않는다)`, action: '숙성고', target: { anchor: 'mvp-warehouse' } });
  }
  // 12년 승리 준비 (6차 판 arch.md ① — `[제안 P-ARCH-61]` (b)): 적격 통이 생긴 뒤 승리 전까지 늘 남는다. 이미 병입했으면 "다음 판매가 승리"
  const win12 = flagshipReady(s);
  if (win12?.bottled) out.push({ id: 'flagship-ready', level: 'info', text: `12년 싱글 몰트 「${win12.bottled.name}」 ${win12.bottled.stock.toLocaleString()}병 병입 완료 — 한 병이라도 팔리면 캠페인 승리(가격·판매 채널을 확인)`, action: '판매', target: { tab: 'sales' } });
  else if (win12 && win12.casks.length) out.push({ id: 'flagship-ready', level: 'warn', text: `12년 적격 통 ${win12.casks.length}개${win12.reserved ? `(플래그십 예비 ${win12.reserved}통 포함 — 예비는 이 병입을 위해 남긴 통이다)` : ''} — 이 통들로 싱글 몰트를 병입해 팔면 캠페인 승리(기한 없음 · 적격이 아닌 원액을 섞으면 적격이 깨진다)`, action: '블렌딩·병입', target: { tab: 'bottling' } });
  const min = whiskyMinMonths(regionOf(s).whisky); // 병입·표기와 같은 식 (blending.ts)
  // IB 캐스크 입찰 (10년 차 해금, #224) — 제안은 2개월 뒤 사라지고 원액 B2B 탭에만 보여서 할 일에 올린다
  if (s.scenario && s.b2b.caskBids.length) {
    const b = [...s.b2b.caskBids].sort((x, y) => x.expiresMonth - y.expiresMonth)[0]!;
    const c = s.inventory.casks.find((x) => x.id === b.caskId)?.contents;
    const more = s.b2b.caskBids.length > 1 ? ` 외 ${s.b2b.caskBids.length - 1}건` : '';
    out.push({ id: 'cask-bid', level: 'warn', text: `IB 입찰 제안 — ${b.buyerName}에서 통 ${b.caskId}${c ? `(숙성 ${Math.floor(c.oakMonths / 12)}년 ${c.oakMonths % 12}개월)` : ''}를 ${fmtWon(b.price)}에 사겠다고 한다${more} — ${b.expiresMonth - s.month <= 0 ? '이번 달까지' : '다음 달까지'} 답(안 하면 사라진다). 병입해 팔 때보다 싸다 — 다 못 팔 통이면 팔고, 12년 플래그십 후보면 남긴다`, action: '원액 B2B', target: { tab: 'b2b' }, ...(b.expiresMonth - s.month <= 0 ? { pin: true as const } : {}) });
  }
  // 수출이 국내 재고를 먼저 가져갔다 (#257, 후반 확인 판 오너: 「더 퍼스트」 국내 품절을 몰랐다)
  if (s.scenario) {
    const short = exportShortfalls(s.history.reports.at(-1));
    if (short.length) {
      const unmet = short.reduce((t, x) => t + x.unmet, 0);
      out.push({ id: 'export-starve', level: 'warn', text: `수출이 국내 재고를 먼저 가져갔다 — 지난달 국내 ${unmet.toLocaleString()}병 품절(「${short[0]!.name}」${short.length > 1 ? ` 외 ${short.length - 1}개` : ''}). 국내 판매만 인지도를 키운다 — 재고를 늘리거나, 수출가 배수를 약 0.9 아래로 낮추거나, 그 제품을 「수출 안 함」(#266)으로 두면 국내가 먼저 채워진다`, action: '판매', target: { tab: 'sales' } });
    }
  }
  // [결정 #537] 「원액 수지」 — 자동 납품이 통에서 가져가는 몰트 > 지난 6달 실제 통입이고 바닥까지 24개월 이하, 또는 이미 마른 판(MKT `spiritBudget.ts`).
  // 오너 최종 시험 1판: 5년 차부터 사용 > 유입이었는데 첫 경고(통 다툼 · 못 채움)는 59 · 68개월이었다. 등급은 spiritBudget이 정한다(바닥 12개월 이하 · 통이 사용 3개월치 미만 · 예비 수 이하면 warn)
  {
    const mb = maltBudget(s, knownState(s));
    if (mb) out.push({ id: 'malt-budget', level: mb.level, text: maltBudgetText(mb), action: '판매 · 자동 납품', target: { tab: 'sales' } });
  }
  // [결정 #399 · #386 ④] 자동 납품이 연달아 못 채운 제품(PROD `autoRestockStarvedMonths` — 결산 메모로 센다) — 띠 정책 · 통 범위가 막았으면 그 사유(`autoRestockShortReason`).
  // 아래 「채울 원액이 없다」(이번 달 한 번)보다 앞서 보이고, 같은 제품은 아래 줄에서 뺀다
  const starved = s.scenario ? s.commerce.products.map((p) => ({ p, n: autoRestockStarvedMonths(s, p) })).filter((x) => x.n >= AUTO_RESTOCK_STARVED_WARN).sort((a, b) => b.n - a.n || a.p.id.localeCompare(b.p.id)) : [];
  if (starved.length) {
    const { p, n } = starved[0]!;
    const why = autoRestockShortReason(s, p);
    const byPolicy = !!why && why.includes('띠는');
    const go = autoRestockRemedyTarget(s, p); // [P1 점검 · ARCH] 소주 용기 → 통입 칸 · 탱크 소주 · 뉴본 → 생산 지시(처방과 같은 곳)
    out.push({ id: 'restock-starved', level: 'warn', text: `「${p.name}」 자동 납품이 ${n}달째 못 채웠다${why ? ` — ${why}` : ''}. ${autoRestockRemedy(s, p)}${starved.length > 1 ? ` · 외 ${starved.length - 1}개 제품` : ''}`, action: go ? go.action : byPolicy ? '숙성고 띠 정책' : '판매', target: go ? { anchor: go.anchor } : byPolicy ? { anchor: 'mvp-warehouse' } : { tab: 'sales' } });
  }
  const starvedIds = new Set(starved.map((x) => x.p.id));
  // [결정 #452] 자동 납품 통 다툼 메모(PROD `autoRestockContestMonths` — 결산 메모로 센다)가 3달 이어지면 할 일로 한 번 올린다 — 메모는 그 뒤 접힌다.
  // 메모는 결산 기준이고 할 일은 지금 상태 기준이라, 이번 달 다툼이 풀렸으면(`autoRestockContest` null) 띄우지 않는다. 닫으면 같은 두 제품의 다툼은 다시 뜨지 않는다(다른 짝은 뜬다)
  if (s.scenario) {
    const contests = s.commerce.products.map((p) => ({ p, n: autoRestockContestMonths(s, p) })).filter((x) => x.n >= AUTO_RESTOCK_CONTEST_FOLD)
      .map((x) => ({ ...x, c: autoRestockContest(s, x.p) })).filter((x): x is typeof x & { c: NonNullable<typeof x.c> } => !!x.c)
      .sort((a, b) => b.n - a.n || a.p.id.localeCompare(b.p.id));
    if (contests.length) {
      const { p, n, c } = contests[0]!;
      out.push({ id: `restock-contest:${p.id}:${c.rival.id}`, level: 'warn', closable: true, text: `「${p.name}」 자동 납품이 ${n}달째 「${c.rival.name}」 몫 어린 통을 가져간다 — 「${c.rival.name}」(${Math.floor(c.rivalFloor / 12)}년 이상 통)은 통이 모자라 못 채우는 중. 고르기: ${autoRestockContestChoices(s, p, c)}${contests.length > 1 ? ` · 외 ${contests.length - 1}개 제품` : ''}`, action: '판매', target: { tab: 'sales' } });
    }
  }
  // 자동 납품이 원액을 못 찾는 제품 (#243, 5차 판: 「안성 소주」가 탱크를 다 써 「옹기소주」가 못 채워졌는데 이유를 몰랐다)
  if (s.scenario) {
    const short = s.commerce.products.filter((p) => !starvedIds.has(p.id) && p.autoRestock && autoRestockSupported(p) && p.stockBottles < productMonthlyPace(s, p) && !autoRestockSources(s, p).length);
    if (short.length) {
      const p = short[0]!;
      const recNames = (p.recipeIds ?? []).map((id) => s.production.recipes.find((r) => r.id === id)?.name ?? id);
      const whisky = WHISKY_CATS.has(p.category);
      const guarded = whisky ? guardedFlagshipCasks(s, p) : 0;
      const why = whisky ? `${p.ageYears ? `${p.ageYears}년 이상` : '위스키 숙성 기간을 채운'} 같은 피니시 통이 없다${guarded ? ` (플래그십 후보 ${guarded}통은 자동 납품이 쓰지 않게 보호 중 — 직접 병입하면 쓸 수 있다)` : ''}` : recNames.length ? `같은 레시피(${recNames.join(', ')}) 탱크 원액이 없다 — 그 레시피를 생산 지시에 넣거나 늘리세요` : '탱크에 같은 주종 원액이 없다 — 생산 지시를 늘리세요';
      out.push({ id: 'restock-short', level: 'warn', text: `자동 납품 — 「${p.name}」 채울 원액이 없다(재고 ${p.stockBottles.toLocaleString()}병) — ${why}${short.length > 1 ? ` · 외 ${short.length - 1}개 제품` : ''}`, action: whisky ? '통입·병입' : '생산 지시로', target: whisky ? { tab: 'bottling' } : { anchor: 'mvp-orders' } });
    }
  }
  // #345 ② 피니싱이 너무 길어진 통([결정 #448] 12개월 넘음) — 병입하거나 계속 둘지. 피니싱은 한 번만이라 다른 통으로 다시 옮길 수 없다(FINISH.maxFinishes)
  const overdue = finishOverdue(s);
  if (overdue.length) {
    const o = overdue[0]!;
    out.push({ id: 'finish-long', level: 'warn', text: `피니싱 ${overdue.length}통이 ${FINISH.longWarnMonths}개월을 넘었다(권장 ${FINISH.recommendedMonths[0]} ~ ${FINISH.recommendedMonths[1]}개월) — ${o.id} ${o.label} ${o.months}개월째${overdue.length > 1 ? ` 외 ${overdue.length - 1}통` : ''}. 오래 두면 시즈닝 향이 원래 성격을 덮어 품질이 내려갈 수 있다 — 샘플을 다시 떠 보고 병입할지 정하라(피니싱은 한 번만이라 다른 통으로 옮길 수 없다)`, action: '숙성 중인 캐스크', target: { anchor: 'mvp-warehouse' } });
  }
  // 핸드필 존 (#233) — 지었는데 지정한 통이 없다(처음, 또는 통이 비어 풀림). 숙성 중인 캐스크 칸이 접혀 있어 놓치기 쉽다
  // [결정 #454] 자동 지정이 켜져 있고 고를 통이 있으면 띄우지 않는다(다음 진행 첫머리에 고른다 — 그 사이 잠깐 비는 것뿐). 꺼져 있으면 이 줄에서 바로 켠다(「알림 자리에서 바로」)
  const handfillAutoOn = !!s.inventory.handfillAuto?.on;
  if (s.scenario && hasHandfillZone(s) && !handfillCask(s) && !(handfillAutoOn && autoPickHandfill(s)) && s.production.equipment.some((e) => EQUIPMENT[e.catalogId]?.kind === 'visitor' && e.readyMonth <= s.month)) {
    // 6차 판(PROD prod.md ⑥): 142개월에 통이 빈 뒤 16개월 미지정 — 빈 지 몇 달째인지와 그 전 매출을 붙여 같은 warn 사이에서 덜 묻히게
    const idle = handfillIdle(s);
    out.push({ id: 'handfill', level: 'warn', text: `핸드필 존에 통이 없다${idle ? ` — 핸드필 판매가 멈춘 지 ${idle.months}개월째${idle.monthly ? `(그 전 월 약 ${fmtWon(idle.monthly)} — 그만큼 놓치는 중)` : ''}` : ''} — 숙성 중인 캐스크 칸에서 핸드필 전용 통을 고르면 방문객이 매달 500ml씩 담아 간다(병입 권장가의 약 2배)${handfillAutoOn ? ' · 자동 지정이 켜져 있지만 지금 고를 통이 없다(같은 주종 · 같은 숙성 띠 — 생기면 다음 진행 때 고른다)' : ''}`, action: '통 고르기', target: { anchor: 'mvp-warehouse' },
      ...(handfillAutoOn ? {} : { quick: { label: '자동 지정 켜기', action: { type: 'setHandfillAuto', on: true }, done: '핸드필 자동 지정을 켰다 — 통이 비면 같은 주종 · 같은 숙성 띠의 다음 통을 저절로 고른다(핸드필 칸에서 끌 수 있다)' } }) });
  }
  // 핵심 전문가를 아직 고르지 않았다 (MGT #610 남은 점 — 할 일에서 직원 탭 카드로 잇는 안내). 해금 소식(stage 할 일)이 내려간 뒤 SPECIALIST_TODO_MONTHS개월 — 안 고르는 것도 선택이라 끝없이 띄우지는 않는다.
  // 7차 판(오너 "못봤다"): 해금 소식 3턴을 0·0·10초에 넘겼고, 그 뒤 9개월 info는 다른 할 일 아래에 묻혔다 → warn으로 올리고 기간을 늘린다(화면만)
  {
    const opened = stagesOf(s).find((x) => x.id === SPECIALIST_STAGE)?.month;
    if (opened != null && s.month - opened >= 3 && s.month - opened < 3 + SPECIALIST_TODO_MONTHS && specialistOffers(s)) out.push({ id: 'specialist', level: 'warn', text: '핵심 전문가를 아직 고르지 않았다 — 직원 탭 카드에서 숙성고 매니저 · 마스터 블렌더 · 영업 중 한 사람(한 번만 · 안 골라도 된다)', action: '직원', target: { tab: 'staff' } });
  }
  // 비지터 센터가 없다 — 3차 MVP 판은 설비가 접힌 칸 안에 있어 "못 찾았다"(오너). 첫해 가장 큰 수입원(월 약 700만, 사람형 봇 실험)이라 할 일에 올린다
  const visitor = EQUIPMENT.visitor_basic;
  if (s.scenario && visitor && !isLocked(s, 'facility:visitor_basic') && !s.production.equipment.some((e) => EQUIPMENT[e.catalogId]?.kind === 'visitor')) {
    out.push({ id: 'visitor', level: s.month < 24 ? 'warn' : 'info', text: `비지터 센터(베이직 투어)가 없다 — ${fmtWon(visitor.cost)}, ${'leadMonths' in visitor ? visitor.leadMonths : 4}개월 뒤 문을 열면 관광 수입 월 약 600만~800만(유지비 월 ${fmtWon(visitor.maintenance)}). 첫해 소주보다 큰 수입원이다`, action: '설비에서 짓기', target: { anchor: 'mvp-equipment' } });
  }
  // 몰트 생산이 멈춰 있다 (#203 — 3차 판 "잠깐 멈추려다 다시 켜는 걸 잊었다"). 생산 지시 칸의 빨간 경고(#185)와 같은 조건·같은 말
  if (s.scenario && s.month > 0) {
    const v = productionValue(s);
    if (v.perBatch.length && v.whiskyBottlesPerYear === 0) {
      const n = maltStoppedMonths(s);
      const never = n >= s.history.reports.length; // 한 번도 만든 적이 없다 (새 판의 기본 생산 지시는 몰트 0) — "멈췄다"가 아니다
      const head = never ? '몰트 생산 지시가 없다 — 위스키가 될 원액을 아직 만들지 않았다' : `몰트 생산이 멈춰 있다 — ${n > 0 ? `${n}개월째` : '이번 달부터'}`;
      out.push({ id: 'malt-stopped', level: 'warn', text: `${head}. ${Math.ceil(v.minMonths / 12)}년 뒤부터 새로 팔 위스키가 없다 (${never ? '몰트 1배치 생산비는' : '생산을 멈춰 아끼는 돈은 몰트 1배치당'} 월 ${fmtWon(v.perBatch[0]!.costPerMonth)}뿐)`, action: '생산 지시로', target: { anchor: 'mvp-orders' } });
    }
  }
  // 결품 — 이번 달 수요보다 재고가 적어 다음 턴에 바닥난다 / 이미 품절 (2026-11-09 오너 요청: 다음 턴 재고 0 예정이면 미리 알려 달라)
  const sOut = stockoutSoon(s);
  if (sOut.soon.length || sOut.empty.length) {
    // [통합 목록 S3 2차] 묶음마다 이름 하나 + 「외 n개」 — 「병입할 통 n개」(어느 제품에 맞는지 모르는 수) 대신 제품마다 「약 n병」(PROD restockableNow)
    const one = (xs: StockoutGroup[]) => `「${xs[0]!.name}」${xs[0]!.bottles != null ? ` 약 ${xs[0]!.bottles.toLocaleString()}병` : ''}${xs.length > 1 ? ` 외 ${xs.length - 1}개` : ''}`;
    const g = stockoutGroups(s, sOut.empty);
    const canFill = g.fill.length + g.byHand.length > 0;
    const groups = [
      g.fill.length ? `지금 채울 수 있다: ${one(g.fill)}` : '',
      g.byHand.length ? `손 보충만 된다(자동 납품의 통 범위 밖): ${one(g.byHand)}` : '',
      g.none.length ? `맞는 원액이 없다: ${one(g.none)}(생산 지시를 늘리거나 숙성을 기다린다)` : '',
      g.other.length ? `직접 블렌딩 · 병입: ${one(g.other)}` : '',
    ].filter(Boolean);
    const parts = [
      sOut.soon.length ? `다음 달 결품 예상 「${sOut.soon[0]!.name}」${sOut.soon.length > 1 ? ` 외 ${sOut.soon.length - 1}개` : ''}(재고 ${sOut.soon[0]!.stock.toLocaleString()}병 < 수요 약 ${sOut.soon[0]!.demand.toLocaleString()}병)` : '',
      sOut.empty.length ? `품절 ${sOut.empty.length}종 — ${groups.join(' · ')}` : '',
    ].filter(Boolean);
    // 등급: 곧 품절이 있거나 지금 채울 수 있는 품절이 있으면 warn([제안 P-ARCH-66] — 7차 끝: 전 제품 품절이 info로 가장 약하게 보였는데 채울 원액이 있었다).
    // 맞는 원액이 없는 품절뿐이면 info — 후반의 상시 상태(40시드: 달의 96%)이고 지금 병입 탭에서 할 일이 없다 → 생산 지시로 보낸다
    const act = sOut.soon.length || canFill;
    out.push({ id: 'stockout', level: act ? 'warn' : 'info', text: `${parts.join(' · ')}${act ? ' — 병입하거나 [기존 제품 재고 보충]으로 채운다' : ''}`, ...(act ? { action: '블렌딩·병입', target: { tab: 'bottling' } } : { action: '생산 지시', target: { anchor: 'mvp-orders' } }) });
  }
  // 대출 거치가 3개월 안에 끝나 납부가 뛴다
  const jump = paymentJump(loanSchedule(s, 4));
  if (jump) out.push({ id: 'loan-jump', level: 'warn', text: `${jump.month - s.month === 0 ? '이번 달' : `${jump.month - s.month}개월 뒤`} 대출 거치가 끝나 월 납부가 ${fmtWon(jump.from)} → ${fmtWon(jump.to)}로 뛴다`, action: '대출 보기', target: { tab: 'finance' } });
  // 대형 유통 납품 미달 ([결정 #334] · MKT [제안 P-MKT-42] ⓑ-2 — 6차 판: "납품 부족 n병 — 위약금"이 118~129개월 결산 메모에만 쌓이다 3건 파기).
  // 파기 기준은 MKT `retailBreakRemaining`(누적 미납이 두 달치) 한 함수. 한 달을 더 통째로 못 채우면 깨지는 계약이 있으면 danger.
  // 파기 불이익은 "계약이 끝남"뿐이다(신뢰 하락 같은 추가 효과 없음 — MKT #719 지적, 파기 불이익 규칙 P-MKT-43 ③은 오너 결정 전) → 문구를 사실대로
  {
    const short = s.commerce.retailContracts.filter((c) => c.shortfall > 0);
    if (short.length) {
      // MKT 확인(#719 a): 못 채울 계약은 해지가 파기보다 비쌀 수 있다(7차: 가온마트 해지 3,840만 대 파기까지 2,130만) → 두 값을 나란히, 더 싼 쪽을 고르게.
      // 파기까지 위약금 ≈ 남은 미납(파기까지 병) × 병당 — 파기 달에는 그 달 미납 전부를 물어 실제는 조금 더 클 수 있다 [추정]
      const lines = short.map((c) => `「${c.partner}」 누적 미납 ${c.shortfall.toLocaleString()}병 — ${retailBreakRemaining(c).toLocaleString()}병 더 못 채우면 파기(월 ${c.bottlesPerMonth.toLocaleString()}병 · 남은 ${Math.max(0, c.termMonths - c.monthsDone)}개월 · 파기까지 위약금 약 ${fmtWon(retailBreakRemaining(c) * c.penaltyPerBottle)} · 지금 해지하면 ${fmtWon(retailCancellationCost(c))})`);
      const critical = short.some((c) => retailBreakRemaining(c) <= c.bottlesPerMonth);
      out.push({ id: 'retail-short', level: critical ? 'danger' : 'warn', text: `납품 미달 — ${lines.join(' · ')}. 파기되면 계약이 끝나 남은 달의 납품 매출을 잃는다(이미 낸 위약금은 그대로) — 그 범주 재고(병입)를 늘리고, 늘릴 수 없다면 해지와 파기 중 더 싼 쪽을 고른다`, action: '납품 계약', target: { tab: 'b2b' } });
    }
  }
  // 줄인 생산 되돌리기 (PROD #725 productionCutback · P-PROD-61 — 7차 판 오너 "재고 쌓여서 생산 줄이고 그대로 깜빡했다": 62개월에 절반으로 줄인 채 155개월까지,
  // 현금 13억 · 위스키 전 품절). 조건은 PROD CUTBACK_HINT(줄인 지 3개월↑ · 현금 고정비 6개월 치↑ · 되돌리면 위스키가 는다), 재고 바닥이면 danger. 생산 탭 CutbackLine과 같은 값
  if (s.scenario) {
    const c = productionCutback(s, monthlyFixedCost(s));
    if (c && c.monthsSince >= CUTBACK_HINT.monthsSince && c.cashMonths != null && c.cashMonths >= CUTBACK_HINT.cashMonths && c.extraWhiskyBottlesPerYear > 0) {
      const stock = c.whiskyStock <= 0 ? '위스키 재고 0병' : c.whiskyMonths == null ? `위스키 재고 ${c.whiskyStock.toLocaleString()}병` : `위스키 재고 ${c.whiskyMonths.toFixed(1)}개월 치`;
      out.push({ id: 'cutback', level: c.stockLow ? 'danger' : 'warn', text: `몰트·그레인을 줄인 지 ${c.monthsSince}개월 — 지금 월 ${c.current}배치(줄이기 전 ${c.before}배치) · 현금은 고정비 ${Math.floor(c.cashMonths)}개월 치 · ${stock}${c.soldOut ? ` · 위스키 품절 ${c.soldOut}종` : ''}. 되돌리면 생산비 +${fmtWon(c.extraCostPerMonth)}/월 → 해마다 위스키 약 +${c.extraWhiskyBottlesPerYear.toLocaleString()}병`, action: '생산 지시', target: { anchor: 'mvp-orders' } });
    }
  }
  // A1(PROD 화면 메모, ARCH alerts): 지난달 지시한 배치를 다 못 만들었다 — 지금은 대시보드 결산 메모에만 있어 놓친다. 원인 문구는 생산 단계가 쓴 그대로(원재료·증류기·발효조·취수 허가)
  const lastRep = s.history.reports.at(-1);
  const shortNotes = (lastRep?.notes ?? []).filter((n) => /배치 생산 못 함|취수 허가량|증류기가 준비되지 않아/.test(n));
  if (shortNotes.length) out.push({ id: 'batch-short', level: 'warn', text: `지난달 생산 지시를 다 못 만들었다 — ${shortNotes.slice(0, 2).join(' · ')}${shortNotes.length > 2 ? ` 외 ${shortNotes.length - 2}건` : ''}`, action: '생산 지시', target: { anchor: 'mvp-orders' } });
  // [결정 #385] 놀고 있는 현금 · 설비 — 9차 판: 8년 차 뒤 설비 · 통 구매 0, 현금 10.7 → 20.3억, VIP 라운지를 "존재를 인지하지도 못했다".
  // 현금이 고정비 IDLE_CASH_MONTHS개월 치를 넘고 현금 경고가 없을 때, 지금 쓸 수 있는 곳을 계산값과 함께 한 줄(info — 권하는 것이지 급한 일이 아니다)
  if (s.scenario && !cashAlert(s)) {
    const fixed = monthlyFixedCost(s);
    if (fixed > 0 && s.finance.cash >= fixed * IDLE_CASH_MONTHS) {
      const where: string[] = [];
      const cap = capacityReport(s);
      const runs = cap.stills.reduce((t, x) => ({ used: t.used + x.used, cap: t.cap + x.cap }), { used: 0, cap: 0 });
      if (runs.cap - runs.used >= 3) where.push(`증류기 ${runs.used}/${runs.cap}회 — 생산 지시를 늘릴 자리(${s.commerce.products.some((p) => p.category === SOJU) ? '소주는 다음 달부터 · ' : ''}위스키는 빨라야 ${monthsText(whiskyMinMonths(regionOf(s).whisky))} 뒤부터 판다)`); // [P-MGT-77] 소주는 숙성을 기다리지 않는다(11차 163: 지시 × 2 → 소주 24달 61,450 → 91,490병) · 위스키는 지역의 법정 최소 숙성(한국 1년)
      const vip = EQUIPMENT.visitor_vip;
      if (vip && !isLocked(s, `facility:${vip.id}`) && !s.production.equipment.some((e) => e.catalogId === vip.id)) where.push(`${vip.nameKo.replace(/^비지터 센터 — /, '')}(${fmtWon(vip.cost)} · 월 유지 ${fmtWon(vip.maintenance ?? 0)} — 방문객 매출 · 평판)`);
      const free = Math.max(0, warehouseCapacity(s) - slotsUsed(s) - pendingOrderSlots(s)); // [마 ③] 숙성고 공간 카드와 같은 셈(도착 예정 통 자리 뺌)
      if (free < 20) where.push(`숙성고 증설(남은 자리 ${free})`);
      const emptyOnggi = s.inventory.casks.filter((c) => !c.contents && vesselMaterial(c) === 'onggi').length;
      if (emptyOnggi >= 3) where.push(`빈 옹기 ${emptyOnggi}개(옹기소주)`);
      if (where.length) out.push({ id: 'idle-cash', level: 'info', text: `현금 ${fmtWon(s.finance.cash)} — 고정비 ${Math.floor(s.finance.cash / fixed)}개월 치가 놀고 있다. 쓸 수 있는 곳: ${where.join(' · ')}`, action: '설비', target: { anchor: 'mvp-equipment' } });
    }
  }
  // [결정 #365 고침] 아는 오염 통이 12년 후보에 섞였다 — 판정은 그대로 세지만(막지 않음) 병입하면 결점 향이 섞인다. 「경고를 꽤 잘 보이게」(오너) → 할 일 warn
  {
    // [결정 #382] 오염 원액이 섞인 통(아는 오염 통에서 옮긴 원액)도 같은 줄에 — 없으면 #365 문구 그대로
    const bad = flagshipCandidates(s).filter((c) => knownTainted(c) && !campaignWon(s));
    const spirit = bad.some(taintedSpirit);
    if (bad.length) out.push({ id: 'contam-cand', level: 'warn', text: `12년 후보 통 가운데 ${bad.length}통(${bad.slice(0, 3).map((c) => c.id).join(' · ')}${bad.length > 3 ? ' …' : ''})이 아는 오염 통${spirit ? '이거나 아는 오염 원액이 섞인 통' : ''}이다 — 후보로는 세지만, 병입하면 결점 향(곰팡내 등)이 섞여 품질이 깎인다`, action: '숙성 중인 캐스크', target: { anchor: 'mvp-warehouse' } });
  }
  // 재고 적체(9차 판 64개월 — 오크소주 · 뉴본 피티드가 20개월 치 넘게 쌓였는데 할 일에 신호가 없었다, PROD 제안 2026-11-24): 팔 재고가 판매의 `OVERHANG.months` 개월 치를 넘으면
  // 국내 수요가 깎인다(`retail.ts overhangFactor` · `overhangMonths`, 하한 `OVERHANG.floor` — 판매 셈과 같은 함수). 홈 「돈 흐름」의 재고 과잉(overstock)은 주종 묶음 금액이라 "수요가 준다"는 보이지 않는다.
  // 가장 많이 깎인 제품 하나 + "외 n개" 한 줄. 값은 재고 · 판매 추세(공개 정보)라 I2 누수가 아니다
  // [결정 #455] 안 팔리는 재고 — 재고가 있는데 UNSOLD_TODO_MONTHS달 연달아 0병(11차: 네 제품 1,885병이 5 ~ 11달 0병인데 할 일이 없었다). 닫기는 제품마다.
  // 같은 제품은 아래 재고 과잉 줄에서 뺀다(0병이면 재고 개월이 커서 거기도 걸린다 — 까닭은 이 줄이 더 많이 말한다)
  const unsold = unsoldStock(s);
  if (unsold.length) {
    const { p, months, reasons } = unsold[0]!;
    out.push({ id: `unsold:${p.id}`, level: 'warn', closable: true, text: `「${p.name}」 재고 ${p.stockBottles.toLocaleString()}병이 ${months}달째 한 병도 안 팔렸다${reasons.length ? ` — 까닭 후보: ${reasons.map((r, i) => `(${i + 1}) ${r}`).join(' ')}` : ' — 값 · 품질 · 같은 종류 제품을 판매 탭에서 견줘 보라'}${unsold.length > 1 ? ` · 외 ${unsold.length - 1}개 제품` : ''}`, action: '판매', target: { tab: 'sales' } });
  }
  const unsoldIds = new Set(unsold.map((x) => x.p.id));
  {
    const hit = s.commerce.products.filter((p) => !p.dutyFreeOnly && p.stockBottles > 0 && !unsoldIds.has(p.id)).map((p) => ({ p, f: overhangFactor(p, s.month), m: overhangMonths(p, s.month) ?? 0 })).filter((x) => x.f < 1).sort((a, b) => a.f - b.f || b.m - a.m || a.p.id.localeCompare(b.p.id)); // 하한(×0.6)에 여럿이면 더 많이 쌓인 제품
    if (hit.length) {
      const { p, f, m } = hit[0]!;
      out.push({ id: 'overhang', level: 'warn', text: `「${p.name}」 재고 ${m.toFixed(1)}개월 치 — 수요 ×${f.toFixed(2)}(팔 재고가 ${OVERHANG.months}개월 치를 넘게 쌓이면 줄어든다)${hit.length > 1 ? ` 외 ${hit.length - 1}개 제품` : ''} · 값을 내리거나 보충 · 병입을 멈춘다`, action: '판매', target: { tab: 'sales' } });
    }
  }
  // A4(PROD 화면 메모): 빈 통이 곧 바닥난다 — 계산은 PROD `economics.ts caskRunway`(이번 달 가능 배치 · 탱크 적체 먼저 · 자동 통입 올림 반영)를 그대로 쓴다.
  // 자동 통입 줄(AutoFill)과 숫자가 같다. 쿠퍼리지 납기 + 1개월 안에 바닥나면 지금 주문해야 늦지 않는다 · 이미 모자라면(0개월) warn
  {
    const rw = caskRunway(s);
    if (rw && rw.casksPerMonth > 0 && rw.months < rw.leadMonths + 1) {
      out.push({ id: 'casks-low', level: rw.months < 1 ? 'warn' : 'info', text: `${rw.months < 1 ? '빈 통이 모자란다' : `빈 통이 약 ${rw.months}개월 뒤 바닥난다`} — 몰트·그레인에 달마다 약 ${Math.ceil(rw.casksPerMonth)}통${rw.sojuWoodPerMonth != null && rw.sojuWoodPerMonth >= 0.05 ? ` + 소주 → 나무 통 약 ${rw.sojuWoodPerMonth.toFixed(1)}통` : ''}이 드는데 빈 통 ${rw.empty}개 + 주문 ${rw.onOrder}개${rw.tankCasks >= 1 ? `(탱크 적체 몫 약 ${Math.ceil(rw.tankCasks)}통 먼저)` : ''}. 쿠퍼리지 주문은 ${rw.leadMonths}개월 뒤 도착하니 지금 주문한다`, action: '통 사기', target: { anchor: 'mvp-space' } });
    }
  }
  // 탱크 몰트·그레인 통입 대기 — 통에 넣어야 숙성이 시작된다
  const tankLots = s.inventory.lots.filter((l) => (l.kind === 'malt' || l.kind === 'grain') && !l.sourced);
  const tankMalt = tankLots.reduce((t, l) => t + l.volumeL, 0);
  // 대기 개월 = 남은 원액이 만들어진 달(PROD `tankLotWaitMonths` — FIFO 어림, #704). 첫 배치 달(createdMonth)은 탱크 합치기(#166)가 계속 들고 있어
  // 매달 통입해도 끝자리가 남으면 판 처음부터 늘어났다(7차 판 중간: 그레인 527L "20개월째" → 실제 약 6개월). 6차 판(PROD prod.md ②): 5,071L가 info로 묻혀 숙성 중 통 102 → 43.
  // PROD 문턱: 3개월 이상 warn · 12개월 이상 danger(빈 통 유무와 무관) · 그 아래 info
  const waitOf = (lots: typeof tankLots) => {
    const waits = lots.map((l) => ({ l, m: tankLotWaitMonths(s, l) }));
    const m = waits.length ? Math.max(...waits.map((x) => x.m)) : 0;
    const level: Todo['level'] = m >= 12 ? 'danger' : m >= 3 ? 'warn' : 'info';
    // [제안 P-ARCH-64]: 합계와 가장 긴 개월을 한 문장에 섞지 않고 로트별로 — 오래 기다린 순
    const lotText = waits.filter((x) => x.m >= 3).sort((a, b) => b.m - a.m).map((x) => `${x.l.name.split(' · ')[0]} ${Math.round(x.l.volumeL).toLocaleString()}L ${x.m}개월째`).join(' · ');
    return { m, level, text: level === 'info' ? '' : ` — 통에 들어가지 않은 원액: ${lotText}. 통에 넣어야 숙성이 시작된다 — 3년 위스키·12년 후보가 그만큼 늦어진다` };
  };
  // 자동 통입 갈래(afLeft · afHeld)는 그대로 모든 로트로 센다 — 자동 통입이 이미 「꽉 차는 통만」으로 넣는다
  const { m: waitM, level: fillLevel, text: waitText } = waitOf(tankLots);
  // [결정 #535] 오너 시험 판: 「피티드 150 · 언피티드 150 · 그레인 150이면 450L 통입 대기라고 뜨는데 어느 것도 200L 통 하나에 못 넣는다」 →
  // 손 통입 갈래는 로트마다 TANK_WAIT_MIN_LOT_L 이상인 것만 센다(리터 · 로트 문구 · 대기 개월 모두). 그 아래만 있으면 이 줄은 뜨지 않는다
  const bigLots = tankLots.filter((l) => l.volumeL >= TANK_WAIT_MIN_LOT_L);
  const bigL = bigLots.reduce((t, l) => t + l.volumeL, 0);
  const bigWait = waitOf(bigLots);
  // [결정 #360] 숙성고 칸 넘침 — v16 캠페인에서 400L↑ 통이 2칸이 되어 진행 중인 판이 정원을 넘을 수 있다. 통은 그대로 두고 새 통만 막힌다(cask-types.md §9.1 (가))
  const overSlots = slotsUsed(s) - warehouseCapacity(s);
  // [결정 #363] 넘친 판은 통을 그대로 두고 새 통만 막는다 — 진행 중 세이브를 불러온 사람에게 규칙이 바뀐 것을 이 한 줄로 알린다(v16 캠페인 · 넘친 판에서만 뜬다)
  if (overSlots > 0) out.push({ id: 'slots-over', level: 'warn', text: `숙성고 ${overSlots}칸 넘침(${slotsUsed(s)}/${warehouseCapacity(s)}칸) — 이 빌드부터 400L 이상 통은 2칸을 쓴다. 들어 있는 통은 그대로이고 새 통만 사거나 주문할 수 없다. 한 번 이상 쓴 빈 큰 통을 팔거나(중고 매각) 숙성고를 증축하라`, action: '숙성고 공간', target: { anchor: 'mvp-space' } });
  // 자동 통입(#239)이 켜져 있으면 넣을 통이 있는 동안은 안내하지 않는다 — 빈 통이 모자랄 때만 "통을 사라"로 줄인다
  const af = s.inventory.autoFill;
  const afLeft = af && tankMalt >= 50 ? autoFillPreview(s, af).leftL : 0;
  // [결정 #372] (가)(PROD #932) 뒤 v16 자동 통입은 생산 지시가 꺼져도 덜 찰 통에 넣지 않는다 — 통 하나에 모자란 끝자리가 탱크에 남는다.
  // 그 끝자리가 2개월 넘게 기다리면 warn이 아니라 info 한 줄(PROD 문구). 매달 생기는 끝자리(생산 중 · 다음 달 합침)는 2개월 문턱 아래라 뜨지 않는다
  const afHeld = af && tankMalt >= 50 && afLeft < 50 ? autoFillPreview(s, af).heldL : 0;
  if (afHeld >= 50 && waitM >= 2) out.push({ id: 'fill', level: 'info', text: `탱크 몰트·그레인 ${Math.round(afHeld).toLocaleString()}L — 통 하나를 꽉 채우기에 모자라 기다린다(생산을 다시 켜면 합쳐 넣는다 · 손 통입으로 덜 채운 통에 넣을 수도 있다) · ${waitM}개월째`, action: '통입', target: { anchor: AUTOFILL_ROW_ANCHOR } });
  if (af ? tankMalt >= 50 && afLeft >= 50 : bigLots.length > 0) {
    // 몰트·그레인을 넣을 **나무** 통만 센다(P-ARCH-64 — 7차 판: 빈 통 26개 중 6개가 소주용 옹기). 아는 오염만 뺀다(F5b I1 — 숨은 값 직접 읽기 없음)
    const empties = s.inventory.casks.filter((c) => !c.contents && !c.contaminationKnown && vesselMaterial(c) === 'wood').length;
    const free = Math.max(0, warehouseCapacity(s) - slotsUsed(s) - pendingOrderSlots(s)); // #360 칸 · [마 ③] 쿠퍼리지 도착 예정 통의 자리를 뺀다 — 숙성고 공간 카드(MvpHome)의 「남은 자리」와 같은 값(6차 · 10차 70개월: 12칸 대 8칸 · 도착 예정 4칸)
    out.push(af
      ? { id: 'fill', level: fillLevel, text: `자동 통입이 켜져 있지만 빈 나무 통이 모자라 탱크 몰트·그레인 ${Math.round(afLeft).toLocaleString()}L가 남는다 — 빈 나무 통 ${empties}개 · 남은 자리 ${free}${slotsDifferFromCasks(s) ? '칸' : '통'}. 통을 사거나 숙성고를 늘리세요${waitText}`, action: '통 사기', target: { anchor: 'mvp-space' } }
      : { id: 'fill', level: bigWait.level, text: `탱크 몰트·그레인 ${Math.round(bigL).toLocaleString()}L 통입 대기 — 빈 나무 통 ${empties}개 · 남은 자리 ${free}${slotsDifferFromCasks(s) ? '칸' : '통'} (통에 넣어야 숙성이 시작된다 · 자동 통입을 켜 둘 수 있다)${bigWait.text}`, action: empties > 0 ? '통입' : '통 사기', target: { anchor: empties > 0 ? 'mvp-fill' : 'mvp-space' } });
  }
  // [제안 P-ARCH-65] 확장 — 7차 판 오너 답 "자동 통입이 어딨는지 못찾았다"(155개월 · 손 통입 405번): 통입 대기 줄에서 **바로 켠다**. 끄기는 통입 카드에서(되돌릴 수 있는 설정)
  // PROD #729: 이동 버튼도 자동 통입 줄(AUTOFILL_ANCHOR)로 — 오너 "어딨는지 못찾았다". 손 통입은 그 줄 바로 아래 통입 카드라 같은 자리다
  // [결정 #372] (나) 켜는 순간의 약속 · (다) 켜면 무엇을 넣는지 — 9차 판 오너 "200L가 안 되는데 마음대로 통입해 통을 낭비한 사례(앞선 판)가 있어 불신 · 타이밍을 내가 조정하고 싶었다".
  // 설정 줄(PROD AutoFill)의 「n개월 뒤 진행 때 넣는다: 빈 통 k통」은 켜야만 보였다 → 켜기 전 할 일 줄에 같은 미리 보기(`autoFillPreview`, 기본 설정 = 버튼이 켜는 설정)
  if (!af) {
    const fill = out.find((t) => t.id === 'fill');
    if (fill) {
      const pv = autoFillPreview(s, {});
      fill.target = { anchor: AUTOFILL_ROW_ANCHOR };
      if (pv.casks > 0 || pv.heldL >= 1) fill.text += ` · 자동 통입을 켜면 이번 진행 때 꽉 차는 통 ${pv.casks}통에 넣는다${pv.heldL >= 1 ? `(통을 다 채우지 못하는 ${Math.round(pv.heldL).toLocaleString()}L는 탱크에 두고 다음에 합친다)` : ''}`;
      fill.quick = { label: '자동 통입 켜기', action: { type: 'setAutoFill', settings: {} }, done: '자동 통입을 켰다 — 꽉 차는 통만 넣는다(통 하나를 채울 만큼 모이기 전에는 넣지 않는다) · 간격(매달 · 3 · 6개월)은 통입 카드의 자동 통입 줄에서 정하고, 거기서 끌 수 있다' };
    }
  }
  // 위스키 재고가 떨어져 가는데 숙성을 채운 통이 있다
  // A7(PROD 화면 메모): 병입 권고는 플래그십 예비 통(#260)을 세지 않는다 — 예비 통을 권하면 "예비를 지켜라" 경고와 부딪친다. 남은 통이 예비뿐이면 그 사실과 대가를 한 줄로
  const { ready, readyReserved } = bottleableNow(s);
  const wh = stockMonths(s, (c) => WHISKY_CATS.has(c));
  if (wh.months < RESTOCK_MONTHS) {
    if (ready > 0) out.push({ id: 'whisky', level: 'info', text: `위스키 재고 ${wh.stock ? `${wh.months.toFixed(1)}개월 치` : '없음'} — 숙성 ${min}개월을 채운 통 ${ready}개를 병입할 수 있다${readyReserved ? ` (플래그십 예비 ${readyReserved}통은 빼고 셌다)` : ''}`, action: '블렌딩·병입', target: { tab: 'bottling' } });
    else if (readyReserved > 0) out.push({ id: 'whisky', level: 'info', text: `위스키 재고 ${wh.stock ? `${wh.months.toFixed(1)}개월 치` : '없음'} — 숙성 ${min}개월을 채운 통은 플래그십 예비 ${readyReserved}통뿐이다. 예비 통을 병입하면 12년 목표가 늦어진다 — 다음 통이 ${min}개월을 채울 때까지 기다리거나, 꼭 필요하면 예비를 풀고 쓴다`, action: '블렌딩·병입', target: { tab: 'bottling' } });
  }
  // [제안 P-ARCH-99 · 결정 #444 ②] 중반 목표 「3년 숙성 위스키를 판다」가 아직인데 3년 넘은 통이 있고 3년 표기 제품이 없다 — 11차 판: 38개월부터 낼 수 있었는데
  // 71개월(마감 한 달 전)에 냈다(오너 답 「까먹었다」, docs/playtest/11/arch.md ③). 목표 칸에는 마감만 보여 「이제 낼 수 있다」를 알리지 않았다. info · 마감 AGED3_TODO_MONTHS개월 전부터만(숙제 목록 반론)
  {
    const aged = aged3Todo(s);
    if (aged) out.push({ id: 'aged3', level: 'info', text: `3년 넘게 숙성한 통 ${aged.casks}개 — 3년 표기 위스키를 낼 수 있다(중반 목표 「3년 숙성 위스키를 판다」 · ${aged.left}개월 남음). 블렌딩·병입에서 3년 넘은 통만 골라 새 제품으로 병입한다`, action: '블렌딩·병입', target: { tab: 'bottling' } });
  }
  {
    const ft = finishTry(s);
    if (ft) out.push({ id: 'finish-try', level: 'info', closable: true, text: `피니싱을 아직 한 번도 하지 않았다 — 3년 넘은 몰트 통 ${ft.casks}개. 셰리 · 버번 시즈닝 통으로 옮겨 ${FINISH_LABEL.minMonths}개월 이상 두면 「○○ 캐스크 피니시」 표기가 붙어 매력 · 기대 가격 ×${FINISH_LABEL.appeal}(그보다 짧으면 효과 없음). 품질은 몇 개월이면 크게 나빠지지 않고(어린 원액은 오르기도 한다), 오래 두면 내려간다 — 숙성 중인 캐스크 줄의 「피니싱」에서 통 종류마다 효과를 보고 고른다(한 통에 한 번만)`, action: '숙성 중인 캐스크', target: { anchor: 'mvp-warehouse' } });
  }
  // 방재 설비가 있었으면 막았을 재해를 최근 2년에 겪었다 ([제안 P-MGT-61] — 7차 판: 폭설 3회·한파 1회로 생산 4개월 정지, 제설·난방을 짓지 않았다). 설비 값을 낼 현금이 있을 때만
  if (s.scenario) {
    const miss = undefendedDisasters(s, 24).filter((d) => s.finance.cash >= d.cost);
    if (miss.length) out.push({ id: 'defense', level: 'info', text: `최근 2년 ${miss.map((d) => `${d.title} ${d.count}회`).join(' · ')}를 방재 설비 없이 겪었다 — ${miss.map((d) => `「${d.facility}」 ${fmtWon(d.cost)}`).join(' · ')}이면 막는다`, action: '설비에서 짓기', target: { anchor: 'mvp-equipment' } });
  }
  // 소주 재고가 떨어져 가는데 탱크에 소주가 있다
  const tankSoju = bottleableNow(s).tankSojuL;
  const so = stockMonths(s, (c) => c === SOJU);
  if (tankSoju >= 50 && so.months < RESTOCK_MONTHS) out.push({ id: 'soju', level: 'info', text: `소주 재고 ${so.stock ? `${so.months.toFixed(1)}개월 치` : '없음'} — 탱크 소주 ${Math.round(tankSoju).toLocaleString()}L 병입 가능 (팔 만큼만)`, action: '블렌딩·병입', target: { tab: 'bottling' } });
  // 소주 과잉 (PROD #728 sojuSupply · P-PROD-62 — 7차 판: 탱크 소주까지 세면 62개월 25.6 · 155개월 43.9개월 치인데 할 일은 1.7 · 2.6개월 치로 보였다).
  // 'soju'(제품 재고가 떨어져 간다 → 병입)와 하라는 일이 반대라 줄을 나눈다(PROD 권장) — 이쪽은 생산을 줄이라는 신호
  {
    const ss = sojuSupply(s);
    if (ss.months != null && ss.months >= SOJU_STOCK_WARN_MONTHS && ss.tankBottles > 0) out.push({ id: 'soju-glut', level: 'warn', text: `병입하지 않은 소주까지 ${Math.round(ss.months)}개월 치 — 탱크 ${Math.round(ss.tankL).toLocaleString()}L + 제품 ${ss.productBottles.toLocaleString()}병 · 지금 지시는 매달 약 ${Math.round(ss.madeBottlesPerMonth).toLocaleString()}병을 더 만든다(원료·에너지 월 ${fmtWon(ss.costPerMonth)})${ss.costPerBatch ? ` — 소주 지시를 1 줄이면 월 ${fmtWon(ss.costPerBatch)} 아낀다` : ''} · 소주가 ${SOJU_RESTART_MONTHS}개월 치 아래로 내려오면 다시 올리라고 알린다`, action: '생산 지시', target: { anchor: 'mvp-orders' } });
  }
  // [P-PROD-81] 소주 공급 — 10차 판: 「소주 과잉 — 1 줄이면」을 따라 지시를 0으로 내린 뒤 다시 올리라는 신호가 없어 16 · 5달 소주를 안 만들었다(오너 「가끔씩 소주 생산이 안되는데 왜그러지?」),
  // 후반 결품은 「소주 생산 < 수요」가 생산 화면 한 줄뿐이었다. 둘을 한 줄로(PROD `sojuSupplyAlert` — 개월 치는 수요 기준)
  {
    const sa = sojuSupplyAlert(s);
    if (sa) {
      const m = sa.months < 1 ? '1개월 치도 안 된다' : `약 ${sa.months.toFixed(1)}개월 치`;
      const text = sa.kind === 'zero'
        ? `소주 지시가 0이다 — 지금 소주(탱크 + 제품)는 ${m}(수요 월 약 ${sa.demand.toLocaleString()}병)${sa.perBatch ? ` · 소주 지시 1배치면 월 약 ${sa.perBatch.toLocaleString()}병` : ''}`
        : `소주 생산 < 수요 — 지금 지시로 월 약 ${sa.made.toLocaleString()}병 · 수요 월 약 ${sa.demand.toLocaleString()}병 · 소주 ${m}${sa.perBatch ? ` · 1배치 더하면 월 약 +${sa.perBatch.toLocaleString()}병` : ''}`;
      out.push({ id: 'soju-supply', level: sa.level, text, action: '생산 지시', target: { anchor: 'mvp-orders' } });
    }
  }
  // [결정 #425] 빈 옹기가 논다 — 「소주 → 옹기」 자동 통입을 켜라는 한 줄(9차: 옹기 12개가 끝까지 비었다 · 오너 "자동으로 들어가는줄 알았다")
  {
    const og = onggiIdle(s);
    if (og) out.push({ id: 'onggi-idle', level: 'info', text: `빈 옹기 ${og.jars}개가 ${og.months}개월째 놀고 있다 — 통입 칸 자동 통입에서 「소주 → 옹기」를 켜면 진행할 때 탱크 소주를 옹기에 넣는다(탱크 소주로 파는 제품의 몫은 남긴다)`, action: '통입', target: { anchor: 'mvp-fill' } });
  }
  // U1(10차 70) — 「숙성 점검」을 맡겼는데 맛볼 통(목재 7년↑)이 없다: 얻는 것 없이 대가(공정 ×0.7 — 새 원액 품질 약 −0.1, MGT #1194)만 낸다. 결산 메모(분기마다 「0통을 맛봤다」)만으로는 놓쳤다
  {
    const ai = agingCheckIdle(s);
    if (ai) out.push({ id: 'aging-check-idle', level: 'warn', text: `「숙성 점검」(${ai.names.join(' · ')}) — 지금 맛볼 ${TASK_VALUES.agingCheck.minOakMonths / 12}년 넘은 통이 0개라 이 일은 아무것도 하지 않는다(그동안 새 원액 이취가 아주 조금 는다)${ai.wait != null ? ` · 첫 통은 ${ai.wait}개월 뒤` : ''}. 그때까지 「평소 업무」로 돌릴 수 있다(분기에 한 번)`, action: '직원', target: { tab: 'staff' } });
  }
  // [결정 #411] T1-b — 12년 후보(예비) 통이 지금 통 그대로면 12년 감점이 크다. 통 표(접힌 칸)에 이미 있는 숫자를 할 일로 올린다. [H1] 오너 결정(10차 H1 표)으로 리필 통 비교 점수를 붙인다 — #411 (ㄱ) 「알림만」을 넘어선다. 「리필 통에 넣으라」 권고는 붙이지 않는다(#367 · #408, 오너 확인 전)
  {
    const rt = reserveTanninNote(s);
    if (rt) {
      // [H1] 10차 오너: 「12년 감점 약 19」를 "무슨 말인지 이해가 안 갔다" → 품질 점수와 리필 비교로. 숫자는 PROD `caskOutlookQuality`(병입 탭 「12년 전망」과 같은 식 — 공개 값)
      // [결정 #525] 대리 판 표 #5 — 대상은 플래그십 예비 통(`reserveCaskIds` · #411)이다. 대시보드 · 통 표의 「12년 후보」(목재 108개월↑ 적격)와 뜻이 달라 이름을 가른다
      const head = `플래그십 예비 ${rt.ids[0]}${rt.ids.length > 1 ? ` 외 ${rt.ids.length - 1}통` : ''}`;
      const c0 = s.inventory.casks.find((c) => c.id === rt.ids[0]);
      const o = c0?.contents ? caskOutlookQuality(s, c0 as typeof c0 & { contents: NonNullable<typeof c0.contents> }) : null;
      const r = c0?.contents ? refillOutlookQuality(s, c0 as typeof c0 & { contents: NonNullable<typeof c0.contents> }) : null;
      const text = o
        ? `${head} — 지금 통 그대로 12년이면 품질 어림 약 ${Math.round(o.q)}점(나무 맛이 넘쳐 약 ${Math.round(o.woodLoss)}점 깎임)${r && r.q - o.q >= 3 ? ` · 리필(한 번 쓴) 통이었다면 약 ${Math.round(r.q)}점` : ''}`
        : `${head}, 지금 통 그대로면 12년에 나무 맛이 넘쳐 품질 약 ${rt.lo === rt.hi ? rt.lo : `${rt.lo}~${rt.hi}`}점 깎임`;
      out.push({ id: 'reserve-tannin', level: 'info', text, action: '숙성 중인 캐스크', target: { anchor: 'mvp-warehouse' } });
    }
  }
  // 샘플 시기 — 기록이 없거나 오래된 통 (시나리오 게임만: 샌드박스는 참값을 본다)
  if (s.scenario) {
    const stale = staleSampleCasks(s).length;
    if (stale > 0) out.push({ id: 'sample', level: 'info', text: `샘플 기록이 ${SAMPLE_STALE_MONTHS}개월 넘은(또는 없는) 통 ${stale}개 — 병입 전에 맛을 확인한다`, action: '숙성 중인 캐스크', target: { anchor: 'mvp-warehouse' } });
  }
  // 위에서부터 급한 순서 (항목이 늘었다 — 3차 대응). 같은 순위는 넣은 순서 그대로(안정 정렬)
  return out.sort((a, b) => todoKey(a) - todoKey(b));
}

// ───────────── ④ 지난달 현금 흐름 한 줄 ─────────────

export interface FlowPart { label: string; amount: number }

const EXPENSE_GROUP: Record<string, string> = {
  production: '생산', distribution: '유통비', export_freight: '유통비', export_fixed: '유통비', penalty: '기타',
  salaries: '고정비', overhead: '고정비', heating: '고정비', maintenance: '고정비', marketing: '고정비', storage: '고정비', insurance: '고정비', research: '고정비', warehousePatrol: '고정비', // [결정 #412] 숙성고 순찰 수당(MGT)
  interest: '대출 상환', principal: '대출 상환',
  hedge: '선도계약 정산', [AUTO_SAMPLE_EXPENSE]: '샘플·분석',
  // 자동 납품(#206)은 틱 안에서 병입한다 — 턴 사이 병입(offTurn.bottling)과 같은 "병입"으로 묶는다 (사후 검토: "기타"로 빠졌다)
  [AUTO_RESTOCK_EXPENSE]: '병입',
};
const OFFTURN_GROUP: Partial<Record<CashFlowKey, string>> = {
  spotBulk: '원액 판매', caskBid: '원액 판매', caskOwnership: '원액 판매', bottling: '병입', blending: '샘플·분석',
  casks: '통·설비', usedCask: '통·설비', equipment: '통·설비', loan: '대출·투자 유입', investment: '대출·투자 유입', loanRepay: '대출 상환', contractPrepay: '대출·투자 유입',
};

/**
 * 지난달 결산의 현금 흐름을 큰 덩어리로 — 들어온 돈과 나간 돈, 합 = 순현금(netCash). 대시보드 결산표(cashFlowRows)와 같은 원천을 묶기만 한다
 */
export function lastMonthFlow(r: MonthReport): { inflow: FlowPart[]; outflow: FlowPart[]; net: number } {
  const g = new Map<string, number>();
  const add = (label: string, v: number) => { if (v) g.set(label, (g.get(label) ?? 0) + v); };
  add('제품 매출', r.revenue);
  add('원액 판매', r.bulkRevenue);
  add('수출', r.exportRevenue ?? 0);
  add('비지터 센터', r.tourismRevenue ?? 0);
  if (r.prepayRefunded) add('대출·투자 유입', -r.prepayRefunded);
  add('보험금', r.otherIncome?.insurance ?? 0);
  add('선도계약 정산', r.otherIncome?.hedge ?? 0);
  for (const [k, v] of Object.entries(r.offTurn ?? {}) as [CashFlowKey, number][]) add(OFFTURN_GROUP[k] ?? (CASH_FLOW_LINES[k]?.label ?? '기타'), v);
  for (const [k, v] of Object.entries(r.expenses)) add(EXPENSE_GROUP[k] ?? '기타', -v);
  const rest = r.netCash - [...g.values()].reduce((t, v) => t + v, 0);
  if (Math.abs(rest) >= 1) add('기타', rest);
  const parts = [...g].map(([label, amount]) => ({ label, amount: Math.round(amount) })).filter((p) => p.amount !== 0);
  return {
    inflow: parts.filter((p) => p.amount > 0).sort((a, b) => b.amount - a.amount),
    outflow: parts.filter((p) => p.amount < 0).sort((a, b) => a.amount - b.amount),
    net: r.netCash,
  };
}

/** 억·만 원 축약 (한 줄 표시용) */
export function fmtWon(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (a >= 100_000_000) return `${sign}${(a / 100_000_000).toFixed(a >= 1_000_000_000 ? 1 : 2)}억`;
  if (a >= 10_000) return `${sign}${Math.round(a / 10_000).toLocaleString()}만`;
  return `${sign}${Math.round(a).toLocaleString()}원`;
}

/**
 * [결정 #373] 소식 창의 「새 할 일」 — 지난번 소식 창을 닫을 때 본 warn · danger id(`seen`)에 없던 것만 새로 보이고, 계속 떠 있는 것은 개수만.
 * info는 넣지 않는다(놓쳐도 되는 안내). `seen`이 없으면(처음 · 저장 막힘) 지금 warn · danger 전부가 새것
 */
export function briefTodos(todos: readonly Todo[], seen: readonly string[] | null): { fresh: Todo[]; continuing: number } {
  const loud = todos.filter((t) => t.level !== 'info');
  const old = new Set(seen ?? []);
  const fresh = loud.filter((t) => !old.has(t.id));
  return { fresh, continuing: loud.length - fresh.length };
}
