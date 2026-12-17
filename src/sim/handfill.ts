import { isWhiskyCategory, lotCategory, suggestedPrice, whiskyMinMonths } from './blending';
import { lotQuality } from './bulk';
import { BOTTLING_LABOR_PER_BOTTLE, packagingCost } from './content/market';
import { regionOf } from './content/regions';
import { emptyCask, vesselMaterial } from './maturation';
import { ledgerOf, scaleLedger, splitLedger } from './ledger';
import { addLot, sellFromLots } from './lots';
import { ageBand, AGE_BANDS, agePolicyFilter, agePolicyOf, agePolicyRuleText } from './ageBand';
import { knownReads } from './blendTable';
import { CASKS } from './content/production';
import { rankHandfill } from './handfillPick';
import { campaignWon, isFlagshipCandidate } from './ledger';
import { rulesVersionOf } from './rules';
import { protectedCaskIds } from './tags';
import type { Cask, GameState, InventorySlice, MonthReport, SpiritLot } from './types';

// ───────────── 핸드필 존 (#233, 2026-11-10 오너 요청 — 비지터 센터 확장 중 PROD 몫) ─────────────
// 숙성고 한쪽에 통 하나를 내놓고, 비지터 센터 방문객이 직접 병에 담아 이름·날짜를 적어 가는 한정판.
// 플레이어가 위스키 표기가 되는 자사 통 1개를 "핸드필 전용"으로 지정한다 → 매달 방문객의 일부가 500ml 캐스크 스트렝스로 사 간다.
// 값은 같은 통을 병입했을 때 권장 출고가의 약 2배(중간 유통 없음·한정판) — 대신 그 통은 플래그십·병입·IB 입찰에 쓸 수 없게 소진된다.
// 비지터 센터가 없으면 손님이 없다(설비도 베이직 투어가 있어야 지을 수 있다). 기프트 샵·판매 공식 확장은 MKT 몫

/** 수치 `[튜닝]` — 단계 T에서 본다 */
export const HANDFILL = {
  facilityId: 'handfill_zone',
  /** 방문객 중 핸드필 병을 사는 비율 */
  buyRate: 0.04,
  bottleMl: 500,
  /** 같은 통·같은 도수로 병입했을 때 권장 출고가(500ml) 대비 — 증류소 직판·한정판 */
  priceFactor: 2.0,
  expense: '핸드필 병·라벨',
} as const;

export const hasHandfillZone = (s: GameState) => s.production.equipment.some((e) => e.catalogId === HANDFILL.facilityId && e.readyMonth <= s.month);
export const handfillCask = (s: GameState): (Cask & { contents: SpiritLot }) | undefined =>
  s.inventory.casks.find((c): c is Cask & { contents: SpiritLot } => !!c.handfill && !!c.contents);

/** 이 통을 핸드필로 지정할 수 없는 이유 — 되면 null. 위스키 표기가 되는 자사 나무 통만 */
export function handfillBlocker(s: GameState, c: Cask): string | null {
  const l = c.contents;
  if (!l) return '빈 통입니다';
  if (vesselMaterial(c) !== 'wood') return '나무 통만 쓸 수 있습니다';
  if (l.kind !== 'malt' && l.kind !== 'grain') return '몰트·그레인 위스키 통만 쓸 수 있습니다';
  if (l.sourced) return '매입 원액 통은 증류소 한정판으로 낼 수 없습니다';
  if (c.owner) return '고객 소유 통입니다';
  if (c.contaminationKnown) return '오염이 확인된 통입니다';
  const min = whiskyMinMonths(regionOf(s).whisky);
  if (l.oakMonths < min) return `위스키 숙성 기간(${min}개월)을 채우지 않았습니다`;
  return null;
}

/** 핸드필 한 병 값(원, 순수입) — 이 통 그대로(캐스크 스트렝스) 500ml로 병입했을 때의 권장 출고가 × 배수. quality는 화면이면 추정 품질, 시뮬레이션이면 참값 */
export function handfillPrice(s: GameState, lot: SpiritLot, quality: number): number {
  const region = regionOf(s);
  const cat = lotCategory(lot, region.whisky);
  const base = suggestedPrice(region, isWhiskyCategory(cat) ? cat : 'whisky', HANDFILL.bottleMl, quality, lot.oakMonths, lot.abv);
  return Math.round((base * HANDFILL.priceFactor) / 100) * 100;
}

