import { toArchiveEntry } from './lifecycle';
import { isWhiskyCategory, whiskyMinMonths } from './blending';
import { DEFAULT_POLICY_N } from './content/market';
import { resetFirstPriceOnAuto } from './pricePolicy'; // 기본 정책 배수 n (B1-4)
import { regionOf } from './content/regions';
import { AUTO_RESTOCK_MONTHS, autoRestockRangeSelectable, autoRestockSourceSelectable, autoRestockMonths, autoRestockSupported, autoRestockVesselNeed, bestAutoPrice, currentSuggested, whiskyRange } from './economics';
import { AGE_BANDS, agePolicyOf, agePolicyRuleText, type AgeBandId } from './ageBand';
import { CASK_COST_SHARE_PER_FILL, CASK_MARKET, CASKS, EQUIPMENT, RECHAR_COST, SEASONING_CONTRACT } from './content/catalog';
import { assignSlot, rotateWarehouse, SlotIndex } from './warehouse';
import { usedCaskPrice } from './casks';
import { isLocked, LOCKED_MESSAGE } from './scenario';
import { rngFor } from './rng';
import { lotQuality } from './bulk';
import { mod } from './modifiers';
import { executeBlend, type BlendComponent, type BlendReveal, type BottleOptions } from './blending';
import { knownProductQuality } from './productView';
import { blenderOf, casksInAgeRange, delegatePlan, findTarget, LAB, PLAYER_FOCI, playerFocusLabel, playerTargetFor, RARE, recordSample, SAMPLING, samplingCapacity, takeSample, type AgeRange, type PlayerFocus } from './blendTable';
import { canFinishInto, emptyCask, FINISH, finishCount, finishLabel, historyAfterTransfer, MAX_RECHAR, recharCask, vesselMaterial } from './maturation';
import { emptyCaskOf, regionalCaskPrice } from './newGame';
import { validateRecipe } from './production';
import { equipmentCost } from './sites';
import { applyWaterPermit } from './waterPermit';
import { assignAutoHandfill, HANDFILL, handfillBlocker, handfillCask, handfillLikeOf, handfillLikeText } from './handfill';
import type { AgePolicy, AutoFillSettings, AutoSampleSettings, Cask, CaskTypeId, GameState, Product, Recipe, SpiritLot, StillShape } from './types';
import { catalogShapeOf, refitQuote, sameShape, shapeable, shapeOf, STILL_PART_LABELS, STILL_PART_NAMES, STILL_PARTS } from './stillShape';
import { nid, pendingOrderSlots, queueReportNote, slotsFor, slotsUsed, staffOf, warehouseCapacity } from './util';
import { fail, type CashKeys, type Handlers } from './actionKit';
import { addCost, ledgerOf, mergeLedgers, scaleLedger, splitLedger } from './ledger';
import { dropLots } from './lots';
import { cooperageLeadMonths } from './prodKnobs';
import { usesObservedValuation } from './valuation';
import { rulesVersionOf } from './rules';
import { mixTaint, taintOnExtract } from './taint'; // [결정 #382] 꼬리표 잇기(PROD) — 정의는 코어 taint.ts
import { taintField, TANK_MERGE_KINDS } from './production';
import { weightedAverage } from './flavor';
/** [결정 #382] 꺼낼 때 꼬리표 — 판 가드는 코어 `taintOnExtract(s, cask)`가 한다(옛 판은 새 꼬리표를 만들지 않음) */
const extractTaint = (s: GameState, cask: Cask) => taintOnExtract(s, cask);

// 플레이어 행동 — 생산·숙성·블렌딩 (PROD) (결정 #144 — 파일 쪼개기로 actions.ts에서 옮겨 왔다. 규칙 불변)
// 행동을 더할 때: 아래 타입·처리기·현금 분류 세 곳만 고친다. 코어(actions.ts)는 이 파일의 타입을 통째로 합친다

export type ProdAction =
  | { type: 'setOrder'; recipeId: string; batchesPerMonth: number }
  /** 이번 달 소주 생산 건너뛰기 (#249 ④ 별도 버튼) — on=false면 취소. 진행하면 저절로 풀린다 */
  | { type: 'skipSojuThisMonth'; on: boolean }
  | { type: 'saveRecipe'; recipe: Omit<Recipe, 'id'> & { id?: string } }
  | { type: 'deleteRecipe'; recipeId: string }
  | { type: 'buyEquipment'; catalogId: string }
  /** [결정 #418] 단식 증류기 개조 — 형태(본체 · 라인 암 · 특수 옵션 · 응축기)를 바꾼다. 바꾼 부품 값 · 공사 기간(그동안 증류 정지) · v16만 */
  | { type: 'refitStill'; equipmentId: string; shape: StillShape }
  | { type: 'buyCasks'; caskType: CaskTypeId; qty: number; /** [결정 #393 N1] 한 번 쓴 통(리필)으로 주문 — ex-버번만 · v16 */ refill?: boolean }
  /**
   * [결정 #536] `lotIds`(선택) — 같은 레시피 소주 탱크 여럿을 **오래된 순으로 이어 써서** 통을 꽉 채운다(손 통입 · 통입 카드의 「전체 nL」 한 줄).
   * 없거나 하나면 `lotId` 하나만 쓰는 옛 동작 그대로(자동 통입 · 봇은 이 인자를 쓰지 않는다 — 출력 불변)
   */
  | { type: 'fillCasks'; lotId: string; lotIds?: string[]; caskIds: string[]; entryAbv: number; warehouseId?: string }
  /** 스팟 마켓: 즉시 입고·웃돈·골빈 통 위험 */
  | { type: 'buySpotCasks'; caskType: CaskTypeId; qty: number }
  /** 시즈닝 계약: 새 통을 셰리 보데가(올로로소 벗)나 버번 증류소(배럴)에 보내 24개월 시즈닝 */
  | { type: 'orderSeasoning'; caskType: CaskTypeId; qty: number }
  | { type: 'sellUsedCask'; caskId: string }
  | { type: 'rotateWarehouse'; warehouseId: string }
  /** 오염 캐스크 원액 폐기 */
  | { type: 'dumpCask'; caskId: string }
  /** 수출 (#95·#101): 수입사 제안 수락 / 계약 해지 */
  | { type: 'rechar'; caskId: string }
  | { type: 'bottle'; components: BlendComponent[]; options: BottleOptions }
  /** 블렌딩 테이블 (결정 #124): 샘플링(읽는 오차↓·레어 발견) · 실험실 분석(피트·우디 정확) · 블렌더에게 맡기기 */
  | { type: 'sampleCask'; caskIds: string[] }
  /** 피니싱 (S-10 자리) — 캐스크 원액을 빈 캐스크로 옮겨 마무리한다. 규칙은 단계 P(PROD): 지금은 항상 실패 */
  | { type: 'transferCask'; fromCaskId: string; toCaskId: string }
  | { type: 'labAnalyze'; caskIds: string[] }
  | { type: 'delegateBlend'; targetId: string; caskIds: string[]; bottles: number; options: BottleOptions; /** [결정 #371] 「내 조건」 — 있으면 targetId 대신 숙성 범위 · 향미 목표로 맡긴다(채점 목표 없음) */ player?: { focus: PlayerFocus } & AgeRange }
  /** 입지 특성 (결정 #86~): 취수 증량 신청(제주), 대형 유통 납품(경기), 위탁생산(간토) */
  | { type: 'applyWaterPermit' }
  /** 품절 제품을 목록에서 지운다 (2026-11-09 오너 요청 — MVP는 품절 제품이 자동으로 사라지지 않는다). 재고가 남은 제품은 지울 수 없다 */
  | { type: 'archiveProduct'; productId: string }
  /** 통에서 원액을 빼서 탱크로 (2026-11-09 오너 요청 — 실수로 잘못 넣은 통). 통입한 달·샘플 전이면 통입 취소, 아니면 숙성을 지닌 채 탱크로 */
  | { type: 'unfillCask'; caskId: string }
  /** 자동 최적 가격 켜기·끄기 (#200) — 켜면 바로 한 번 값을 정한다 */
  | { type: 'setAutoPrice'; productId: string; on: boolean }
  /** 자동 납품 (#206) — months: 유지할 재고 개월분(1·2·3·6), null이면 끔 */
  | { type: 'setAutoRestock'; productId: string; months: number | null; minMonths?: number | null; /** [결정 #392] 채울 원액(소주 · 진 · 고량주, v16) — null이면 지운다(지금 규칙) */ source?: Product['autoRestockSource'] | null }
  /** [결정 #399 · #386] 연령 띠 정책(자동 납품이 띠를 지킨다) — null이면 정책 없음. 새 판만 */
  | { type: 'setAgePolicy'; policy: AgePolicy | null }
  /** 자동 샘플 설정 (#207) — 비운 칸은 기본값 */
  | { type: 'setAutoSample'; settings: AutoSampleSettings }
  /** 자동 통입 (#239) — settings null이면 끔, 비운 칸은 기본값 */
  | { type: 'setAutoFill'; settings: AutoFillSettings | null }
  /** 핸드필 존 전용 통 지정 (#233) — caskId null이면 해제. 한 번에 하나 */
  | { type: 'setHandfillCask'; caskId: string | null }
  /** [결정 #454] 핸드필 다음 통 자동 지정 — 켜면 통이 빌 때 같은 조건(주종 · 숙성 띠 · 먼저 같은 통 종류)의 통을 저절로 지정한다. 기본 끔 */
  | { type: 'setHandfillAuto'; on: boolean }
  /** 판매 중인 제품 이름 바꾸기 (#236, 2026-11-10 오너 요청) — 무료, 판매 기록·표기는 그대로 */
  | { type: 'renameProduct'; productId: string; name: string };

