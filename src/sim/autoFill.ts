import { PROD_HANDLERS, SOJU_WOOD } from './actions.prod';
import { usesObservedValuation } from './valuation';
import { vesselMaterial } from './maturation';
import { rulesVersionOf } from './rules';
import { autoRestockVesselNeed, productMonthlyPace } from './economics';
import { CASKS } from './content/catalog';
import type { AutoFillCaskPick, AutoFillSettings, Cask, CaskTypeId, GameState, MonthReport, Product, SpiritLot } from './types';

// ───────────── 자동 통입 (#239, 5차 MVP 플레이테스트 2026-11-10) ─────────────
// 5차 판: 82개월째 숙성 중인 통이 51개 중 3개 — 오너 "통입을 잊었고 귀찮았다". 자동 납품(#206)·자동 샘플(#207)과 같은 설정 줄.
// 켜 두면 정한 달마다 틱 맨 앞(생산 전 — 플레이어가 진행을 누르기 전에 통입한 것과 같은 때)에 탱크의 자사 몰트·그레인을
// 빈 나무 통에 넣는다. 수동 통입(fillCasks)과 같은 처리(같은 원가 배분·레어 판정·자리 배정)를 그대로 쓴다.
// 통입은 현금이 들지 않는다(통은 이미 산 것) — 빈 통이 모자라면 있는 만큼 넣고 메모를 남긴다. 봇은 쓰지 않는다

export const AUTO_FILL = { defaultEntryAbv: 0.635, everyMonths: [1, 3, 6] as const, minLotL: 20, minLastFill: 1 } as const;
// minLastFill `[튜닝]` (플레이테스트 뒤 후보 ②, 2026-11-19): 마지막 통이 이 비율(통 크기 대비)에 못 미치면 그 몫은 탱크에 두고 다음 통입 때 합친다.
//   1 = 생산이 이어지는 동안은 꽉 차는 통만 넣는다. 0.5로 재 보니 남는 몫이 두세 달마다 절반을 넘어 52% 통이 계속 생겼다(12달 18통 중 반 찬 통 6개)
//   화면 진행 메모: 2배치/월(218L)을 매달 넣으면 200L + 52L로 통 2개를 써 빈 통이 설명보다 두 배 빨리 줄었다. 그 원액을 만드는 생산 지시가
//   켜져 있을 때만 둔다(탱크가 다음 달에 다시 찬다) — 지시가 꺼졌으면 남은 몫도 지금 다 넣는다(탱크에 영영 남지 않게)

export const autoFillOn = (s: GameState): AutoFillSettings | null => s.inventory.autoFill ?? null;

/** 이번 달이 자동 통입하는 달인가 (매달·3·6개월마다 — 달 번호로 맞춘다) */
export const autoFillDue = (s: GameState, cfg: AutoFillSettings) => s.month % Math.max(1, cfg.everyMonths ?? 1) === 0;

/**
 * 손 통입 미리 보기 ([제안 P-PROD-60], 6차 판 — 숙성 중 43통 중 18통이 처음부터 60% 미만으로 찼고 손 통입에서도 생겼다).
 * 원액(L·도수)을 고른 통들에 차례로 넣을 때 통마다 몇 %가 차는지 — `fillCasks`와 같은 식(통 크기 × 통입 도수 ÷ 원액 도수). 상태를 바꾸지 않는다(화면 전용).
 * 정보만 준다 — 손 통입을 막거나 개수를 바꾸지 않는다
 */
export function fillShares(lotL: number, lotAbv: number, caskSizesL: number[], entryAbv: number): { shares: number[]; leftL: number } {
  const entry = Math.min(entryAbv, lotAbv);
  let left = lotL;
  const shares: number[] = [];
  for (const size of caskSizesL) {
    if (left < 1) break;
    const needL = (size * entry) / lotAbv;
    const use = Math.min(needL, left);
    shares.push(use / needL);
    left -= use;
  }
  return { shares, leftL: Math.max(0, left) };
}

/** 손 통입 끝자리 안내 문턱 — 마지막 통이 이 비율보다 덜 차면 "n%만 찬다"를 보인다 `[튜닝]` */
export const PARTIAL_FILL_HINT = 0.5;

/**
 * 자동 통입이 쓸 빈 통 — 나무 통·오염 아님, 설정 순서(새 통 먼저 / 재사용 먼저), 같은 순서 안에서는 활성도 높은 통 먼저.
 * [결정 #425] `material`을 'onggi'로 주면 빈 옹기(소주용)를 같은 순서로 — 몰트·그레인은 나무 통에만, 소주는 옹기에만
 */
