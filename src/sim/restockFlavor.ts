// [결정 #437] 재고 보충의 「향미 방향」 고르기 몸통 — ① 손 보충 「자동으로 골라 담기」(`restockAutoPick.ts`)와 ② 자동 납품(`economics.ts autoRestockPlan`)이 같이 부른다.
// 그래서 「손으로 담아 본 것 = 다음 달 자동 납품이 담을 것」이 된다(같은 후보 · 같은 병 수일 때).
// 잎 모듈 — `economics.ts`를 들여오지 않는다(economics가 이 파일을 들여온다). 순수 · 읽기만 · 아는 값만(I2: 샘플 기록 `knownReads` · 제품 추정 향미 · 공개 통 구성 기록)
import { caskFamily, type CaskFamily } from './agedCombos';
import { delegatePlan, knownReads } from './blendTable';
import type { BottleOptions } from './blending';
import { knownProductQuality } from './productView';
import type { Cask, GameState, Product, SpiritLot } from './types';

/** 향미 방향 — (B) 지금 제품 맛 유지 · (A) 통 계열(계열 안에서도 지금 맛에 가깝게 — 오너 「권장안대로」). `Product.autoRestockSource.flavor`와 같은 꼴 */
export type RestockFlavor = { kind: 'keep' } | { kind: 'family'; family: CaskFamily };
/** 고르는 법 — flavor: 블렌더 계획(제품 추정 향미에 가깝게) · mix: 통 구성 기록의 계열 비율로 어린 통부터 · youngest: 어린 통부터 */
export type RestockPickMethod = 'flavor' | 'mix' | 'youngest';
/** 블렌더에게 넘길 후보 — 필요한 알코올의 이 배수가 될 때까지 어린 통부터(남은 통이 너무 잘게 나뉘지 않게) `[튜닝]` */
export const RESTOCK_PICK_SPARE = 2;
/** 블렌더 후보 최소 통 수 `[튜닝]` */
export const RESTOCK_PICK_MIN_CASKS = 3;

export type FilledCask = Cask & { contents: SpiritLot };
const lpaOf = (c: FilledCask) => c.contents.volumeL * c.contents.abv;
const floor1 = (x: number) => Math.floor(x * 10) / 10;

/** 저장된 값이 쓸 수 있는 향미 방향인가 — 모르는 꼴은 null(없는 것으로 본다) */
export function restockFlavorOf(f: unknown): RestockFlavor | null {
  const x = f as { kind?: unknown; family?: unknown } | null | undefined;
  if (x?.kind === 'keep') return { kind: 'keep' };
  if (x?.kind === 'family' && (x.family === 'bourbon' || x.family === 'sherry' || x.family === 'wine')) return { kind: 'family', family: x.family };
  return null;
}

/**
 * 이 향미 방향이 쓰는 통 계열 — family면 그 계열 하나 · keep이면 제품 통 구성 기록(공개 `caskMix`)의 계열들(기록이 없으면 null = 모든 계열).
 * 버번 제품이 향미만 비슷한 다른 계열 통으로 바뀌지 않게 한다
 */
export function flavorFamilies(p: Pick<Product, 'caskMix'>, flavor: RestockFlavor): Set<CaskFamily> | null {
  if (flavor.kind === 'family') return new Set([flavor.family]);
  return p.caskMix?.length ? new Set(p.caskMix.map((x) => caskFamily(x))) : null;
}

/** 어린 통부터(받은 순서대로) needLPA만큼 */
export function fillYoungest(casks: readonly FilledCask[], needLPA: number): { caskId: string; liters: number }[] {
  const out: { caskId: string; liters: number }[] = [];
  let left = needLPA;
  for (const c of casks) {
    if (left <= 1e-6) break;
    const l = floor1(Math.min(c.contents.volumeL, left / c.contents.abv));
    if (l < 0.5) continue;
    out.push({ caskId: c.id, liters: l });
    left -= l * c.contents.abv;
  }
  return out;
}

/** 이만큼(알코올 L)도 안 남으면 다 채운 것으로 본다 */
const STRETCH_EPS_LPA = 0.05;

/**
 * 블렌더 계획을 부탁한 양까지 늘린다 — `delegatePlan`은 비율을 지키려고 가장 먼저 바닥나는 통에 맞춰 **전체를 줄인다**(병 수가 모자란다).
 * 후보는 어린 통부터라 쓰다 남은 작은 통이 맨 앞에 오기 쉽고, 블렌더가 그 통에 큰 몫을 주면 계획 전체가 몇 병으로 줄었다
 * (10 · 11차 세이브 재생: 블렌더 계획 230번 가운데 119번이 부탁한 병 수의 98% 미만 · 69번이 절반 미만).
 * 바닥나는 통은 다 쓰고, 남은 몫은 나머지 통에 **계획의 비율대로** 다시 나눈다. 그래도 모자란 알코올 양을 `shortLPA`로 돌려준다. 순수 함수
 */