/**
 * [결정 #399] 위스키 「통 범위」 입력 다듬기 — 오크 · 하한은 법정 숙성 이상 · 상한은 하한 이상 · 통 종류는 나무 통만(빈 목록이면 아무거나). 틀리면 사유 문자열
 */
function wholeRange(s: GameState, src: NonNullable<Product['autoRestockSource']>): NonNullable<Product['autoRestockSource']> | string {
  if (src.vessel !== 'oak') return '위스키는 오크 통 범위로 고른다';
  const legal = whiskyMinMonths(regionOf(s).whisky);
  const months = Math.floor(src.months);
  if (!(months >= legal && months <= 600)) return `통 하한은 법정 숙성 ${legal}개월 이상이어야 합니다`;
  const max = src.maxMonths == null ? undefined : Math.floor(src.maxMonths);
  if (max != null && !(max >= months)) return '통 상한은 하한 이상이어야 합니다';
  const types = [...new Set(src.caskTypes ?? [])];
  if (types.some((t) => !CASKS[t] || (CASKS[t].material ?? 'wood') !== 'wood')) return '통 종류는 나무 통 가운데 고른다';
  // [결정 #419] 아는 품질 하한(샘플 기록) — 0 ~ 100, 소수 첫째 자리까지
  const q = src.minKnownQuality == null ? undefined : Math.round(src.minKnownQuality * 10) / 10;
  if (q != null && !(q >= 0 && q <= 100)) return '통 품질 하한은 0 ~ 100';
  return { vessel: 'oak', months, ...(max != null ? { maxMonths: max } : {}), ...(types.length ? { caskTypes: types } : {}), ...(q != null ? { minKnownQuality: q } : {}) };
}

/**
 * [결정 #425] 옹기를 산 달 알림 — v16 · 「소주 → 옹기」 자동 통입이 꺼져 있으면 그 달 결산 메모에 한 줄을 남기고 행동 메시지에도 붙인다(상태: 결산 대기 메모만).
 * 9차 판: 옹기 12개가 끝까지 비었다(오너 「자동으로 들어가는 줄 알았다」)
 */
function onggiBuyNote(s: GameState, material: string | undefined): string {
  if (material !== 'onggi' || rulesVersionOf(s) === 'legacy-v15' || s.inventory.autoFill?.kinds?.includes('soju')) return '';
  const note = '옹기는 자동 통입이 저절로 채우지 않는다 — 자동 통입에서 「소주 → 옹기」를 켜면 진행할 때 탱크 소주를 빈 옹기에 넣는다(탱크 소주로 파는 제품의 몫은 남긴다)';
  queueReportNote(s, note);
  return ` · ${note}`;
}

/**
 * [결정 #418] 증류기 개조 견적 — 바꾸는 부품 · 값(입지 건설비 배수 반영) · 공사 개월과, 지금 개조할 수 없는 사유(없으면 null). 화면 · 행동이 같이 쓴다(상태 불변).
 * 막는 곳: 옛 판 · 단식(양파형 · 랜턴형)이 아님 · 설치 · 수리 · 개조 중 · 바꾸는 부품 없음 · 위탁생산 전용 증류기 · 현금 · 형태 값이 틀림
 */
export function refitPlan(s: GameState, equipmentId: string, shape: StillShape): { parts: (keyof StillShape)[]; cost: number; months: number; blocker: string | null } {
  const inst = s.production.equipment.find((e) => e.id === equipmentId);
  const def = inst ? EQUIPMENT[inst.catalogId] : undefined;
  const none = (blocker: string) => ({ parts: [], cost: 0, months: 0, blocker });
  if (!inst || !def || def.kind !== 'still') return none('증류기가 아닙니다');
  if (rulesVersionOf(s) === 'legacy-v15') return none('증류기 개조는 새 판에서만 할 수 있습니다');
  if (!shapeable(def)) return none('개조는 단식 증류기(양파형 · 랜턴형)만 됩니다');
  if (!STILL_PARTS.every((k) => (shape?.[k] ?? '') in STILL_PART_LABELS[k])) return none('알 수 없는 형태');
  const q = refitQuote(shapeOf(def, inst), shape);
  const cost = Math.round(q.baseCost * (equipmentCost(s, def) / def.cost));
  const plan = { parts: q.parts, cost, months: q.months };
  if (!q.parts.length) return { ...plan, blocker: '지금 형태와 같습니다' };
  if (inst.readyMonth > s.month) return { ...plan, blocker: inst.refitUntil != null ? '개조 공사 중입니다' : inst.repairUntil != null ? '수리 중입니다' : '설치 중입니다' };
  if (s.b2b.oemContracts.some((c) => c.stillId === inst.id)) return { ...plan, blocker: '위탁생산 전용 증류기는 계약 중 개조할 수 없습니다' };
  if (s.finance.cash < cost) return { ...plan, blocker: '현금이 부족합니다' };
  return { ...plan, blocker: null };
}

/** [결정 #393 N1] 리필 통 주문 이름 — 화면 · 메시지가 같이 쓴다 */
export const REFILL_NAME = '한 번 쓴 버번 배럴 200L(리필)';
/** [결정 #393 N1] 리필 통 한 개 값 — 그 지역 새 통 값 × `CASK_MARKET.refill.priceShare` `[튜닝]` */
export const refillUnitPrice = (s: GameState): number => {
  const id = CASK_MARKET.refill.typeId;
  return Math.round(regionalCaskPrice(s, id) * mod(s, `cask:${id}`) * CASK_MARKET.refill.priceShare);
};
/** [결정 #393 N1] 리필 통을 지금 주문할 수 없는 사유 — 없으면 null(옛 판 · 다른 통 종류 · 열리기 전) */
export function refillBlocker(s: GameState, caskType: CaskTypeId = CASK_MARKET.refill.typeId): string | null {
  if (rulesVersionOf(s) === 'legacy-v15') return '리필 통은 새 판에서만 주문할 수 있습니다';
  if (caskType !== CASK_MARKET.refill.typeId) return `리필 통은 ${CASKS[CASK_MARKET.refill.typeId].nameKo}만 있습니다`;
  if (s.month < CASK_MARKET.refill.fromMonth) return `리필 통은 ${CASK_MARKET.refill.fromMonth}개월째부터 주문할 수 있습니다`;
  return null;
}

/** 제품 이름 최대 글자 수 (#236) */
export const PRODUCT_NAME_MAX = 40;

export const PROD_CASH_KEY: CashKeys<ProdAction> = {
  setOrder: null,
  skipSojuThisMonth: null,
  archiveProduct: null,
  unfillCask: null,
  setAutoPrice: null,
  setAutoRestock: null,
  setAgePolicy: null,
  setAutoSample: null,
  setAutoFill: null,
  setHandfillCask: null,
  setHandfillAuto: null,
  renameProduct: null,
  saveRecipe: null,
  deleteRecipe: null,
  fillCasks: null,
  dumpCask: null,
  buyEquipment: 'equipment',
  refitStill: 'equipment',
  buyCasks: 'casks',
  buySpotCasks: 'casks',
  orderSeasoning: 'casks',
  rechar: 'casks',
  sellUsedCask: 'usedCask',
  rotateWarehouse: 'rotation',
  bottle: 'bottling',
  // 입지 특성 (#86~): 취수 증량 신청비, 납품 계약 해지 비용, 위탁생산 설비 패키지(설치비 − 지원금)
  applyWaterPermit: 'other',
  // 블렌딩 테이블 (#124)
  sampleCask: 'blending',
  labAnalyze: 'blending',
  delegateBlend: 'bottling',
  // 피니싱 (S-10 자리)
  transferCask: null,
};

/** 보충 알림의 품질 — 가리는 판(F5d)이면 아는 품질(추정 ±오차), 아니면 참값 (ARCH infoLeak 점검: 참 품질이 알림으로 샜다) */
function qText(s: GameState, p: Product): string {
  const k = knownProductQuality(s, p);
  return k.public ? String(p.quality) : `추정 ${Math.round(k.q * 10) / 10}${k.sigma >= 0.5 ? ` ±${Math.round(k.sigma * 10) / 10}` : ''}`;
}

/** 병입 결과 문구 — 블렌딩 테이블 결과 공개(결정 #124 P6) 포함 */
function bottleMessage(p: Product, r?: BlendReveal): string {
  const parts = [`${p.name} ${p.stockBottles.toLocaleString()}병 병입`];
  if (r?.score != null) parts.push(`목표 일치 ${r.score}점 (${r.targetLabel})`);
  if (r?.notes.length) parts.push(r.notes.join(', '));
  if (p.rareSingleCask) parts.push('레어 싱글 캐스크');
  if (r?.rewardNote) parts.push(r.rewardNote);
  return parts.join(' · ');
}

/**
 * [결정 #470 R8] 「소주 → 나무 통」 한 번 통입에 채울 통 수 — 기본 · 화면에서 고르는 값 · 상한 `[튜닝 · 잠정]`
 * (12차 판: 27개월 동안 소주를 넣은 나무 통 10개 — 달 한 통이 안 된다. 읽는 곳은 `autoFill.ts sojuWoodPick`)
 */
export const SOJU_WOOD = { defaultMaxCasks: 1, maxCasksChoices: [1, 2, 3, 5] as const, maxCasksLimit: 10 } as const;