export function autoFillCasks(s: GameState, cfg: AutoFillSettings, material: 'wood' | 'onggi' = 'wood'): Cask[] {
  return sortCasks(emptyVessels(s, material), cfg.prefer);
}

/** 빈 통(오염을 아는 통 빼고) — 순서 없이 */
function emptyVessels(s: GameState, material: 'wood' | 'onggi'): Cask[] {
  // F5b [결정 #310 2단계]: 자동 통입은 플레이어가 **아는** 오염만 피한다(`contaminationKnown`) — 모르는 오염 통에 넣는 것이 새 규칙의 뜻(QC로 알게 됨). 옛 판은 숨은 값을 읽던 식 그대로(바이트 동일)
  const hidden = (c: Cask) => (usesObservedValuation(s) ? !!c.contaminationKnown : !!c.contamination);
  return s.inventory.casks.filter((c) => !c.contents && !hidden(c) && vesselMaterial(c) === material && (material === 'wood' || !c.owner));
}

/** 설정 순서(새 통 먼저 / 재사용 먼저) → 활성도 높은 통 → id */
const sortCasks = (casks: Cask[], prefer: AutoFillSettings['prefer']): Cask[] => {
  const usedFirst = prefer === 'used';
  return casks.sort((a, b) => (usedFirst ? Number(b.fills > 0) - Number(a.fills > 0) : Number(a.fills > 0) - Number(b.fills > 0)) || b.activity - a.activity || a.id.localeCompare(b.id));
};

/** [결정 #462 R3] 이 원액(몰트 · 그레인)에 정해 둔 통 고르기 — v16만 · 고른 것이 없으면 null(지금대로) */
export function autoFillPick(s: GameState, cfg: AutoFillSettings, kind: string): AutoFillCaskPick | null {
  if (rulesVersionOf(s) === 'legacy-v15' || (kind !== 'malt' && kind !== 'grain')) return null;
  const p = cfg.casksFor?.[kind];
  return p && (p.types?.length || p.prefer) ? p : null;
}

/**
 * [결정 #462 R3 · P-PROD-86 (가)] 이 원액에 쓸 빈 나무 통 — 고른 통 종류만(없으면 아무 통), 순서는 원액별 `prefer`(없으면 설정의 `prefer`).
 * 11차 판: 자동 통입을 켠 뒤에도 통의 6할을 손으로 채웠고, 72개월 숙성고의 그레인 38통 중 34통이 버번 · 몰트는 55통 중 27통이 버번 아닌 통이었다 — 자동은 종류를 고르지 못했다
 */
export function autoFillCasksFor(s: GameState, cfg: AutoFillSettings, kind: string): Cask[] {
  const pick = autoFillPick(s, cfg, kind);
  if (!pick) return autoFillCasks(s, cfg);
  const types = pick.types?.length ? new Set<string>(pick.types) : null;
  return sortCasks(emptyVessels(s, 'wood').filter((c) => !types || types.has(c.typeId)), pick.prefer ?? cfg.prefer);
}

/** [결정 #425] 「소주 → 옹기」 자동 통입이 켜져 있나 — v16만(옛 판은 설정에 있어도 읽지 않는다) */
export const onggiAutoFillOn = (s: GameState, cfg: AutoFillSettings | null = autoFillOn(s)): boolean =>
  rulesVersionOf(s) !== 'legacy-v15' && !!cfg?.kinds?.includes('soju');

export { SOJU_WOOD }; // 값은 actions.prod.ts(이 파일이 그쪽을 들여오므로 — 순환 피하기)

/**
 * [결정 #470 R8 · P-PROD-95] 「소주 → 나무 통」 자동 통입 설정 — `casksFor.soju` 키가 있어야 동작한다(기본 끔 · v16만).
 * [결정 #425] 「소주 → 옹기」(`kinds`의 'soju')와 따로 켜고 끈다. 돌려주는 값: 쓸 통 종류(없으면 아무 나무 통) · 순서 · 한 번에 채울 통 수
 */