/** 한 병 원가(병·라벨·인건비) — 원액은 통에서 나간다 */
export const handfillBottleCost = () => packagingCost('standard', HANDFILL.bottleMl) + BOTTLING_LABOR_PER_BOTTLE;

/** 방문객 수 → 이번 달 핸드필 병 수(통에 남은 만큼) */
export function handfillBottles(visitors: number, lot: SpiritLot): number {
  return Math.max(0, Math.min(Math.round(visitors * HANDFILL.buyRate), Math.floor(lot.volumeL / (HANDFILL.bottleMl / 1000))));
}

/**
 * F3 판매 사건 6(MKT, 결정 #318): 담은 병을 그 통 하나로 된 로트로 만들고 바로 cellar_door 유상 출고로 기록한다 — 로트는 같은 호출에서 다 팔려 남지 않는다.
 * 제품이 없는 판매라 로트의 productId는 `handfill:<통 id>`(가상 제품 — F4 결과 화면이 접두로 구분). 원장은 담은 몫(splitLedger), 적격은 `addLot`이 그 원장(로트 계보)으로 판정한다(F4).
 * **가드(ARCH #487 사후 검토):** 양의 대가가 아니면(`price ≤ 0`) `sellFromLots`가 사건도 차감도 하지 않아 가상 제품 로트가 남고 "제품 없음" 불변식 오류가 된다 → 그때는 로트를 만들지 않는다
 */
export function recordHandfillSale(s: GameState, report: MonthReport, cask: Cask & { contents: SpiritLot }, bottles: number, price: number): void {
  if (!(bottles > 0) || !(price > 0)) return;
  const soldL = (bottles * HANDFILL.bottleMl) / 1000;
  const pid = `handfill:${cask.id}`;
  addLot(s, pid, bottles, { components: splitLedger(ledgerOf(s, cask.contents), Math.min(1, soldL / cask.contents.volumeL))[0] }); // 적격은 addLot이 로트 계보(원장)로 판정(F4)
  sellFromLots(s, report, pid, bottles, { kind: 'cellar_door', settlement: 'cash', unitPrice: price });
}

/** 틱 6단계(운영) — 관광(runTourism) 바로 뒤: 이번 달 방문객이 지정 통에서 담아 간다. 통이 비면 지정이 풀린다 */
export function runHandfill(s: GameState, report: MonthReport): void {
  if (!hasHandfillZone(s)) return;
  // [결정 #454] 지정이 풀려 있으면(병입 · 원액 판매로 비었거나 켠 뒤 처음) 자동 지정을 켠 판만 이번 달 손님 전에 고른다
  if (!handfillCask(s) && s.inventory.handfillAuto?.on) {
    const got = assignAutoHandfill(s);
    if (got) report.notes.push(`핸드필 다음 통 자동 지정 — ${got}`);
  }
  const cask = handfillCask(s);
  if (!cask) return;
  const bottles = handfillBottles(report.visitors ?? 0, cask.contents);
  if (bottles <= 0) return;
  const price = handfillPrice(s, cask.contents, lotQuality(cask.contents));
  const revenue = bottles * price;
  recordHandfillSale(s, report, cask, bottles, price);
  const cost = bottles * handfillBottleCost();
  s.finance.cash += revenue - cost;
  report.tourismRevenue = (report.tourismRevenue ?? 0) + revenue;
  report.expenses[HANDFILL.expense] = (report.expenses[HANDFILL.expense] ?? 0) + cost;
  const remain = cask.contents.volumeL - (bottles * HANDFILL.bottleMl) / 1000;
  const idx = s.inventory.casks.indexOf(cask);
  if (remain < 1) {
    const empty = emptyCask(cask);
    delete empty.handfill;
    s.inventory.casks[idx] = empty;
    // [결정 #454] 자동 지정을 켰으면 바로 다음 통을 고른다(같은 메모 끝에 — 「핸드필 n병」 · 「비었다」 머리말은 그대로라 할 일 · 진행 요약이 그대로 읽는다)
    const auto = s.inventory.handfillAuto?.on ? assignAutoHandfill(s) : null;
    const like = s.inventory.handfillAuto?.last;
    const next = auto ? ` → 다음 통 자동 지정: ${auto}`
      : s.inventory.handfillAuto?.on ? (() => { const held = autoPickHandfillHeld(s); return `. 같은 조건${like ? `(${handfillLikeText(like)})` : ''}의 통이 ${held ? `띠 정책에 걸려(${held})` : '없어'} 자동 지정하지 못했다 — 다음 핸드필 통을 지정하세요`; })()
      : '. 다음 핸드필 통을 지정하세요';
    report.notes.push(`핸드필 ${bottles}병 (${revenue.toLocaleString()}원) — 통 ${cask.id}가 비었다${next}`);
  } else {
    // F2 원장 지점 19(MKT): 담아 판 몫은 원가와 함께 나간다(R4 leak) — 원장이 있는 로트만, 비율은 남은 L ÷ 전체 L
    const lot = cask.contents;
    s.inventory.casks[idx] = { ...cask, contents: { ...lot, volumeL: remain, ...(lot.components?.length ? { components: scaleLedger(lot.components, remain / lot.volumeL, 'leak') } : {}) } };
    report.notes.push(`핸드필 ${bottles}병 (${revenue.toLocaleString()}원) — 통 ${cask.id} 남은 ${Math.round(remain)}L`);
  }
}