/**
 * [결정 #536] 소주 탱크 이어 통입 (오너 시험 판 2026-12-14 — 「탱크 3개 중 1개 이딴 식으로 하지 말고 전체 xxxL에서」).
 * 같은 레시피 · 같은 주종(합치지 않는 주종 — 소주 등, `TANK_MERGE_KINDS` 밖)의 자사 탱크 여럿을 **오래된 순으로** 떠서 통마다 꽉 채운다 —
 * 탱크 경계에서 덜 찬 통이 생기지 않고, 끝자리는 가장 새 탱크에 남는다. 손 통입만 쓴다(자동 통입 · 봇은 `lotId` 하나 — 출력 불변).
 * 한 통에 둘 이상 탱크가 들면 병입 탭 탱크 묶음과 같은 원칙(알코올 LPA 가중)으로 섞는다: 도수 · 향 · 원가 · 원료 비율 · 오염 꼬리표는 LPA 가중,
 * 원장은 이어 붙이고(탱크 합치기 #166과 같은 `mergeLedgers`), 목재 · 옹기 개월은 가장 짧은 것(병입 표기와 같은 보수 원칙), 생산 달 · 배치는 가장 새 탱크 것.
 * 통입 도수는 고른 탱크 중 가장 낮은 도수를 넘지 않는다(물만 더한다 — 진하게 만들지 않는다)
 */
function fillCasksFromTanks(s: GameState, prev: GameState, lotIds: readonly string[], caskIds: readonly string[], entryAbv: number, warehouseId?: string) {
  const ids = [...new Set(lotIds)];
  const lots = ids.map((id) => s.inventory.lots.find((l) => l.id === id));
  if (lots.some((l) => !l)) return fail(prev, '원액이 없습니다');
  const tanks = (lots as SpiritLot[]).slice().sort((x, y) => x.createdMonth - y.createdMonth || x.id.localeCompare(y.id));
  const head = tanks[0]!;
  if (TANK_MERGE_KINDS.includes(head.kind)) return fail(prev, '몰트 · 그레인 탱크는 이미 하나로 합쳐져 있습니다');
  if (tanks.some((l) => l.kind !== head.kind || l.sourced || !l.recipeId || l.recipeId !== head.recipeId)) return fail(prev, '같은 레시피의 자사 탱크만 이어 쓸 수 있습니다');
  const entry = Math.min(entryAbv, ...tanks.map((l) => l.abv));
  if (entry < 0.4) return fail(prev, '통입 도수는 40% 이상이어야 합니다');
  const left = new Map(tanks.map((l) => [l.id, l.volumeL]));
  const rest = new Map(tanks.map((l) => [l.id, l.components?.length ? l.components : undefined]));
  const anyLedger = tanks.some((l) => l.components?.length);
  const slots = new SlotIndex(s);
  const recipeName = head.name.split(' · ')[0]!;
  let filled = 0;
  for (const id of caskIds) {
    const ci = s.inventory.casks.findIndex((c) => c.id === id);
    const cask = s.inventory.casks[ci];
    const totalLeft = [...left.values()].reduce((t, v) => t + v, 0);
    if (!cask || cask.contents || totalLeft < 1) continue;
    if (usesObservedValuation(s) ? cask.contaminationKnown : cask.contamination) continue;
    let needLPA = cask.sizeL * entry;
    const parts: { lot: SpiritLot; useL: number; lpa: number; ledger?: ReturnType<typeof splitLedger>[0] }[] = [];
    for (const l of tanks) {
      const have = left.get(l.id)!;
      if (needLPA <= 1e-9 || have < 1) continue;
      const useL = Math.min(have, needLPA / l.abv);
      const r = rest.get(l.id) ?? (anyLedger ? ledgerOf(s, l) : undefined);
      let ledger: ReturnType<typeof splitLedger>[0] | undefined;
      if (r) { const [take, keep] = splitLedger(r, useL / have); ledger = take; rest.set(l.id, keep); }
      left.set(l.id, have - useL);
      needLPA -= useL * l.abv;
      parts.push({ lot: l, useL, lpa: useL * l.abv, ledger });
    }
    if (!parts.length) continue;
    const lpa = parts.reduce((t, p) => t + p.lpa, 0);
    const newest = parts.reduce((n, p) => (p.lot.createdMonth > n.createdMonth || (p.lot.createdMonth === n.createdMonth && p.lot.id > n.id) ? p.lot : n), parts[0]!.lot);
    const caskShare = CASKS[cask.typeId].price * CASK_COST_SHARE_PER_FILL;
    const mixed: SpiritLot = parts.length === 1 ? { ...parts[0]!.lot } : {
      ...newest,
      flavor: weightedAverage(parts.map((p) => ({ flavor: p.lot.flavor, weight: p.lpa }))),
      costPerLPA: parts.reduce((t, p) => t + p.lot.costPerLPA * p.lpa, 0) / lpa,
      oakMonths: Math.min(...parts.map((p) => p.lot.oakMonths)),
      ...(parts.some((p) => p.lot.restMonths) ? { restMonths: Math.min(...parts.map((p) => p.lot.restMonths ?? 0)) } : {}),
      ...(parts.some((p) => p.lot.mashShare) ? { mashShare: mixShares(parts.map((p) => ({ share: p.lot.mashShare, lpa: p.lpa }))) } : {}),
    };
    if (parts.length > 1) {
      delete mixed.knownTaint;
      Object.assign(mixed, taintField(mixTaint(parts.map((p) => ({ taint: p.lot.knownTaint, lpa: p.lpa })))));
      if (!parts.some((p) => p.lot.restMonths)) delete mixed.restMonths;
    }
    const ledger = parts.some((p) => p.ledger) ? parts.reduce<ReturnType<typeof splitLedger>[0]>((acc, p) => (p.ledger ? mergeLedgers(acc, p.ledger) : acc), []) : undefined;
    const rare = rngFor(s.seed, 0, `rare:${cask.id}:${cask.fills + 1}`).chance(RARE.chance);
    const { components: _drop, ...mixedNoLedger } = mixed;
    s.inventory.casks[ci] = {
      ...cask, fills: cask.fills + 1, filledMonth: s.month, rare: rare || undefined, rareKnown: undefined, samples: undefined, labAnalyzed: undefined,
      contents: { ...mixedNoLedger, id: nid(s, 'L'), name: parts.length > 1 ? `${recipeName} · 탱크 ${parts.length}개 → ${cask.id}` : `${parts[0]!.lot.name} → ${cask.id}`, volumeL: lpa / entry, abv: entry, costPerLPA: mixed.costPerLPA + caskShare / lpa, ...(ledger ? { components: addCost(ledger, caskShare) } : {}) },
    };
    s.inventory.casks[ci]!.slot = undefined;
    assignSlot(s, s.inventory.casks[ci]!, warehouseId, slots);
    filled++;
  }
  if (!filled) return fail(prev, '채울 수 있는 빈 캐스크가 없습니다 (오염 통은 재탄화해야 다시 쓸 수 있다)');
  for (const l of tanks) {
    const i = s.inventory.lots.findIndex((x) => x.id === l.id);
    const v = left.get(l.id)!;
    if (v >= l.volumeL) continue; // 손대지 않은 탱크는 그대로
    const r = rest.get(l.id);
    if (v < 1) s.inventory.lots.splice(i, 1);
    else s.inventory.lots[i] = { ...l, volumeL: v, ...(r && l.components?.length ? { components: r } : {}) };
  }
  return { state: s, message: `캐스크 ${filled}개 통입 (${(entry * 100).toFixed(1)}%) — ${recipeName} 탱크를 오래된 순으로 이어 썼다` };
}

/** 원료 비율 LPA 가중 (탱크 합치기 `mergeIntoTank`와 같은 식) */
function mixShares(parts: readonly { share?: Record<string, number>; lpa: number }[]): Record<string, number> | undefined {
  const keys = new Set(parts.flatMap((p) => Object.keys(p.share ?? {})));
  const total = parts.reduce((t, p) => t + p.lpa, 0);
  if (!keys.size || total <= 0) return undefined;
  return Object.fromEntries([...keys].map((k) => [k, parts.reduce((t, p) => t + (p.share?.[k] ?? 0) * p.lpa, 0) / total]));
}