export function sojuWoodPick(s: GameState, cfg: AutoFillSettings | null = autoFillOn(s)): { types: CaskTypeId[] | null; prefer: AutoFillSettings['prefer']; maxCasks: number } | null {
  const p = cfg?.casksFor?.soju;
  if (!p || rulesVersionOf(s) === 'legacy-v15') return null;
  const max = Math.floor(p.maxCasks ?? SOJU_WOOD.defaultMaxCasks);
  return { types: p.types?.length ? p.types : null, prefer: p.prefer ?? cfg!.prefer, maxCasks: Math.max(1, Math.min(SOJU_WOOD.maxCasksLimit, Number.isFinite(max) ? max : SOJU_WOOD.defaultMaxCasks)) };
}

/** 자동 통입이 넣을 탱크 원액 — 자사 몰트·그레인(설정), [결정 #425] 켜면 자사 소주도([결정 #470] 「소주 → 나무 통」을 켜도). 오래된 것부터 */
export function autoFillLots(s: GameState, cfg: AutoFillSettings): SpiritLot[] {
  const whisky = (cfg.kinds ?? []).filter((k) => k === 'malt' || k === 'grain');
  const kinds: string[] = cfg.kinds?.length ? [...whisky] : ['malt', 'grain'];
  if (onggiAutoFillOn(s, cfg) || sojuWoodPick(s, cfg)) kinds.push('soju');
  return s.inventory.lots.filter((l) => kinds.includes(l.kind) && !l.sourced && l.volumeL >= AUTO_FILL.minLotL && l.abv >= 0.4)
    .sort((a, b) => a.createdMonth - b.createdMonth || a.id.localeCompare(b.id));
}

/** [결정 #425] 탱크 소주로 파는 제품이 남길 개월 — 그 제품 자동 납품 목표 개월, 꺼져 있으면 이 값 `[튜닝]` */
export const ONGGI_TANK_RESERVE_MONTHS = 2;
/** [결정 #425] 빈 옹기가 이 개월만큼 놀면 알린다(그 뒤 12개월마다) `[튜닝]` */
export const ONGGI_IDLE_NOTE_MONTHS = 3;

/** 탱크 소주로 채우는 제품 — 소주 범주 · 자동 납품 채울 원액이 탱크(`autoRestockVesselNeed` null) */
const tankSojuProducts = (s: GameState): Product[] =>
  s.commerce.products.filter((p) => p.category === 'soju_distilled' && !p.dutyFreeOnly && autoRestockVesselNeed(s, p) === null);

/**
 * [결정 #425] 소주 원액마다 탱크에 남길 L — 탱크 소주 제품마다 (월 판매 어림 × n개월)병의 LPA를, 그 제품 레시피의 소주 원액 중 **새것부터** 떼어 둔다
 * (옹기에는 오래된 원액부터 들어간다). 상태 불변
 */
export function onggiTankReserve(s: GameState, lots: readonly SpiritLot[]): Map<string, number> {
  const out = new Map<string, number>();
  const soju = lots.filter((l) => l.kind === 'soju');
  if (!soju.length) return out;
  for (const p of tankSojuProducts(s)) {
    const months = p.autoRestock ?? ONGGI_TANK_RESERVE_MONTHS;
    let needLPA = productMonthlyPace(s, p) * months * (p.bottleMl / 1000) * p.abv;
    const rec = p.recipeIds?.length ? new Set(p.recipeIds) : null;
    const mine = soju.filter((l) => !rec || (!!l.recipeId && rec.has(l.recipeId))).sort((a, b) => b.createdMonth - a.createdMonth || b.id.localeCompare(a.id));
    for (const l of mine) {
      if (needLPA <= 0) break;
      const freeL = l.volumeL - (out.get(l.id) ?? 0);
      if (freeL <= 0) continue;
      const takeL = Math.min(freeL, needLPA / l.abv);
      out.set(l.id, (out.get(l.id) ?? 0) + takeL);
      needLPA -= takeL * l.abv;
    }
  }
  return out;
}

/** 이 주종을 만드는 생산 지시가 켜져 있는가 — 켜져 있으면 덜 찰 끝자리를 탱크에 둔다(다음 달에 다시 찬다) */
const stillMaking = (s: GameState, kind: string) =>
  s.production.orders.some((o) => o.batchesPerMonth > 0 && s.production.recipes.find((r) => r.id === o.recipeId)?.kind === kind);