// ───────────── [결정 #454] 핸드필 다음 통 자동 지정 (구 P-PROD-35 · 기본 끔) ─────────────
// 11차 판: 73 ~ 162개월 90달 중 26달 핸드필 통이 비어 있었다. 켜 두면 통이 빌 때 「같은 조건」의 통을 저절로 지정하고 결산 메모에 적는다.
// 「같은 조건」(`handfillAuto.last` — 마지막으로 손으로 지정한 통에서 남긴다 · 상태 칸은 ARCH 코어 #1425):
//   - 반드시 같다: 주종(몰트 · 그레인) · 숙성 띠(`ageBand.ts AGE_BANDS` — 0 ~ 2 · 3 ~ 4 · 5 ~ 9 · 10년 이상, 지정한 때의 목재 개월 `last.oakMonths`로)
//   - 먼저 고른다: 같은 통 종류(버번 배럴 · 올로로소 벗 …). 같은 종류가 없으면 띠 · 주종이 같은 다른 종류
//   - 그 안의 순서: 화면 추천 통과 같은 `rankHandfill`(아는 품질을 같은 나이대 평균 쪽으로 오차만큼 당긴 점수). 시나리오는 샘플로 아는 값만 읽는다(참값 누수 없음)
// 쓰지 않는 통: 보호 태그(플래그십 예비 = 12년 예비 포함 · `protectedCaskIds`) · 캠페인 승리 전 12년 후보(`isFlagshipCandidate 'hint'`) — 화면 추천 통과 같다.
// `last`가 없으면(한 번도 지정하지 않음) 조건 없이 화면 추천 통과 같은 통.

type FullCask = Cask & { contents: SpiritLot };

export type HandfillLast = NonNullable<NonNullable<InventorySlice['handfillAuto']>['last']>;

/** 지정할 때 남기는 조건 */
export const handfillLikeOf = (c: FullCask): HandfillLast =>
  ({ kind: c.contents.kind === 'grain' ? 'grain' : 'malt', typeId: c.typeId, oakMonths: c.contents.oakMonths });

/** 조건 한 줄 — 「몰트 · ex-버번 배럴 200L · 3 ~ 4년」(띠는 지정 때 목재 개월로) */
export function handfillLikeText(like: HandfillLast): string {
  const band = ageBand(like.oakMonths);
  return `${like.kind === 'grain' ? '그레인' : '몰트'} · ${CASKS[like.typeId]?.nameKo ?? like.typeId} · ${AGE_BANDS.find((b) => b.id === band)?.label ?? band}`;
}