export function stretchPlan(pool: readonly FilledCask[], plan: readonly { caskId: string; liters: number }[], needLPA: number): { components: { caskId: string; liters: number }[]; shortLPA: number } {
  const byId = new Map(pool.map((c) => [c.id, c]));
  const share = new Map<string, number>();
  for (const x of plan) { const c = byId.get(x.caskId); if (c) share.set(c.id, x.liters * c.contents.abv); }
  const got = new Map<string, number>();
  let open = [...share.keys()];
  let left = needLPA;
  while (open.length && left > 1e-6) {
    const sum = open.reduce((t, id) => t + share.get(id)!, 0);
    if (sum <= 0) break;
    const over = open.filter((id) => (left * share.get(id)!) / sum >= lpaOf(byId.get(id)!) - 1e-9);
    if (!over.length) { for (const id of open) got.set(id, (left * share.get(id)!) / sum); left = 0; break; }
    for (const id of over) { got.set(id, lpaOf(byId.get(id)!)); left -= lpaOf(byId.get(id)!); }
    open = open.filter((id) => !over.includes(id));
  }
  const components: { caskId: string; liters: number }[] = [];
  let filled = 0;
  for (const x of plan) {
    const c = byId.get(x.caskId);
    const lpa = got.get(x.caskId);
    if (!c || !lpa) continue;
    const l = floor1(Math.min(c.contents.volumeL, lpa / c.contents.abv));
    if (l < 0.5) continue;
    components.push({ caskId: c.id, liters: l });
    filled += l * c.contents.abv;
  }
  return { components, shortLPA: Math.max(0, needLPA - filled) };
}

export interface FlavorPick {
  components: { caskId: string; liters: number }[];
  method: RestockPickMethod;
  /** 블렌더 계획으로 모자라 어린 통부터 더 담은 통 수(없으면 0 · 생략) */
  toppedUp?: number;
  /** 블렌더 계획에서 샘플 기록이 없어 뺀 통 수 */
  noRead: number;
  error?: string;
}

/**
 * 고르기 몸통 — `allowed`(거름 · 순서가 끝난 후보 통: 「먼저 쓰기」 → 어린 통)에서 `bottles`병만큼.
 * - 제품 추정 향미가 있으면 **블렌더 계획**: 샘플 기록이 있는 통을 앞에서부터 필요 알코올의 `RESTOCK_PICK_SPARE`배 · 최소 `RESTOCK_PICK_MIN_CASKS`통까지 모아 `delegatePlan`으로 비율을 정한다
 * - 추정 향미가 없고 keep이면 통 구성 기록의 계열 비율로 어린 통부터 · 그 밖에는 어린 통부터
 * 블렌디드(레시피 비율 `restockMix`)는 부르는 쪽이 먼저 처리한다
 */
export function pickByFlavor(s: GameState, p: Product, allowed: readonly FilledCask[], bottles: number, flavor: RestockFlavor, opts: BottleOptions): FlavorPick {
  const needLPA = bottles * (p.bottleMl / 1000) * p.abv;
  const hex = knownProductQuality(s, p).hex;
  if (hex) {
    const reads = knownReads(s);
    const known = allowed.filter((c) => reads.has(c.id));
    const noRead = allowed.length - known.length;
    const pool: FilledCask[] = [];
    let poolLPA = 0;
    for (const c of known) {
      if (pool.length >= RESTOCK_PICK_MIN_CASKS && poolLPA >= needLPA * RESTOCK_PICK_SPARE) break;
      pool.push(c);
      poolLPA += lpaOf(c);
    }
    if (!pool.length) return { components: [], method: 'flavor', noRead, error: '샘플 기록이 있는 통이 없다 — 블렌더는 맛본 통만 섞는다. 먼저 샘플을 뜨세요' };
    const plan = delegatePlan(s, { hex }, pool.map((c) => c.id), bottles, opts);
    if ('error' in plan) return { components: [], method: 'flavor', noRead, error: plan.error };
    const { components, shortLPA } = stretchPlan(pool, plan.components.map((x) => ({ caskId: x.id, liters: x.liters })), needLPA);
    // 블렌더 후보를 다 써도 모자라면 남은 통(기록 없는 통 포함)에서 어린 통부터 — 자동 납품이 계획 때문에 덜 채우지 않게
    const used = new Set(components.map((x) => x.caskId));
    const extra = shortLPA > STRETCH_EPS_LPA ? fillYoungest(allowed.filter((c) => !used.has(c.id)), shortLPA) : [];
    return { components: [...components, ...extra], method: 'flavor', noRead, ...(extra.length ? { toppedUp: extra.length } : {}) };
  }
  if (flavor.kind === 'keep' && p.caskMix?.length) {
    const byFam = new Map<CaskFamily, number>();
    for (const x of p.caskMix) byFam.set(caskFamily(x), (byFam.get(caskFamily(x)) ?? 0) + x.share);
    const sum = [...byFam.values()].reduce((t, x) => t + x, 0) || 1;
    const out = [...byFam].flatMap(([f, sh]) => fillYoungest(allowed.filter((c) => caskFamily(c) === f), (needLPA * sh) / sum));
    return { components: out, method: 'mix', noRead: 0, ...(out.length ? {} : { error: '조건에 맞는 통이 없다' }) };
  }
  return { components: fillYoungest(allowed, needLPA), method: 'youngest', noRead: 0 };
}