/** 통입 계획 — 원액마다 넣을 통(순서대로)과 덜 찰 끝자리라 탱크에 둘 몫(L). 상태를 바꾸지 않는다. 미리 보기와 실제 통입이 같은 계획을 쓴다 */
export function autoFillPlan(s: GameState, cfg: AutoFillSettings): AutoFillPlanRow[] {
  const entryCap = cfg.entryAbv ?? AUTO_FILL.defaultEntryAbv;
  const wood = autoFillCasks(s, cfg);
  // [결정 #462 R3] 원액별로 고른 통 — 고른 것이 없는 원액은 위 `wood` 그대로(같은 배열 · 같은 순서)
  const picked = new Map<string, Cask[]>();
  const woodFor = (kind: string): Cask[] => {
    if (!autoFillPick(s, cfg, kind)) return wood;
    let list = picked.get(kind);
    if (!list) picked.set(kind, (list = autoFillCasksFor(s, cfg, kind)));
    return list;
  };
  const lots = autoFillLots(s, cfg);
  // [결정 #425] 소주 → 옹기 · 탱크 소주 제품 몫은 남긴다(켰을 때만 셈 — 꺼져 있으면 소주 원액이 목록에 없다)
  // [결정 #470 R8] 「소주 → 나무 통」을 켰으면 옹기에 넣고 남은 소주를 나무 통에(아래 둘째 단계) — 탱크 소주 제품 몫은 똑같이 남긴다
  const sojuWood = sojuWoodPick(s, cfg);
  const onggi = onggiAutoFillOn(s, cfg) && lots.some((l) => l.kind === 'soju') ? autoFillCasks(s, cfg, 'onggi') : [];
  const reserve = onggi.length || (sojuWood && lots.some((l) => l.kind === 'soju')) ? onggiTankReserve(s, lots) : new Map<string, number>();
  const used = new Set<string>();
  const fillOne = (l: SpiritLot): AutoFillPlanRow => {
    const casks = l.kind === 'soju' ? onggi : woodFor(l.kind);
    const reservedL = Math.min(l.volumeL, reserve.get(l.id) ?? 0);
    const entry = Math.min(entryCap, l.abv);
    // [결정 #372] v16: 생산 지시가 꺼져도 덜 찰 통에는 넣지 않는다(끝자리는 탱크에 두고 원액이 더 생기면 합친다) — 9차 판 사실 확인(PROD 2026-11-24):
    // 지시를 끈 달에는 마지막 통에 남은 몫을 다 넣어 덜 찬 통이 생겼다. 옛 판은 지시가 켜져 있을 때만(지금대로)
    const hold = rulesVersionOf(s) !== 'legacy-v15' || stillMaking(s, l.kind);
    const ids: string[] = [];
    let lotL = l.volumeL - reservedL;
    let heldL = 0;
    const needOf = (c: Cask) => (c.sizeL * entry) / l.abv;
    const tooSmall = (c: Cask) => lotL < needOf(c) && hold && lotL / needOf(c) < AUTO_FILL.minLastFill;
    // 빈 통을 설정 순서대로 본다. 생산 중(hold)이면 꽉 차지 않을 통은 **건너뛰고** 더 작은 통을 찾는다 — 섞인 크기(셰리 벗 500L가 앞에 오면
    // 남은 277L가 버번 200L 한 통을 꽉 채울 수 있는데도 통째로 멈추던 것, 7차 판 전 화면 점검 2026-11-19)
    for (const c of casks) {
      if (lotL < 1) break;
      if (used.has(c.id)) continue;
      const needL = needOf(c);
      if (tooSmall(c)) continue;
      ids.push(c.id);
      used.add(c.id);
      lotL -= Math.min(lotL, needL);
    }
    // 남은 몫 — 생산 중이고 아직 안 쓴 빈 통이 있으면 "꽉 차지 않아 둔 몫"(다음 통입 때 합친다), 아니면 빈 통이 모자란 몫
    if (lotL >= 1 && hold && casks.some((c) => !used.has(c.id))) { heldL = lotL; lotL = 0; }
    // [결정 #462 R3] 고른 통이 없어 남은 몫 — 고르지 않았다면 들어갔을 다른 빈 나무 통이 있다(메모 · 미리 보기가 「통을 사라」 대신 이 까닭을 말한다).
    // 다른 빈 통도 꽉 채우지 못할 끝자리면 고르기 탓이 아니다 — 여느 끝자리처럼 탱크에 둔다(다음 통입 때 합친다)
    let pickShort: AutoFillPlanRow['pickShort'];
    if (lotL >= 1 && casks !== wood && casks !== onggi) {
      const others = wood.filter((c) => !used.has(c.id));
      if (others.some((c) => !tooSmall(c))) pickShort = { otherEmpty: others.length };
      else if (hold && others.length) { heldL = lotL; lotL = 0; }
    }
    return { lot: l, caskIds: ids, heldL, leftL: lotL, ...(reservedL > 0 ? { reservedL } : {}), ...(pickShort ? { pickShort } : {}) };
  };
  // [결정 #462 R3] 통 종류를 고른 원액이 그 통을 먼저 잡는다 — 아무 통이나 되는 원액이 앞에서 버번을 다 쓰면 「버번만」 고른 원액이 빈손이 된다.
  // 고른 원액이 없으면 순서 그대로(오래된 원액부터) · 돌려주는 줄 순서는 늘 원액 순서
  const narrow = (l: SpiritLot) => (autoFillPick(s, cfg, l.kind)?.types?.length ? 0 : 1);
  const rows = new Map<string, AutoFillPlanRow>();
  for (const l of [...lots].sort((a, b) => narrow(a) - narrow(b))) rows.set(l.id, fillOne(l));
  // [결정 #470 R8] 둘째 단계 — 소주 → 나무 통. 몰트 · 그레인이 통을 다 잡은 **뒤** 남은 빈 나무 통에, 오래된 소주부터, 꽉 차는 통만, 한 번에 `maxCasks`통까지.
  // 옹기에 넣고(켰으면) · 탱크 소주 제품 몫을 남긴 나머지에서만 떠낸다. 옹기가 꺼져 있으면 「빈 옹기가 모자라」 몫(leftL)은 없다(0)
  if (sojuWood) {
    const onggiOn = onggiAutoFillOn(s, cfg);
    const types = sojuWood.types ? new Set<string>(sojuWood.types) : null;
    const casks = sortCasks(emptyVessels(s, 'wood').filter((c) => !types || types.has(c.typeId)), sojuWood.prefer);
    let budget = sojuWood.maxCasks;
    for (const l of lots) {
      if (l.kind !== 'soju') continue;
      const r = rows.get(l.id)!;
      const entry = Math.min(entryCap, l.abv);
      let freeL = r.heldL + r.leftL;
      const woodIds: string[] = [];
      for (const c of casks) {
        if (budget <= 0 || freeL < 1) break;
        if (used.has(c.id)) continue;
        const needL = (c.sizeL * entry) / l.abv;
        if (freeL < needL * AUTO_FILL.minLastFill) continue;
        woodIds.push(c.id);
        used.add(c.id);
        freeL -= needL;
        budget--;
      }
      const took = r.heldL + r.leftL - Math.max(0, freeL);
      const fromLeft = Math.min(r.leftL, took);
      rows.set(l.id, { ...r, caskIds: [...r.caskIds, ...woodIds], leftL: onggiOn ? r.leftL - fromLeft : 0, heldL: onggiOn ? r.heldL - (took - fromLeft) : 0, ...(woodIds.length ? { woodCasks: woodIds.length } : {}) });
    }
  }
  // 「쓰지 않은 다른 빈 통」은 모든 원액이 통을 잡은 뒤에 센다 — 뒤 원액이 다 가져갔으면 여느 「빈 통이 모자라」다
  const spare = wood.filter((c) => !used.has(c.id)).length;
  return lots.map((l) => {
    const r = rows.get(l.id)!;
    if (!r.pickShort) return r;
    const { pickShort: _drop, ...rest } = r;
    return spare > 0 ? { ...rest, pickShort: { otherEmpty: spare } } : rest;
  });
}