/** 추천 · 자동 지정 후보 — 지정할 수 있고(`handfillBlocker`) 보호 태그 · 승리 전 12년 후보가 아닌 통 */
export function handfillPickable(s: GameState): FullCask[] {
  const prot = protectedCaskIds(s);
  const won12 = rulesVersionOf(s) === 'legacy-v15' || campaignWon(s);
  return s.inventory.casks.filter((c): c is FullCask => !!c.contents && !handfillBlocker(s, c) && !prot.has(c.id) && (won12 || !isFlagshipCandidate(s, c, 'hint')));
}

/** 추천 순서(`rankHandfill`)로 줄 세운 통 — 시나리오는 아는 품질(샘플 추정 · 오차), 샌드박스는 참값 */
export function rankHandfillCasks(s: GameState, casks: FullCask[]): FullCask[] {
  const hide = !!s.scenario;
  const known = hide ? knownReads(s) : null;
  const rows = casks.map((c) => ({ id: c.id, oakMonths: c.contents.oakMonths, volumeL: c.contents.volumeL, est: known ? known.get(c.id)?.estQuality ?? null : lotQuality(c.contents), sigma: known ? known.get(c.id)?.sigma ?? 0 : 0 }));
  const byId = new Map(casks.map((c) => [c.id, c]));
  return rankHandfill(rows).map((r) => byId.get(r.id)!);
}

/** 자동 지정이 고를 통 — 없으면 undefined. 같은 주종 · 같은 띠만, 같은 통 종류 먼저 */
export function autoPickHandfill(s: GameState): FullCask | undefined {
  const like = s.inventory.handfillAuto?.last;
  const band = like ? ageBand(like.oakMonths) : null;
  const pool = handfillPickable(s).filter((c) => !like || (handfillLikeOf(c).kind === like.kind && ageBand(c.contents.oakMonths) === band));
  const same = like ? pool.filter((c) => c.typeId === like.typeId) : [];
  // [결정 #544 ⑤-b · P-PROD-109] 자동 지정도 띠 정책(쓰지 않음 · n통 남김)을 지킨다 — 손 지정은 막지 않는다(#399 B와 같음)
  const pick = (xs: FullCask[]) => agePolicyFilter(s, rankHandfillCasks(s, xs)).allowed[0];
  return (same.length ? pick(same) : undefined) ?? pick(pool);
}

/** [결정 #544 ⑤-b] 같은 조건의 통은 있는데 띠 정책이 막아 자동 지정하지 못했으면 그 띠 규칙 한 줄(「5 ~ 9년 띠는 6통 남김」), 아니면 null */
export function autoPickHandfillHeld(s: GameState): string | null {
  const like = s.inventory.handfillAuto?.last;
  const band = like ? ageBand(like.oakMonths) : null;
  const pool = handfillPickable(s).filter((c) => !like || (handfillLikeOf(c).kind === like.kind && ageBand(c.contents.oakMonths) === band));
  if (!pool.length || autoPickHandfill(s)) return null;
  const held = agePolicyFilter(s, pool).held;
  const policy = agePolicyOf(s);
  const ids = AGE_BANDS.filter((b) => held[b.id] && policy?.[b.id]);
  return ids.length ? ids.map((b) => `${b.label} 띠는 ${agePolicyRuleText(policy![b.id])}`).join(' · ') : null;
}

/** 자동으로 골라 지정한다 — 메모에 쓸 한 줄(「K12 (몰트 · ex-버번 배럴 200L · 3 ~ 4년 · 180L)」), 고를 통이 없으면 null. `last`는 그대로 둔다(조건이 흘러가지 않게 — 손으로 지정할 때만 바뀐다) */
export function assignAutoHandfill(s: GameState): string | null {
  const c = autoPickHandfill(s);
  if (!c) return null;
  const idx = s.inventory.casks.indexOf(c);
  s.inventory.casks[idx] = { ...c, handfill: true };
  return `${c.id} (${handfillLikeText(handfillLikeOf(c))} · ${Math.round(c.contents.volumeL)}L)`;
}