export const PROD_HANDLERS: Handlers<ProdAction> = {
  skipSojuThisMonth: (s, _prev, a) => {
    if (a.on) { s.production.skipSojuMonth = s.month; return { state: s, message: '이번 달 소주 생산을 건너뛴다 — 다음 달부터 다시 만든다' }; }
    delete s.production.skipSojuMonth;
    return { state: s, message: '소주 생산 건너뛰기를 취소했다' };
  },
  archiveProduct: (s, prev, a) => {
    const i = s.commerce.products.findIndex((x) => x.id === a.productId);
    const p = s.commerce.products[i];
    if (!p) return fail(prev, '제품이 없습니다');
    if (p.stockBottles > 0) return fail(prev, `재고가 ${p.stockBottles.toLocaleString()}병 남아 있어 지울 수 없습니다 — 다 판 뒤에 지운다`);
    s.commerce.productArchive.push(toArchiveEntry(p)); // F5d: 아는 품질 사본까지 — 보관 항목은 lifecycle 한 함수로
    s.commerce.products.splice(i, 1);
    dropLots(s, p.id); // F3 — 없는 제품의 병입 로트는 불변식 오류(재고 0이라 보통 비어 있다)
    return { state: s, message: `판매 목록에서 지움 — 「${p.name}」 (판매 기록은 남는다)` };
  },
  unfillCask: (s, prev, a) => {
    const ci = s.inventory.casks.findIndex((c) => c.id === a.caskId);
    const cask = s.inventory.casks[ci];
    if (!cask?.contents) return fail(prev, '원액이 든 통이 없습니다');
    if (cask.owner) return fail(prev, '고객 소유 통입니다');
    const lot = cask.contents;
    // 통입한 달에 샘플도 안 떴으면 통입 취소 — 통은 넣기 전 그대로, 원액은 통 원가 배분만 되돌려 탱크로
    const sameMonth = cask.filledMonth === s.month && !cask.samples && !cask.sampleLog?.length;
    const lpa = lot.volumeL * lot.abv;
    const name = lot.name.split(' → ')[0]!;
    if (sameMonth) {
      const caskShare = CASKS[cask.typeId].price * CASK_COST_SHARE_PER_FILL;
      const costPerLPA = Math.max(0, lot.costPerLPA - (lpa > 0 ? caskShare / lpa : 0));
      // F2 원장 지점 5: 통입 취소 — LPA·목재 개월 그대로, 통값 배분만 되돌린다(로트 원가가 바뀐 만큼)
      s.inventory.lots.push({ ...lot, ...taintField(extractTaint(s, cask)), id: nid(s, 'L'), name: `${name} (통입 취소 ${cask.id})`, costPerLPA, ...(lot.components?.length ? { components: addCost(lot.components, (costPerLPA - lot.costPerLPA) * lpa) } : {}) });
      const { contents: _c, filledMonth: _f, slot: _s, rare: _r, rareKnown: _k, ...rest } = cask;
      s.inventory.casks[ci] = { ...rest, fills: Math.max(0, cask.fills - 1) };
      return { state: s, message: `${cask.id} 통입 취소 — 원액 ${Math.round(lot.volumeL).toLocaleString()}L(${(lot.abv * 100).toFixed(1)}%, 물을 탄 도수)를 탱크로 되돌렸다. 통은 넣기 전 그대로` };
    }
    // 그 뒤에는 옮겨 붓는 것 — 손실 0.75%(피니싱 옮기기와 같다), 통은 한 번 쓴 통이 된다. 원액은 오크·옹기 개월을 지닌 채 탱크에(다시 통입하면 이어서 숙성)
    const kept = 1 - FINISH.lossShare;
    // F2 원장 지점 6: 원액 빼기 — 이동 손실만큼 원가도 함께 나간다(유출 — 피니싱 옮기기 12와 다르다, P-PROD-55 Q2). 목재 개월은 그대로
    // [결정 #382] 아는 오염 통에서 꺼낸 원액은 꼬리표를 지닌다(모르는 오염은 따라가지 않는다 — taintOnExtract)
    s.inventory.lots.push({ ...lot, ...taintField(extractTaint(s, cask)), id: nid(s, 'L'), name: `${name} (${cask.id}에서 뺌)`, volumeL: lot.volumeL * kept, ...(lot.components?.length ? { components: scaleLedger(lot.components, kept, 'leak') } : {}) });
    s.inventory.casks[ci] = emptyCask(cask);
    return { state: s, message: `${cask.id}에서 원액 ${Math.round(lot.volumeL * kept).toLocaleString()}L를 빼 탱크로 옮겼다(손실 ${(FINISH.lossShare * 100).toFixed(2)}%) — 숙성 ${lot.oakMonths}개월은 원액에 남고, 통은 한 번 쓴 통이 된다` };
  },
  renameProduct: (s, prev, a) => {
    const p = s.commerce.products.find((x) => x.id === a.productId);
    if (!p) return fail(prev, '그런 제품이 없습니다');
    const name = a.name.replace(/\s+/g, ' ').trim();
    if (!name) return fail(prev, '이름을 입력하세요');
    if (name.length > PRODUCT_NAME_MAX) return fail(prev, `이름은 ${PRODUCT_NAME_MAX}자까지입니다`);
    if (name === p.name) return { state: s };
    if (s.commerce.products.some((x) => x.id !== p.id && x.name === name)) return fail(prev, `「${name}」은 이미 판매 목록에 있는 이름입니다`);
    const old = p.name;
    p.name = name;
    return { state: s, message: `「${old}」 → 「${name}」 이름을 바꿨다` };
  },
  setHandfillCask: (s, prev, a) => {
    if (!s.production.equipment.some((e) => e.catalogId === HANDFILL.facilityId)) return fail(prev, '핸드필 존부터 지어야 합니다(설비)');
    for (const c of s.inventory.casks) if (c.handfill) delete c.handfill;
    if (a.caskId == null) return { state: s, message: '핸드필 통 지정을 풀었다' };
    const c = s.inventory.casks.find((x) => x.id === a.caskId);
    if (!c) return fail(prev, '그런 통이 없습니다');
    const why = handfillBlocker(s, c);
    if (why) return fail(prev, why);
    c.handfill = true;
    // [결정 #454] 자동 지정이 쓸 「같은 조건」 — 손으로 지정할 때마다 새로 남긴다(handfillBlocker를 지났으니 원액이 든 몰트 · 그레인 나무 통)
    s.inventory.handfillAuto = { ...s.inventory.handfillAuto, last: handfillLikeOf(c as Cask & { contents: SpiritLot }) };
    return { state: s, message: `통 ${c.id}를 핸드필 전용으로 지정 — 다음 달부터 방문객이 담아 간다` };
  },
  setHandfillAuto: (s, prev, a) => {
    if (!s.production.equipment.some((e) => e.catalogId === HANDFILL.facilityId)) return fail(prev, '핸드필 존부터 지어야 합니다(설비)');
    if (!a.on) {
      if (s.inventory.handfillAuto?.last) s.inventory.handfillAuto = { last: s.inventory.handfillAuto.last };
      else delete s.inventory.handfillAuto;
      return { state: s, message: '핸드필 다음 통 자동 지정을 껐다' };
    }
    s.inventory.handfillAuto = { ...s.inventory.handfillAuto, on: true };
    // [P-PROD-93] 조건이 없는 판(#454 전에 지정한 세이브)에서 켜면 지금 지정된 통으로 조건을 채운다 — 조건 없이 고르면 승리 뒤 10년 이상 통도 집었다(PM 11차 163 재현 2026-12-06)
    const now = handfillCask(s);
    if (!s.inventory.handfillAuto.last && now) s.inventory.handfillAuto.last = handfillLikeOf(now);
    const like = s.inventory.handfillAuto.last;
    const cond = like ? `같은 조건(${handfillLikeText(like)} — 통 종류는 같은 것 먼저)` : '화면 추천 통과 같은 순서';
    if (now) return { state: s, message: `핸드필 다음 통 자동 지정 켬 — 지금 통이 비면 ${cond}으로 고른다(보호 태그 · 12년 후보는 쓰지 않는다 · 띠 정책을 지킨다)` };
    const got = assignAutoHandfill(s);
    return { state: s, message: got ? `핸드필 다음 통 자동 지정 켬 — 지금 비어 있어 바로 지정: ${got}` : `핸드필 다음 통 자동 지정 켬 — ${cond}의 통이 지금은 없다. 생기면 다음 진행 때 고른다` };
  },
  setAutoFill: (s, _prev, a) => {
    if (!a.settings) { delete s.inventory.autoFill; return { state: s, message: '자동 통입을 껐다' }; }
    const x = a.settings;
    const clean: AutoFillSettings = {};
    if (x.everyMonths && [3, 6].includes(x.everyMonths)) clean.everyMonths = x.everyMonths;
    const kinds = [...new Set(x.kinds ?? [])].filter((k) => k === 'malt' || k === 'grain');
    // [결정 #425] 소주 → 옹기는 켜야 동작 · v16만. 몰트 · 그레인을 고르지 않은 채 소주만 넣으면 몰트 · 그레인은 넣지 않는다(kinds = ['soju'])
    const soju = rulesVersionOf(s) !== 'legacy-v15' && (x.kinds ?? []).includes('soju');
    if (soju) clean.kinds = [...(x.kinds?.some((k) => k === 'malt' || k === 'grain') ? kinds : []), 'soju'];
    else if (kinds.length === 1) clean.kinds = kinds;
    if (x.prefer === 'used') clean.prefer = 'used';
    if (x.entryAbv != null && x.entryAbv >= 0.4 && x.entryAbv <= 0.75 && Math.abs(x.entryAbv - 0.635) > 1e-9) clean.entryAbv = Math.round(x.entryAbv * 1000) / 1000;
    // [결정 #462 R3] 원액별 통 고르기 — v16만 · 몰트 · 그레인 · 나무 통 종류만. 비운 칸(아무 통 · 설정 순서)은 적지 않는다
    if (rulesVersionOf(s) !== 'legacy-v15' && x.casksFor) {
      const out: NonNullable<AutoFillSettings['casksFor']> = {};
      for (const kind of ['malt', 'grain'] as const) {
        const p = x.casksFor[kind];
        if (!p) continue;
        const types = [...new Set(p.types ?? [])].filter((t) => CASKS[t] && (CASKS[t].material ?? 'wood') === 'wood');
        const pick = { ...(types.length ? { types } : {}), ...(p.prefer === 'new' || p.prefer === 'used' ? { prefer: p.prefer } : {}) };
        if (Object.keys(pick).length) out[kind] = pick;
      }
      // [결정 #470 R8] 「소주 → 나무 통」 — 키가 있으면 켬(기본 끔). 한 번에 채울 통 수는 늘 적는다(1 ~ 10 · 기본 1)
      const sj = x.casksFor.soju;
      if (sj) {
        const types = [...new Set(sj.types ?? [])].filter((t) => CASKS[t] && (CASKS[t].material ?? 'wood') === 'wood');
        const max = Math.floor(sj.maxCasks ?? SOJU_WOOD.defaultMaxCasks);
        out.soju = { ...(types.length ? { types } : {}), ...(sj.prefer === 'new' || sj.prefer === 'used' ? { prefer: sj.prefer } : {}), maxCasks: Number.isFinite(max) ? Math.max(1, Math.min(SOJU_WOOD.maxCasksLimit, max)) : SOJU_WOOD.defaultMaxCasks };
      }
      if (Object.keys(out).length) clean.casksFor = out;
    }
    s.inventory.autoFill = clean;
    return { state: s };
  },
  setAgePolicy: (s, prev, a) => {
    if (rulesVersionOf(s) === 'legacy-v15') return fail(prev, '띠 정책은 새 판에서만 정한다');
    if (a.policy === null) { delete s.inventory.agePolicy; return { state: s, message: '띠 정책 끔 — 자동 납품이 모든 띠의 통을 쓴다(통 범위 · 보호 태그는 그대로)' }; }
    const out: AgePolicy = {};
    for (const [id, rule] of Object.entries(a.policy)) {
      if (!AGE_BANDS.some((b) => b.id === id)) return fail(prev, `알 수 없는 띠: ${id}`);
      if (!rule) continue;
      if (rule.auto === 'off') out[id as AgeBandId] = { auto: 'off' };
      else if (rule.auto === 'keep') {
        const keep = Math.floor(rule.keep);
        if (!(keep >= 0 && keep <= 200)) return fail(prev, '남길 통 수는 0 ~ 200');
        if (keep > 0) out[id as AgeBandId] = { auto: 'keep', keep };
      } else return fail(prev, '띠 규칙은 「쓰지 않음」 · 「n통 남김」 가운데 고른다');
    }
    if (Object.keys(out).length) s.inventory.agePolicy = out;
    else delete s.inventory.agePolicy;
    const text = AGE_BANDS.filter((b) => out[b.id]).map((b) => `${b.label} ${agePolicyRuleText(out[b.id])}`).join(' · ');
    return { state: s, message: `띠 정책 — ${text || '제한 없음'} (자동 납품만 지킨다 · 손 병입 · 맡기기는 그대로)` };
  },
  setAutoSample: (s, _prev, a) => {
    const x = a.settings;
    const clean: AutoSampleSettings = {};
    if (x.off) clean.off = true;
    if (x.groups?.length && x.groups.length < 3) clean.groups = [...new Set(x.groups)].filter((g) => g === 'whisky' || g === 'spirit' || g === 'soju');
    if (x.minAgeMonths && x.minAgeMonths > 0) clean.minAgeMonths = Math.floor(x.minAgeMonths);
    if (x.minGapMonths && x.minGapMonths > 0) clean.minGapMonths = Math.floor(x.minGapMonths);
    if (x.maxPerMonth && x.maxPerMonth > 0) clean.maxPerMonth = Math.floor(x.maxPerMonth);
    if (Object.keys(clean).length) s.inventory.autoSample = clean; else delete s.inventory.autoSample;
    return { state: s };
  },
  setAutoRestock: (s, prev, a) => {
    const p = s.commerce.products.find((x) => x.id === a.productId);
    if (!p) return fail(prev, '제품이 없습니다');
    if (a.months == null) { delete p.autoRestock; return { state: s, message: `${p.name} 자동 납품 끔` }; }
    if (!autoRestockSupported(p, s)) return fail(prev, `이 제품은 자동 납품을 쓸 수 없습니다 (소주·진·고량주·싱글 몰트·그레인 위스키${rulesVersionOf(s) !== 'legacy-v15' ? '·뉴본(통에서 쉬지 않은 몰트 스피릿)' : ''}만, 면세 한정판 제외)`);
    if (!(AUTO_RESTOCK_MONTHS as readonly number[]).includes(a.months)) return fail(prev, '유지 개월분은 1·2·3·6 중에서 고른다');
    p.autoRestock = a.months;
    // [결정 #392] 채울 원액 — 보충으로 제품 값이 바뀌어도 따른다. 옹기 · 오크는 n개월 이상(1개월↑), 탱크는 0
    if (a.source !== undefined) {
      if (a.source === null) delete p.autoRestockSource;
      else if (isWhiskyCategory(p.category)) {
        // [결정 #399] 위스키 — 통 범위(하한 ~ 상한) · 통 종류. 옛 하한(#267)은 지운다(이 값이 먼저)
        if (!autoRestockRangeSelectable(s, p)) return fail(prev, '통 범위는 새 판의 싱글 몰트 · 그레인 위스키 제품에서 고른다');
        const r = wholeRange(s, a.source);
        if (typeof r === 'string') return fail(prev, r);
        p.autoRestockSource = r;
        delete p.autoRestockMinMonths;
      } else {
        if (!autoRestockSourceSelectable(s, p)) return fail(prev, '채울 원액은 소주 · 진 · 고량주 제품에서만 고른다(새 판)');
        const { vessel } = a.source;
        const months = Math.floor(a.source.months);
        if (vessel !== 'tank' && vessel !== 'onggi' && vessel !== 'oak') return fail(prev, '채울 원액은 탱크 · 옹기 · 오크 가운데 고른다');
        if (vessel !== 'tank' && !(months >= 1 && months <= 120)) return fail(prev, '옹기 · 오크는 1 ~ 120개월 이상 쉰 통으로 고른다');
        p.autoRestockSource = { vessel, months: vessel === 'tank' ? 0 : months };
      }
    }
    // 쓸 통의 최소 숙성 (#267) — 위스키만, 법정 숙성 이상. 표기보다 높게도 된다(#297 ②). null/표기와 같으면 기본(표기)
    const range = whiskyRange(s, p);
    if (a.minMonths != null && a.source === undefined && range) {
      // [결정 #399] 통 범위를 고른 제품 — 옛 하한 고르기는 범위의 하한을 바꾼다
      const r = wholeRange(s, { ...range, months: a.minMonths });
      if (typeof r === 'string') return fail(prev, r);
      p.autoRestockSource = r;
    } else if (a.minMonths !== undefined && isWhiskyCategory(p.category)) {
      const legal = whiskyMinMonths(regionOf(s).whisky);
      const label = p.ageYears ? p.ageYears * 12 : legal;
      if (a.minMonths == null || Math.floor(a.minMonths) === label) delete p.autoRestockMinMonths;
      else if (a.minMonths < legal) return fail(prev, `위스키 통은 법정 숙성 ${legal}개월 이상이어야 합니다`);
      else p.autoRestockMinMonths = Math.floor(a.minMonths);
    }
    const wr = whiskyRange(s, p);
    if (wr) return { state: s, message: `${p.name} 자동 납품 — 목재 ${wr.months}개월 이상${wr.maxMonths != null ? ` ~ ${wr.maxMonths}개월 이하` : ''}${wr.caskTypes?.length ? ` · ${wr.caskTypes.map((t) => CASKS[t]?.nameKo ?? t).join(' · ')}` : ''} 통만, 어린 통부터 쓴다${agePolicyOf(s) ? ' (띠 정책도 지킨다)' : ''}` };
    if (p.autoRestockMinMonths != null) return { state: s, message: `${p.name} 자동 납품 — ${Math.floor(p.autoRestockMinMonths / 12)}년(${p.autoRestockMinMonths}개월) 이상 통부터 쓴다. ${p.autoRestockMinMonths > (p.ageYears ? p.ageYears * 12 : whiskyMinMonths(regionOf(s).whisky)) ? '표기보다 오래된 통만 쓴다 — 표기는 그대로이고, 더 어린 통은 표기가 긴 제품 몫으로 남는다' : '표기보다 어린 통이 섞이면 보충 때 표기가 그만큼 내려간다'}` };
    const vn = autoRestockVesselNeed(s, p);
    return { state: s, message: `${p.name} 자동 납품 켬 — 매달 판매 전에 재고를 약 ${autoRestockMonths(p)}개월분으로 채운다${p.ageYears ? ` (${p.ageYears}년 이상 숙성 통만, 표기에 가까운 통부터)` : isWhiskyCategory(p.category) ? ' (법정 숙성 이상 통만, 어린 통부터)' : vn ? ` (${vn.vessel === 'onggi' ? '옹기' : '오크 통'}에서 ${vn.months}개월 이상 쉰 같은 레시피 통만 — 탱크로 대신하지 않는다)` : ' (탱크 원액, 먼저 만든 것부터)'}` };
  },
  setAutoPrice: (s, prev, a) => {
    const p = s.commerce.products.find((x) => x.id === a.productId);
    if (!p) return fail(prev, '제품이 없습니다');
    if (p.dutyFreeOnly) return fail(prev, '면세 한정판은 자동 가격을 쓸 수 없습니다');
    if (!a.on) { delete p.autoPrice; return { state: s, message: `${p.name} 자동 가격 끔 — 지금 값 ${p.price.toLocaleString()}원 유지` }; }
    const first = resetFirstPriceOnAuto(p, currentSuggested(s, p)); // 결정 #304 — 첫 출고가 ×n은 수동 가격 판에만 (PROD 대행)
    const base = p.price; // 되돌린 직후 값(기준가) — 아래 bestAutoPrice가 값을 다시 고르기 전에 잡는다
    const wasOn = !!p.autoPrice; // 꺼져 있다 켜면 지난 배수(lastFactor)를 버린다 — setPricePolicy와 같은 규칙(10차 판 뒤 묶음 ①)
    p.autoPrice = true;
    if (p.pricePolicy && (p.pricePolicy.mode !== 'turnover' || !wasOn)) { const { lastFactor: _drop, ...rest } = p.pricePolicy; void _drop; p.pricePolicy = { ...rest, mode: 'turnover' }; } // 옛 명령 = A 현금회전 ([결정 #291])
    const v = bestAutoPrice(s, p);
    if (v != null) p.price = v;
    // 첫 출고가를 기준가로 되돌렸으면 알린다(결정 #304 — 켜는 순간 값이 내려가 보이는 이유)
    const reset = first != null ? ` · 첫 출고가 ${first.toLocaleString()}원 → 기준가 ${base.toLocaleString()}원에서 시작` : '';
    return { state: s, message: `${p.name} 자동 가격 켬 — 매달 이번 달 이익이 가장 큰 값으로 (지금 ${p.price.toLocaleString()}원${reset})` };
  },
  setOrder: (s, prev, a) => {
    const recipe = s.production.recipes.find((r) => r.id === a.recipeId);
    if (!recipe) return fail(prev, '레시피가 없습니다');
    if (a.batchesPerMonth > 0 && isLocked(s, `kind:${recipe.kind}`)) return fail(prev, LOCKED_MESSAGE);
    const n = Math.max(0, Math.min(60, Math.floor(a.batchesPerMonth)));
    s.production.orders = s.production.orders.filter((o) => o.recipeId !== a.recipeId);
    if (n > 0) s.production.orders.push({ recipeId: a.recipeId, batchesPerMonth: n });
    return { state: s };
  },
  saveRecipe: (s, prev, a) => {
    if (isLocked(s, `kind:${a.recipe.kind}`)) return fail(prev, LOCKED_MESSAGE);
    const errs = validateRecipe(s, { ...a.recipe, id: a.recipe.id ?? 'new' } as Recipe);
    if (errs.length) return fail(prev, errs.join(' / '));
    if (a.recipe.id) {
      const idx = s.production.recipes.findIndex((r) => r.id === a.recipe.id);
      if (idx < 0) return fail(prev, '레시피가 없습니다');
      s.production.recipes[idx] = { ...(a.recipe as Recipe) };
    } else s.production.recipes.push({ ...a.recipe, id: nid(s, 'R') } as Recipe);
    return { state: s, message: '레시피를 저장했습니다' };
  },
  deleteRecipe: (s, _prev, a) => {
    s.production.recipes = s.production.recipes.filter((r) => r.id !== a.recipeId);
    s.production.orders = s.production.orders.filter((o) => o.recipeId !== a.recipeId);
    return { state: s };
  },
  buyEquipment: (s, prev, a) => {
    const def = EQUIPMENT[a.catalogId];
    if (!def) return fail(prev, '알 수 없는 설비');
    if (isLocked(s, `facility:${def.id}`)) return fail(prev, LOCKED_MESSAGE);
    if ((def.kind === 'visitor' || def.kind === 'facility') && def.requires && !s.production.equipment.some((e) => e.catalogId === def.requires)) return fail(prev, `${EQUIPMENT[def.requires]?.nameKo}부터 지어야 합니다`);
    if ((def.kind === 'visitor' || def.kind === 'facility') && s.production.equipment.some((e) => e.catalogId === def.id)) return fail(prev, '이미 있습니다');
    if (def.kind === 'facility' && def.regions && !def.regions.includes(s.regionId)) return fail(prev, '이 지역에서는 해당 없는 설비입니다');
    // 입지 건설비·땅값 반영 (결정 #86)
    const cost = equipmentCost(s, def);
    if (s.finance.cash < cost) return fail(prev, '현금이 부족합니다');
    s.finance.cash -= cost;
    s.production.equipment.push({ id: nid(s, 'E'), catalogId: def.id, readyMonth: s.month + def.leadMonths, boughtMonth: s.month, ...(def.kind === 'still' ? { feintsLPA: 0 } : {}) }); // boughtMonth: #388 ① G4 감가 나이(ARCH 코어 PR · PROD 동의)
    return { state: s, message: `${def.nameKo} 발주 — ${def.leadMonths}개월 후 설치` };
  },
  refitStill: (s, prev, a) => {
    const plan = refitPlan(s, a.equipmentId, a.shape);
    if (plan.blocker) return fail(prev, plan.blocker);
    const inst = s.production.equipment.find((e) => e.id === a.equipmentId)!;
    const def = EQUIPMENT[inst.catalogId] as Extract<(typeof EQUIPMENT)[string], { kind: 'still' }>;
    s.finance.cash -= plan.cost;
    const shape: StillShape = { body: a.shape.body, lineArm: a.shape.lineArm, option: a.shape.option, condenser: a.shape.condenser };
    // 양파형을 기본 조합으로 되돌리면 필드를 지운다 — 카탈로그 값과 같다(증류 바이트 동일). 랜턴형은 톨의 가벼운 향 배수가 카탈로그에 없어 필드로 남긴다
    if (def.stillType === 'pot_onion' && sameShape(shape, catalogShapeOf(def))) delete inst.stillShape;
    else inst.stillShape = shape;
    inst.readyMonth = s.month + plan.months;
    inst.refitUntil = inst.readyMonth;
    const what = plan.parts.map((k) => `${STILL_PART_NAMES[k]} ${STILL_PART_LABELS[k][shape[k] as never]}`).join(' · ');
    return { state: s, message: `${def.nameKo} 개조 — ${what} · ${plan.months}개월 공사(그동안 증류 정지)` };
  },
  buyCasks: (s, prev, a) => {
    const def = CASKS[a.caskType];
    const qty = Math.max(1, Math.floor(a.qty));
    if (!def) return fail(prev, '알 수 없는 캐스크');
    // [결정 #360] 칸으로 센다(v16 캠페인 400L↑ 2칸 · 옛 판 · 샌드박스는 통 = 칸이라 그대로)
    const pending = pendingOrderSlots(s);
    if (slotsUsed(s) + pending + slotsFor(s, a.caskType, qty) > warehouseCapacity(s)) return fail(prev, `숙성고 용량 부족 (${slotsUsed(s)}+주문 ${pending}/${warehouseCapacity(s)})`);
    // [결정 #393 N1] 리필(한 번 쓴 통) — ex-버번만 · v16만 · 열리는 달부터. 도착하면 채웠다 뺀 통과 같다(step 도착 · maturation.refillState)
    const refill = !!a.refill;
    if (refill) {
      const block = refillBlocker(s, a.caskType);
      if (block) return fail(prev, block);
    }
    const unit = refill ? refillUnitPrice(s) : Math.round(regionalCaskPrice(s, def.id) * mod(s, `cask:${def.id}`));
    if (s.finance.cash < unit * qty) return fail(prev, '현금이 부족합니다');
    s.finance.cash -= unit * qty;
    // 쿠퍼리지 정상 주문: 카탈로그가, 2개월 뒤 도착 (결정 #66)
    s.inventory.caskOrders.push({ id: nid(s, 'O'), typeId: a.caskType, qty, arriveMonth: s.month + cooperageLeadMonths(s), source: refill ? 'refill' : 'cooperage' }); // F6b: 납기 손잡이(Normal 2개월 그대로)
    return { state: s, message: `${refill ? REFILL_NAME : def.nameKo} ${qty}개 쿠퍼리지 주문 — ${cooperageLeadMonths(s)}개월 뒤 도착${onggiBuyNote(s, def.material)}` };
  },
  buySpotCasks: (s, prev, a) => {
    const def = CASKS[a.caskType];
    const qty = Math.max(1, Math.floor(a.qty));
    if (!def) return fail(prev, '알 수 없는 캐스크');
    if (slotsUsed(s) + slotsFor(s, a.caskType, qty) > warehouseCapacity(s)) return fail(prev, `숙성고 용량 부족 (${slotsUsed(s)}/${warehouseCapacity(s)})`); // #360 칸
    const unit = Math.round(regionalCaskPrice(s, def.id) * mod(s, `cask:${def.id}`) * CASK_MARKET.spotPremium);
    if (s.finance.cash < unit * qty) return fail(prev, '현금이 부족합니다');
    s.finance.cash -= unit * qty;
    // 구매 난수는 "이 달 n번째 즉시 구매" 단위 (#290 B1-8 S1) — 예전 키(nextId)는 태그 만들기 같은 무관한 명령으로도 바뀌었다
    const n = s.inventory.spotBuys?.month === s.month ? s.inventory.spotBuys.n : 0;
    s.inventory.spotBuys = { month: s.month, n: n + 1 };
    const rng = rngFor(s.seed, s.month, `spot:${s.month}:${n}`);
    const observe = Math.max(0, ...staffOf(s, 'warehouse').map((x) => x.stats.a));
    let duds = 0;
    for (let i = 0; i < qty; i++) {
      const c = emptyCaskOf(s, a.caskType);
      if (rng.chance(CASK_MARKET.spotDudChance)) {
        // 골빈 통: 3~4필, 활성도 바닥
        c.fills = rng.int(3, 4); c.activity = rng.range(0.15, 0.35); c.seasoning *= 0.3; duds++;
      } else { c.fills = 1; c.activity = def.activity * rng.range(0.8, 0.95); c.seasoning *= 0.8; }
      // 숙성고 QC의 관찰 스탯이 높으면 입고 때 상태를 알아본다
      c.activityKnown = rng.chance(observe / 120);
      s.inventory.casks.push(c);
    }
    return { state: s, message: `스팟 마켓에서 ${def.nameKo} ${qty}개 즉시 매입 (개당 ${unit.toLocaleString()}원)${duds && observe >= 60 ? ` — QC가 의심스러운 통 ${duds}개를 지적` : ''}${onggiBuyNote(s, def.material)}` };
  },
  orderSeasoning: (s, prev, a) => {
    const def = CASKS[a.caskType];
    const qty = Math.max(1, Math.floor(a.qty));
    if (!def) return fail(prev, '알 수 없는 캐스크');
    // #355: 계약은 버번 · 셰리 계열만(배럴 · 벗 · 혹스헤드) — 와인 · 포트는 그 업계에서 쓰던 통을 사 오는 것이라 계약이 없다
    if (!SEASONING_CONTRACT.includes(def.seasoningType)) return fail(prev, '시즈닝 계약은 버번·셰리 캐스크만 할 수 있습니다');
    const pending = pendingOrderSlots(s); // #360 칸
    if (slotsUsed(s) + pending + slotsFor(s, a.caskType, qty) > warehouseCapacity(s)) return fail(prev, '숙성고 용량 부족');
    // 시즈닝 계약가는 시장가와 무관하게 계약 시점의 카탈로그가 기준 → 셰리통 파동 헤지
    const unit = Math.round(regionalCaskPrice(s, def.id) * CASK_MARKET.seasoningCostFactor);
    if (s.finance.cash < unit * qty) return fail(prev, '현금이 부족합니다');
    s.finance.cash -= unit * qty;
    s.inventory.caskOrders.push({ id: nid(s, 'O'), typeId: a.caskType, qty, arriveMonth: s.month + CASK_MARKET.seasoningMonths, source: 'seasoning' });
    return { state: s, message: `${def.seasoningType === 'sherry' ? '셰리 보데가' : '버번 증류소'}와 시즈닝 계약 ${qty}통 — ${CASK_MARKET.seasoningMonths}개월 뒤 최상급 캐스크로 도착 (개당 ${unit.toLocaleString()}원)` };
  },
  sellUsedCask: (s, prev, a) => {
    const ci = s.inventory.casks.findIndex((c) => c.id === a.caskId);
    const cask = s.inventory.casks[ci];
    if (!cask) return fail(prev, '캐스크가 없습니다');
    if (cask.contents) return fail(prev, '빈 캐스크만 팔 수 있습니다');
    if (vesselMaterial(cask) !== 'wood') return fail(prev, '옹기는 중고 캐스크 시장에 팔 수 없습니다');
    if (cask.fills < 1) return fail(prev, '한 번도 쓰지 않은 통은 중고로 팔 수 없습니다');
    const price = usedCaskPrice(cask);
    s.finance.cash += price;
    s.inventory.casks.splice(ci, 1);
    return { state: s, message: `중고 캐스크 ${cask.id}를 럼·테킬라·수제 맥주 양조장에 ${price.toLocaleString()}원에 매각` };
  },
  rotateWarehouse: (s, prev, a) => {
    const r = rotateWarehouse(s, a.warehouseId);
    if (r.error) return fail(prev, r.error);
    return { state: s, message: `캐스크 ${r.moved}개 로테이션 (상하단 교체)` };
  },
  dumpCask: (s, prev, a) => {
    const ci = s.inventory.casks.findIndex((c) => c.id === a.caskId);
    const cask = s.inventory.casks[ci];
    if (!cask?.contents) return fail(prev, '원액이 든 캐스크가 없습니다');
    if (cask.owner) return fail(prev, '고객 소유 캐스크입니다');
    const { contents: _c, contamination: _t, contaminationKnown: _k, slot: _s, ...rest } = cask;
    s.inventory.casks[ci] = { ...rest, activity: cask.contamination ? cask.activity * 0.5 : cask.activity };
    return { state: s, message: `캐스크 ${cask.id} 원액 폐기${cask.contamination ? ' — 오염 통은 활성도 절반' : ''}` };
  },
  fillCasks: (s, prev, a) => {
    if (a.lotIds && new Set(a.lotIds).size > 1) return fillCasksFromTanks(s, prev, a.lotIds, a.caskIds, a.entryAbv, a.warehouseId);
    const lotIdx = s.inventory.lots.findIndex((l) => l.id === a.lotId);
    if (lotIdx < 0) return fail(prev, '원액이 없습니다');
    const lot = s.inventory.lots[lotIdx]!;
    const entry = Math.min(a.entryAbv, lot.abv);
    if (entry < 0.4) return fail(prev, '통입 도수는 40% 이상이어야 합니다');
    let lotLeftL = lot.volumeL;
    let filled = 0;
    let restLedger = lot.components?.length ? lot.components : undefined; // F2 원장 지점 4: 통마다 떼어 내고 남은 탱크 몫
    const slots = new SlotIndex(s); // 연달아 자리 배정 — 한 번 세고 갱신 (O(n²) 방지)
    for (const id of a.caskIds) {
      const ci = s.inventory.casks.findIndex((c) => c.id === id);
      const cask = s.inventory.casks[ci];
      if (!cask || cask.contents || lotLeftL < 1) continue;
      if (usesObservedValuation(s) ? cask.contaminationKnown : cask.contamination) continue; // F5b #310 2단계: 새 판은 아는 오염만 건너뛴다(모르는 오염 통에 넣는 것이 규칙). 옛 판은 숨은 값 그대로(바이트 동일)
      const caskLPA = cask.sizeL * entry;
      const needL = caskLPA / lot.abv;
      const useL = Math.min(needL, lotLeftL);
      const lpa = useL * lot.abv;
      // F2 원장 지점 4: 쓴 리터 비율로 분할(손실 아님) + 통값 배분을 그 통의 구성 원액에(LPA 비율)
      let caskLedger: ReturnType<typeof addCost> | undefined;
      if (restLedger) { const [take, rest] = splitLedger(restLedger, useL / lotLeftL); caskLedger = take; restLedger = rest; }
      lotLeftL -= useL;
      // 캐스크 원가의 일부를 이번 회차 원액 원가에 배분
      const caskShare = CASKS[cask.typeId].price * CASK_COST_SHARE_PER_FILL;
      // 레어 캐스크 (결정 #124 P8): 통입할 때 정해지는 숨김값 — 캐스크·회차마다 고정된 난수
      const rare = rngFor(s.seed, 0, `rare:${cask.id}:${cask.fills + 1}`).chance(RARE.chance);
      s.inventory.casks[ci] = {
        ...cask, fills: cask.fills + 1, filledMonth: s.month, rare: rare || undefined, rareKnown: undefined, samples: undefined, labAnalyzed: undefined,
        contents: { ...lot, id: nid(s, 'L'), name: `${lot.name} → ${cask.id}`, volumeL: lpa / entry, abv: entry, costPerLPA: lot.costPerLPA + caskShare / lpa, ...(caskLedger ? { components: addCost(caskLedger, caskShare) } : {}) },
      };
      s.inventory.casks[ci]!.slot = undefined;
      assignSlot(s, s.inventory.casks[ci]!, a.warehouseId, slots);
      filled++;
    }
    if (!filled) return fail(prev, '채울 수 있는 빈 캐스크가 없습니다 (오염 통은 재탄화해야 다시 쓸 수 있다)');
    if (lotLeftL < 1) s.inventory.lots.splice(lotIdx, 1);
    else s.inventory.lots[lotIdx] = { ...lot, volumeL: lotLeftL, ...(restLedger ? { components: restLedger } : {}) };
    return { state: s, message: `캐스크 ${filled}개 통입 (${(entry * 100).toFixed(1)}%)` };
  },
  rechar: (s, prev, a) => {
    const ci = s.inventory.casks.findIndex((c) => c.id === a.caskId);
    const cask = s.inventory.casks[ci];
    if (!cask) return fail(prev, '캐스크가 없습니다');
    if (cask.contents) return fail(prev, '빈 캐스크만 재탄화할 수 있습니다');
    if (vesselMaterial(cask) !== 'wood') return fail(prev, '나무 캐스크만 재탄화할 수 있습니다');
    if (cask.recharCount >= MAX_RECHAR) return fail(prev, `재탄화는 최대 ${MAX_RECHAR}회`);
    if (s.finance.cash < RECHAR_COST) return fail(prev, '현금이 부족합니다');
    s.finance.cash -= RECHAR_COST;
    s.inventory.casks[ci] = recharCask(cask);
    return { state: s, message: '재탄화 완료' };
  },
  bottle: (s, prev, a) => {
    // 새 제품 첫 값 = 기준가 × 기본 정책 배수 n ([결정 #290] B1-4, MKT 대행) — 옵션이 정했으면 그 값
    const res = executeBlend(s, a.components, { firstPriceFactor: DEFAULT_POLICY_N, ...a.options });
    if (res.error) return fail(prev, res.error);
    // 핸드필 지정 통을 병입으로 비웠다 — emptyCask가 핸드필 표시를 조용히 지운다(9차 중간 기록: 지정 통 K306이 메모 없이 끝남, PM 2026-11-24) → 결과 메시지에 남긴다
    const hfEmptied = prev.inventory.casks.filter((c) => c.handfill && c.contents && !s.inventory.casks.find((x) => x.id === c.id)?.contents).map((c) => c.id);
    // 문구는 "핸드필 "으로 시작하고 "비었다"를 포함한다 — 소식 창(TurnBrief `^핸드필 .*비었다`)이 결산 메모로 옮겨지면 그달에 줍는다(ARCH P-ARCH-83)
    const hfNote = hfEmptied.length ? `핸드필 통 ${hfEmptied.join(' · ')}이 병입으로 비었다 — 다음 핸드필 통을 지정하세요` : '';
    // 다음 결산 메모에도 남긴다(코어 #916 queueReportNote) — 그달 소식 창(TurnBrief `^핸드필 .*비었다`)과 결산 기록에 남는다
    if (hfNote) queueReportNote(s, hfNote);
    // 기존 제품 재고 보충 (#186) — 몇 병을 더했고 품질이 어떻게 됐는지
    if (a.options.restockId) {
      const before = prev.commerce.products.find((x) => x.id === a.options.restockId)!;
      const added = res.product!.stockBottles - before.stockBottles;
      return { state: s, message: [`${res.product!.name} 재고 보충 +${added.toLocaleString()}병 (재고 ${res.product!.stockBottles.toLocaleString()}병) · 품질 ${qText(prev, before)} → ${qText(s, res.product!)} (재고 가중 평균)`, ...(res.reveal?.notes ?? []), ...(hfNote ? [hfNote] : [])].join(' · ') };
    }
    return { state: s, message: [bottleMessage(res.product!, res.reveal), ...(hfNote ? [hfNote] : [])].join(' · ') };
  },
  sampleCask: (s, prev, a) => {
    const cap = samplingCapacity(s) - s.inventory.samplesThisMonth;
    const casks = a.caskIds.map((id) => s.inventory.casks.find((c) => c.id === id)).filter((c): c is Cask => !!c?.contents && (c.samples ?? 0) < SAMPLING.maxSamples);
    if (!casks.length) return fail(prev, '샘플을 뜰 캐스크가 없습니다 (빈 통이거나 이미 충분히 샘플링했다)');
    if (casks.length > cap) return fail(prev, `이번 달 샘플링 여력 부족 (${Math.max(0, cap)}회 남음) — 마스터 블렌더를 두면 늘어난다`);
    const blender = blenderOf(s);
    // 1통씩: 횟수·원액 손실·읽기 기록·레어 판정 (자동 샘플과 같은 함수)
    const found = casks.filter((c) => takeSample(s, c, blender, lotQuality)).map((c) => c.id);
    s.inventory.samplesThisMonth += casks.length;
    s.finance.cash -= casks.length * SAMPLING.cost;
    return { state: s, message: `캐스크 ${casks.length}개 샘플링${found.length ? ` — 레어 캐스크 발견: ${found.join(', ')}` : ''}` };
  },
  transferCask: (s, prev, a) => {
    // 피니싱 (PRD §5.2, #158) — 원액을 빈 시즈닝 캐스크로 옮긴다. 손실 0.75%, 숙성 연수는 최초 통입 기준
    const fi = s.inventory.casks.findIndex((c) => c.id === a.fromCaskId);
    const ti = s.inventory.casks.findIndex((c) => c.id === a.toCaskId);
    const from = s.inventory.casks[fi];
    const to = s.inventory.casks[ti];
    if (!from?.contents) return fail(prev, '옮길 원액이 든 캐스크가 없습니다');
    if (from.owner) return fail(prev, '고객 소유 캐스크입니다');
    if (!to || to.contents) return fail(prev, '빈 캐스크로만 옮길 수 있습니다');
    if (usesObservedValuation(s) ? to.contaminationKnown : to.contamination) return fail(prev, '이 통은 쓸 수 없습니다 (오염 통은 재탄화해야 다시 쓸 수 있다)'); // F5b: 새 판은 아는 오염만
    if (!canFinishInto(to.typeId)) return fail(prev, '피니싱은 버번·셰리 시즈닝 캐스크로만 할 수 있습니다 (다른 캐스크는 테크 WHI-3 해금 후)');
    if (to.typeId === from.typeId) return fail(prev, '같은 종류의 캐스크로는 피니싱이 되지 않습니다');
    const lot = from.contents;
    if (finishCount(lot) >= FINISH.maxFinishes) return fail(prev, '피니싱은 한 번만 할 수 있습니다 (더블 캐스크는 테크 WHI-3 해금 후)');
    const keep = 1 - FINISH.lossShare;
    const volumeL = lot.volumeL * keep;
    if (volumeL > to.sizeL) return fail(prev, `원액 ${Math.round(volumeL)}L가 ${CASKS[to.typeId].nameKo}에 다 들어가지 않습니다`);
    const lpa = volumeL * lot.abv;
    // 원가: 손실만큼 LPA당 원가가 오르고, 통입처럼 캐스크 원가 일부를 배분한다
    const caskShare = CASKS[to.typeId].price * CASK_COST_SHARE_PER_FILL;
    s.inventory.casks[ti] = {
      ...to, fills: to.fills + 1, filledMonth: s.month, slot: from.slot, rare: undefined, rareKnown: undefined, samples: undefined, sampleLog: undefined, labAnalyzed: undefined,
      // F2 원장 지점 12: 피니싱 옮기기 — 이동 손실은 원가를 남기고(보존) 새 통값 배분을 더한다. 목재 개월은 그대로 이어서 센다(#308 목재 구간의 실제 합)
      // [결정 #382] 아는 오염 원액은 옮겨도 꼬리표가 따라간다(9차: K11 → K675에서 「오염」 표시가 사라졌다)
      contents: { ...lot, ...taintField(extractTaint(s, from)), name: `${lot.name} → ${to.id}`, volumeL, costPerLPA: lot.costPerLPA / keep + caskShare / lpa, caskHistory: historyAfterTransfer(lot, from.typeId, to.typeId, s.month, from.id, to.id), ...(lot.components?.length ? { components: addCost(scaleLedger(lot.components, keep, 'preserve'), caskShare) } : {}) },
    };
    s.inventory.casks[fi] = emptyCask(from);
    return { state: s, message: `${from.id} → ${to.id} ${finishLabel(to.typeId)} 시작 (손실 ${(lot.volumeL - volumeL).toFixed(1)}L) — 권장 ${FINISH.recommendedMonths[0]}~${FINISH.recommendedMonths[1]}개월` };
  },
  labAnalyze: (s, prev, a) => {
    const casks = a.caskIds.map((id) => s.inventory.casks.find((c) => c.id === id)).filter((c): c is Cask => !!c?.contents && !c.labAnalyzed);
    if (!casks.length) return fail(prev, '분석할 캐스크가 없습니다');
    // 분석은 떠 간 시료로 한다 → 이번 읽기를 기록으로 남긴다(피트·우디는 정확, 나머지 축은 지금 샘플 횟수의 읽기 오차). 샘플 횟수·월 여력은 쓰지 않는다 (#157)
    for (const c of casks) { c.labAnalyzed = true; recordSample(s, c, lotQuality(c.contents!)); }
    s.finance.cash -= casks.length * LAB.cost;
    return { state: s, message: `실험실 분석 ${casks.length}건 — 피트·우디는 이제 정확히 안다(분석 결과를 샘플 기록에 남겼다)` };
  },
  delegateBlend: (s, prev, a) => {
    if (a.player) {
      // [결정 #371] 「내 조건」 — 숙성 범위 안 통만, 그 통들의 샘플 기록으로 만든 목표에 맞춘다. 블렌딩 목표 채점(#124)은 없다(targetId 없음)
      const { focus, ...range } = a.player;
      if (!PLAYER_FOCI.includes(focus)) return fail(prev, '향미 목표를 고르세요');
      if (range.minMonths != null && range.maxMonths != null && range.minMonths > range.maxMonths) return fail(prev, '숙성 범위가 거꾸로다 — 최소가 최대보다 크다');
      const ids = casksInAgeRange(s, a.caskIds, range);
      if (!ids.length) return fail(prev, '숙성 범위 안에 맡길 캐스크가 없습니다');
      const goal = playerTargetFor(s, ids, focus);
      if (!goal) return fail(prev, '숙성 범위 안에 샘플 기록이 있는 캐스크가 없습니다 — 블렌더는 맛본 원액만 섞는다. 먼저 샘플을 뜨세요');
      const plan = delegatePlan(s, goal, ids, a.bottles, a.options);
      if ('error' in plan) return fail(prev, plan.error);
      const res = executeBlend(s, plan.components, { firstPriceFactor: DEFAULT_POLICY_N, ...a.options, targetId: undefined, delegated: true });
      if (res.error) return fail(prev, res.error);
      return { state: s, message: `블렌더에게 맡김(내 조건 · ${playerFocusLabel(focus)}) — ${bottleMessage(res.product!, res.reveal)}${plan.unknown ? ` · 샘플 기록이 없는 ${plan.unknown}통은 뺐다` : ''}` };
    }
    const target = findTarget(s, a.targetId);
    if (!target) return fail(prev, '목표가 없습니다');
    const plan = delegatePlan(s, target, a.caskIds, a.bottles, a.options);
    if ('error' in plan) return fail(prev, plan.error);
    const res = executeBlend(s, plan.components, { firstPriceFactor: DEFAULT_POLICY_N, ...a.options, targetId: target.source === 'core' ? undefined : target.id, line: target.source === 'core' ? target.id.slice(5) : a.options.line, delegated: true });
    if (res.error) return fail(prev, res.error);
    return { state: s, message: `블렌더에게 맡김 — ${bottleMessage(res.product!, res.reveal)}${plan.unknown ? ` · 샘플 기록이 없는 ${plan.unknown}통은 뺐다` : ''}` };
  },
  applyWaterPermit: (s, prev, _a) => {
    const err = applyWaterPermit(s);
    if (err) return fail(prev, err);
    const app = s.site.permitApplication!;
    return { state: s, message: `취수 증량 신청 접수 — 약 ${app.decideMonth - s.month}개월 뒤 결과 (승인 확률 ${Math.round(app.chance * 100)}%)` };
  },
};