/** 통입 계획 한 줄 — `pickShort`: 남은 몫(`leftL`)이 「고른 통 종류가 없어서」이고 다른 빈 나무 통이 `otherEmpty`개 있다(R3). 소주 줄의 `heldL` · `leftL`은 옹기 쪽 몫이다(옹기가 꺼져 있으면 0) */
export interface AutoFillPlanRow { lot: SpiritLot; caskIds: string[]; heldL: number; leftL: number; reservedL?: number; pickShort?: { otherEmpty: number };
  /** [결정 #470 R8] 소주 줄만 — `caskIds` 가운데 나무 통 수(뒤쪽 n개). 없으면 0 */
  woodCasks?: number }

/** [결정 #462 R3] 고른 통 종류를 사람 말로 — 「ex-버번 배럴 · 올로로소 벗」 · 고른 종류가 없으면(순서만 정함) 「아무 통」 */
export const pickTypesLabel = (types: readonly CaskTypeId[] | undefined): string =>
  types?.length ? types.map((t) => CASKS[t]?.nameKo ?? t).join(' · ') : '아무 통';

/** 미리 보기 — 지금 넣으면 몇 통, 빈 통이 모자라 남는 원액(L · 고른 통이 없어 남는 몫 `pickLeftL` 포함), 덜 찰 끝자리라 탱크에 두는 원액(L). 상태를 바꾸지 않는다 */
export function autoFillPreview(s: GameState, cfg: AutoFillSettings): { casks: number; leftL: number; heldL: number; tankL: number; pickLeftL?: number; onggi?: { casks: number; tankL: number; reservedL: number; leftL: number; emptyJars: number }; sojuWood?: { casks: number; maxCasks: number; tankL: number; reservedL: number } } {
  const plan = autoFillPlan(s, cfg);
  const w = plan.filter((x) => x.lot.kind !== 'soju');
  const so = plan.filter((x) => x.lot.kind === 'soju');
  return {
    casks: w.reduce((n, x) => n + x.caskIds.length, 0),
    leftL: w.reduce((t, x) => t + x.leftL, 0),
    heldL: w.reduce((t, x) => t + x.heldL, 0),
    tankL: w.reduce((t, x) => t + x.lot.volumeL, 0),
    // [결정 #462 R3] 그 가운데 고른 통 종류가 없어 남는 몫(다른 빈 나무 통은 있다) — `leftL`에 들어 있다(할 일 「통입 대기」가 계속 뜨게)
    ...(w.some((x) => x.pickShort) ? { pickLeftL: w.reduce((t, x) => t + (x.pickShort ? x.leftL : 0), 0) } : {}),
    // [결정 #425] 소주 → 옹기(켰을 때만) — 넣을 옹기 수 · 탱크 소주 · 탱크 소주 제품 몫으로 남길 L · 빈 옹기가 모자라 남는 L
    ...(onggiAutoFillOn(s, cfg) ? { onggi: {
      casks: so.reduce((n, x) => n + x.caskIds.length - (x.woodCasks ?? 0), 0),
      tankL: so.reduce((t, x) => t + x.lot.volumeL, 0),
      reservedL: so.reduce((t, x) => t + (x.reservedL ?? 0), 0),
      leftL: so.reduce((t, x) => t + x.leftL, 0),
      emptyJars: autoFillCasks(s, cfg, 'onggi').length,
    } } : {}),
    // [결정 #470 R8] 소주 → 나무 통(켰을 때만) — 이번에 넣을 나무 통 수 · 한 번 상한 · 탱크 소주 · 탱크 소주 제품 몫으로 남길 L
    ...(sojuWoodPick(s, cfg) ? { sojuWood: {
      casks: so.reduce((n, x) => n + (x.woodCasks ?? 0), 0),
      maxCasks: sojuWoodPick(s, cfg)!.maxCasks,
      tankL: so.reduce((t, x) => t + x.lot.volumeL, 0),
      reservedL: so.reduce((t, x) => t + (x.reservedL ?? 0), 0),
    } } : {}),
  };
}

/**
 * [결정 #425] 옹기가 놀면 알린다 — 빈 옹기가 있는데 「소주 → 옹기」가 꺼진 상태가 시작된 달을 남기고(`inventory.onggiIdleSince`),
 * 3개월째(그 뒤 12개월마다) 결산 메모 한 줄. 상태가 풀리면(옹기가 다 차거나 켜면) 지운다. v16만 — 옛 판은 상태를 만들지 않는다
 */
export function onggiIdleNote(s: GameState, report: MonthReport): void {
  if (rulesVersionOf(s) === 'legacy-v15') return;
  const jars = s.inventory.casks.filter((c) => !c.contents && !c.owner && vesselMaterial(c) === 'onggi').length;
  if (!jars || onggiAutoFillOn(s)) { delete s.inventory.onggiIdleSince; return; }
  const since = (s.inventory.onggiIdleSince ??= s.month);
  const n = s.month - since;
  if (n >= ONGGI_IDLE_NOTE_MONTHS && (n - ONGGI_IDLE_NOTE_MONTHS) % 12 === 0)
    report.notes.push(`빈 옹기 ${jars}개가 ${n}개월째 놀고 있다 — 자동 통입에서 「소주 → 옹기」를 켜면 진행할 때 탱크 소주를 옹기에 넣는다(탱크 소주로 파는 제품의 몫은 탱크에 남긴다)`);
}

/**
 * [P-PROD-86 (나)] 지난 자동 통입 뒤 손으로 채운 나무 통 수 — 통입한 달(`filledMonth`)이 이번 간격 안(매달이면 이번 달)인 자사 몰트 · 그레인 통.
 * 틱은 달을 끝에서 넘기므로 진행 전 손 통입은 `filledMonth === s.month`, 지난 자동 통입은 `s.month - 간격`이라 섞이지 않는다.
 * 옮겨 담은 통(`transferCask`도 `filledMonth`를 적는다)은 통입 뒤 지난 달보다 숙성이 길어 빠진다. 상태 불변
 */
export function handFilledSince(s: GameState, cfg: AutoFillSettings): number {
  const every = Math.max(1, cfg.everyMonths ?? 1);
  return s.inventory.casks.filter((c) => {
    const l = c.contents;
    if (!l || l.sourced || (l.kind !== 'malt' && l.kind !== 'grain') || vesselMaterial(c) !== 'wood' || c.filledMonth == null) return false;
    const ago = s.month - c.filledMonth;
    return ago >= 0 && ago < every && l.oakMonths <= ago;
  }).length;
}

/** [결정 #425 · #470] 소주 자동 통입 메모의 머리말 — 「자동 통입 — 소주 → 옹기 2개」 · 「… 나무 통 1개」 · 「… 옹기 2개 · 나무 통 1개」 */
export const AUTO_FILL_SOJU_HEAD = '자동 통입 — 소주 → ';

/** [결정 #462 R3] 「고른 통 없음」 메모의 머리말 — `자동 통입 n통` · `자동 통입 못 함` · `자동 통입 쉼` · `자동 통입 — 소주 → 옹기`와 겹치지 않는다 */
export const AUTO_FILL_PICK_HEAD = '자동 통입 — 고른 통 없음: ';

/** 자동 통입 빈손 메모의 머리말 — `자동 통입 n통` · `자동 통입 못 함`(TurnBrief · playlog-report가 읽는다)과 겹치지 않는다 */
export const AUTO_FILL_IDLE_HEAD = '자동 통입 쉼 — ';

/**
 * [결정 #466 · 구 P-PROD-86 (나)] 자동 통입이 정한 달에 한 통도 못 넣은 까닭 — **손 통입이 탱크를 먼저 비운 달만** 한 줄(11차 판: 54 ~ 162개월에 손으로 159통을 채웠고,
 * 자동 통입이 빈손이던 통입 달 69 · 144개월은 아무 말이 없었다 — 둘 다 간격 안에 손 통입 14통 · 8통). 손 통입이 없던 빈손(탱크가 비었거나 끝자리만 남은 달)은
 * 정상 운영이라 적지 않는다 — 1배치/월 · 200L 통이면 한 달 걸러 끝자리만 남는데 그때마다 적으면 소음이다(끝자리는 통입 칸 미리 보기 · 할 일 줄이 이미 말한다)
 */
function autoFillIdleNote(report: MonthReport, cfg: AutoFillSettings, hand: number, heldL: number): void {
  if (!hand) return;
  const every = Math.max(1, cfg.everyMonths ?? 1);
  const when = every === 1 ? '이번 달' : `최근 ${every}개월`;
  report.notes.push(`${AUTO_FILL_IDLE_HEAD}${when} 손 통입 ${hand}통이 탱크를 먼저 비워 ${heldL >= 1 ? `남은 원액 ${Math.round(heldL).toLocaleString()}L가 한 통을 꽉 채우지 못했다(탱크에 두고 다음 통입 때 합친다)` : '넣을 원액이 없었다'}`);
}

/** 틱 맨 앞(2단계 생산 전): 켜져 있고 정한 달이면 탱크 원액을 빈 통에 넣는다 */
export function applyAutoFill(s: GameState, report: MonthReport): void {
  onggiIdleNote(s, report); // [결정 #425] 자동 통입이 꺼져 있어도 매달 본다
  const cfg = autoFillOn(s);
  if (!cfg || !autoFillDue(s, cfg)) return;
  // [P-PROD-86 (나)] 손 통입 수는 자동 통입이 통을 채우기 전에 센다(아래에서 채우는 통이 섞이지 않게)
  const hand = handFilledSince(s, cfg);
  const plan = autoFillPlan(s, cfg);
  if (!plan.length) { autoFillIdleNote(report, cfg, hand, 0); return; }
  const entryAbv = cfg.entryAbv ?? AUTO_FILL.defaultEntryAbv;
  let filled = 0;
  let jars = 0;
  let sojuWoodN = 0;
  for (const x of plan) {
    if (!x.caskIds.length) continue;
    const full = (ids: readonly string[]) => s.inventory.casks.filter((c) => c.contents && ids.includes(c.id)).length;
    const woodIds = x.woodCasks ? x.caskIds.slice(-x.woodCasks) : [];
    const before = full(x.caskIds);
    const woodBefore = full(woodIds);
    const r = PROD_HANDLERS.fillCasks(s, s, { type: 'fillCasks', lotId: x.lot.id, caskIds: x.caskIds, entryAbv });
    if (r.error) continue;
    const n = full(x.caskIds) - before;
    const w = full(woodIds) - woodBefore;
    if (x.lot.kind === 'soju') { jars += n - w; sojuWoodN += w; }
    else filled += n;
  }
  // [결정 #425] 소주 → 옹기 — 메모 따로(나무 통 메모 · 「통을 사라」는 몰트 · 그레인 몫만). [결정 #470 R8] 소주 → 나무 통도 같은 줄에(새 줄을 늘리지 않는다)
  const sojuPlan = plan.filter((x) => x.lot.kind === 'soju');
  if (sojuPlan.length) {
    const kept = sojuPlan.reduce((t, x) => t + (x.reservedL ?? 0), 0);
    const left = sojuPlan.reduce((t, x) => t + x.leftL, 0);
    const onggiOn = onggiAutoFillOn(s, cfg);
    const to = [onggiOn && (jars || left >= 1 || !sojuWoodN) ? `옹기 ${jars}개` : '', sojuWoodN ? `나무 통 ${sojuWoodN}개` : ''].filter(Boolean).join(' · ');
    if (jars || sojuWoodN || left >= 1) report.notes.push(`${AUTO_FILL_SOJU_HEAD}${to}${kept >= 1 ? ` · 탱크 소주 제품 몫 ${Math.round(kept).toLocaleString()}L는 탱크에 남김` : ''}${left >= 1 ? ` · 빈 옹기가 모자라 ${Math.round(left).toLocaleString()}L 대기` : ''}`);
  }
  // [결정 #462 R3] 고른 통 종류가 없어 남은 몫 — 원액(주종)마다 한 줄. 「빈 통이 모자라」 메모와 겹치지 않게 그 몫은 아래 leftL에서 뺀다
  const short = plan.filter((x) => x.pickShort);
  for (const kind of [...new Set(short.map((x) => x.lot.kind))]) {
    const rows = short.filter((x) => x.lot.kind === kind);
    const l = rows.reduce((t, x) => t + x.leftL, 0);
    report.notes.push(`${AUTO_FILL_PICK_HEAD}${kind === 'malt' ? '몰트' : '그레인'} ${Math.round(l).toLocaleString()}L가 탱크에 남았다. 이 원액에 고른 통(${pickTypesLabel(autoFillPick(s, cfg, kind)?.types)})의 빈 통이 없다 — 다른 빈 나무 통 ${Math.max(...rows.map((x) => x.pickShort!.otherEmpty))}개는 쓰지 않았다(통을 사거나 자동 통입의 「원액별 통」을 바꾼다)`);
  }
  // 빈 통이 모자라 남은 몫만 "통을 사라"로 — 덜 찰 끝자리라 둔 몫은 다음 통입 때 합친다
  const leftL = plan.filter((x) => x.lot.kind !== 'soju' && !x.pickShort).reduce((t, x) => t + x.leftL, 0);
  if (filled) report.notes.push(`자동 통입 ${filled}통 (${(Math.min(entryAbv, 1) * 100).toFixed(1)}%)${leftL >= 1 ? ` — 빈 통이 모자라 탱크 원액 ${Math.round(leftL).toLocaleString()}L가 남았다. 통을 사거나 숙성고를 늘리세요` : ''}`);
  else if (leftL >= 1) report.notes.push(`자동 통입 못 함 — 빈 나무 통이 없다(탱크 원액 ${Math.round(leftL).toLocaleString()}L 대기). 통을 사거나 숙성고를 늘리세요`);
  else if (!short.length) autoFillIdleNote(report, cfg, hand, plan.filter((x) => x.lot.kind !== 'soju').reduce((t, x) => t + x.heldL, 0));
}
