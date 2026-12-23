import { domesticDemands, SELL_THROUGH_MIN_GAP, sellOutPrice } from '../sim/market';
import { drainBounds, matchingCaskBottles, PRICE_POLICY } from '../sim/pricePolicy';
import { priceModeOf, type GameState, type Product } from '../sim';
import { wonFull } from './format';

// [결정 #424] 판매 화면 「6개월에 다 팔 값 ≈ X」 한 줄 (MKT · T9의 10차 전 최소 몫, `docs/design/mkt-suggested-price.md` §6).
// 권장가(기준가)에는 재고 항이 없어, 재고가 수요보다 크게 적은 고연수 제품은 재고를 비우는 값이 기준가의 2 ~ 4배였다(9차 159개월).
// 셈은 아는 품질 상태(`ks` = knownState)로만 한다(I2). 화면만 — 권장가 · 자동 가격 · 봇은 그대로.
// [10차 70개월 U7 · PM 2026-11-26 · 오너 "다 팔 값은 어딘지 모른다"] 자동 납품 제품에도 보이고, 가격 칸 바로 아래에 눈에 띄게 · 누르면 그 값으로.
// [결정 #441 · PM 2026-11-28] **한 화면 가격표 · 정책 D와 같은 셈**으로 맞췄다 — 같은 이름의 숫자가 두 자리에서 다르면 틀린 신호가 된다.
//   기간 = **12개월 고정**([결정 #447] · 구 6개월 — D 기본 기간과 같은 숫자. D를 켠 제품은 이 줄을 숨긴다 — 정책 설명 줄이 D 기간으로 같은 숫자를 말한다).
//   길잡이가 범위 끝(바닥 · 상한)에 닿으면 한 칸 옆 기간(바닥이면 길게 · 상한이면 짧게)의 값을 「기간을 바꿔 보라」 한 줄로 보탠다(#447).
//   공급 = 자동 납품을 켰으면 **병 + 맞는 원액**(같은 원액을 쓰는 진열 제품 수로 나눔 · `matchingCaskBottles`), 아니면 **병 재고만**.
//   [결정 #464] 「맞는 원액」에는 기간 안에 들어올 원액(곧 통 범위에 들 어린 통 · 탱크 원액 제품의 최근 생산 흐름)도 든다.
//   값 = 양쪽으로 찾는다(`sellOutPrice` · 범위 `drainBounds` [이익 나는 바닥, 기준가 × 4]) — 가격표에서 같은 기간 · 같은 공급을 고르면 같은 값이다

/** [결정 #447] 판매 카드 · 한 화면 가격표의 「다 팔 값」 기본 기간 = 자동 가격 D의 기본 기간(12개월) — 같은 이름의 숫자는 같은 값(#441). 자동 납품을 끈 제품도 같다. 규칙 · 봇 · B의 다 팔 값 후보(`SELL_THROUGH_MONTHS` 6개월)는 그대로 */
export const CARD_SELL_THROUGH_MONTHS = PRICE_POLICY.drainHorizon;

/** 범위 끝에서 볼 한 칸 옆 기간 — 바닥(공급이 넉넉)이면 더 길게, 상한(빠듯)이면 더 짧게. 고를 칸이 없으면 null */
export function altHorizon(edge: 'cap' | 'floor', months: number = CARD_SELL_THROUGH_MONTHS): number | null {
  const hs = [...PRICE_POLICY.drainHorizons].sort((a, b) => a - b);
  return (edge === 'floor' ? hs.find((h) => h > months) : [...hs].reverse().find((h) => h < months)) ?? null;
}

/** [결정 #455 ②] 손 병입 제품의 「내릴 값」 문턱 — 이 기간 셈으로도 지금 값보다 낮아야 보인다 `[튜닝]`(PRICE_POLICY.drainHorizons의 한 칸 · 9차 「김포 소주」 꼴을 거른다) */
export const HAND_BOTTLED_DOWN_MONTHS = 24;

export type SellThroughView = {
  /** up = 지금 값보다 높다(공급이 빠듯) · down = 낮다(공급이 넉넉 — 손 병입 제품은 24개월 셈으로도 낮을 때만, #455 ②) */
  kind: 'up' | 'down';
  price: number;
  /** 공급 병 = 병 재고 + refill */
  supply: number;
  /** 맞는 원액(병, 나눔) — 자동 납품을 끈 제품은 0 */
  refill: number;
  /** 범위 끝 — 'cap' 기준가 × 4에서도 다 팔림 · 'floor' 이익 나는 바닥에서도 남음 */
  edge: 'cap' | 'floor' | null;
  /** edge가 'floor'일 때 바닥 값에서 공급이 몇 개월 가나(계절 없는 어림) */
  coverMonths: number | null;
  /** [결정 #447] 범위 끝일 때만 — 한 칸 옆 기간의 다 팔 값(그 기간의 공급으로 다시 센다 · 가격표에서 그 기간을 고르면 같은 값) */
  alt: { months: number; price: number; edge: 'cap' | 'floor' | null } | null;
};

/** 이 제품의 「다 팔 값」(기간 months — 카드는 기본 12개월, B 후보 대조는 6개월) — 보일 것이 없으면 null(지금 값 ±5% 안 · D 제품 · 면세 · 재고 0 · 자동 납품을 끈 제품의 「내릴 값」 중 24개월 셈으로는 지금 값 이상인 것). ks는 knownState(s) */
export function sellThroughView(s: GameState, ks: GameState, p: Product, monthOfYear: number, months: number = CARD_SELL_THROUGH_MONTHS): SellThroughView | null {
  if (p.dutyFreeOnly || p.stockBottles <= 0 || p.price <= 0 || priceModeOf(p) === 'drain') return null;
  const kp = ks.commerce.products.find((x) => x.id === p.id) ?? p;
  const b = drainBounds(ks, kp);
  if (!b) return null;
  const at = (months: number) => {
    const refill = p.autoRestock ? matchingCaskBottles(s, p, months) : 0;
    const supply = p.stockBottles + refill;
    const r = sellOutPrice(ks, p.id, monthOfYear, months, supply, b.lo, b.hi);
    return r ? { refill, supply, r } : null;
  };
  const cur = at(months);
  if (!cur) return null;
  const { refill, supply, r } = cur;
  const altOf = (): SellThroughView['alt'] => {
    const h = r.at ? altHorizon(r.at, months) : null;
    const a = h != null ? at(h) : null;
    return h != null && a ? { months: h, price: a.r.price, edge: a.r.at } : null;
  };
  const base = { price: r.price, supply, refill, edge: r.at };
  if (r.price >= p.price * SELL_THROUGH_MIN_GAP) return { kind: 'up', ...base, coverMonths: null, alt: altOf() };
  if (r.price * SELL_THROUGH_MIN_GAP > p.price) return null;
  // [결정 #455 ②] 손으로 병입한 제품(자동 납품 끔)에도 내릴 값을 보인다 — 11차 「포트캐스크」 588병 · 353,400원 · 10달 0병인데 카드가 숨겼다(mkt.md §9.2).
  // 다만 큰 배치를 1 ~ 2년에 걸쳐 파는 꼴(9차 159 「김포 소주」 5,022병 — 옛 6개월 셈에서 「내려라」가 되던 자리, 숨긴 까닭)은 알리지 않게
  // **`HAND_BOTTLED_DOWN_MONTHS`(24개월) 셈으로도 지금 값보다 낮을 때만** 보인다. 보이는 값은 카드 기간(기본 12개월)의 값 그대로(가격표와 같은 숫자)
  if (!p.autoRestock) {
    const long = at(Math.max(months, HAND_BOTTLED_DOWN_MONTHS));
    if (!long || long.r.price * SELL_THROUGH_MIN_GAP > p.price) return null;
  }
  let coverMonths: number | null = null;
  if (r.at === 'floor') {
    const t = { ...ks, commerce: { ...ks.commerce, products: ks.commerce.products.map((x) => (x.id === p.id ? { ...x, price: r.price } : x)) } };
    const d = domesticDemands(t, monthOfYear).get(p.id)?.demandBottles ?? 0;
    coverMonths = d > 0 ? supply / d : Infinity;
  }
  return { kind: 'down', ...base, coverMonths, alt: altOf() };
}

/** [결정 #447] 「기간을 바꿔 보라」 한 줄 — 범위 끝일 때만. 옆 기간도 같은 끝이면 그렇다고만 말한다 */
export function altHorizonText(v: Pick<SellThroughView, 'edge' | 'alt'>): string | null {
  if (!v.edge || !v.alt) return null;
  const { months, price, edge } = v.alt;
  if (edge === v.edge) return `${months}개월로 봐도 ${edge === 'cap' ? `기준가 × ${PRICE_POLICY.drainMax}에서 다 팔린다(공급이 아주 빠듯)` : `바닥 값(기준가 × ${PRICE_POLICY.drainMin} · 이익 나는 값 중 높은 쪽)에서도 남는다(공급이 아주 넉넉)`}`;
  return `기간을 바꿔 보라 — ${months}개월이면 ≈ ${wonFull(price)}(「한 화면 가격표」에서 기간을 고를 수 있다)`;
}

/** 가격 칸 바로 아래 한 줄 — 지금 값으로 12개월 안에 공급이 바닥나는 제품(자동 납품이면 남는 제품도). 손 가격 제품은 누르면 그 값으로 바꾼다 */
export function SellThroughNote({ s, ks, p, suggested, monthOfYear, onApply }: { s: GameState; ks: GameState; p: Product; suggested: number | null; monthOfYear: number; onApply?: (price: number) => void }) {
  const v = sellThroughView(s, ks, p, monthOfYear);
  if (!v) return null;
  const what = v.refill > 0 ? `병 + 맞는 원액(약 ${v.supply.toLocaleString()}병)을` : `병 재고(${v.supply.toLocaleString()}병)를`;
  const edge = v.edge === 'cap' ? ` — 기준가 × ${PRICE_POLICY.drainMax}에서도 다 팔린다` : v.edge === 'floor' ? ` — 바닥 값(기준가 × ${PRICE_POLICY.drainMin} · 이익 나는 값 중 높은 쪽)에서도 남는다${v.coverMonths != null && Number.isFinite(v.coverMonths) ? `(약 ${Math.round(v.coverMonths)}개월 치)` : ''}` : '';
  const title = `${v.refill > 0 ? `병 재고 ${p.stockBottles.toLocaleString()}병 + 맞는 원액 약 ${v.refill.toLocaleString()}병(자동 납품이 쓸 수 있는 통 · 탱크 원액 — 같은 원액을 쓰는 진열 제품이 있으면 그 수로 나눠 셈, ${CARD_SELL_THROUGH_MONTHS}개월 안에 통 범위 상한을 넘을 통은 넘기 전 개월만큼만 · 그 기간 안에 들어올 원액(곧 범위에 들 어린 통 · 최근 생산 흐름)도 센다)` : `병 재고 ${p.stockBottles.toLocaleString()}병(자동 납품을 끈 제품은 병만 센다)`}이 앞으로 ${CARD_SELL_THROUGH_MONTHS}개월 국내 수요(계절 · 같은 범주 제품과 나눔 포함, 잡음 없는 어림)와 같아지는 출고가. 「한 화면 가격표」에서 같은 기간 · 같은 공급을 고르면 같은 값이고, 자동 가격 D의 기본 기간(${PRICE_POLICY.drainHorizon}개월)과 같은 셈이다. 자동 납품을 끈 제품은 병만 세므로, 병이 떨어지면 다시 병입할 생각이면 이 값보다 낮게 둬도 된다(「내릴 값」은 ${HAND_BOTTLED_DOWN_MONTHS}개월 셈으로도 지금 값보다 낮을 때만 보인다 — 큰 배치를 오래 파는 제품은 알리지 않는다). 아는 품질(리뷰 · 샘플 어림)로 셌고, 다른 제품 값 · 재고는 그대로라고 본다. 수출 · 면세는 빠진다. 이익이 가장 큰 값이 아니다`;
  const altLine = altHorizonText(v);
  const tone = v.kind === 'up' ? 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-100' : 'border-stone-200 bg-stone-50 text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300';
  return (
    <div className={`mt-0.5 rounded border px-1 py-0.5 text-[11px] ${tone}`} title={title}>
      {what} {CARD_SELL_THROUGH_MONTHS}개월에 다 팔 값 ≈ <b className="tabular-nums">{wonFull(v.price)}</b>{suggested ? ` (기준가 ×${(v.price / suggested).toFixed(1)})` : ''}{v.kind === 'down' ? ' — 지금 값보다 낮다(공급이 넉넉)' : ''}{edge} — 어림 · 국내
      {onApply && <button className="ml-1 underline decoration-dotted" onClick={() => onApply(v.price)} aria-label={`${p.name} 다 팔 값으로`}>이 값으로</button>}
      {altLine && <div className="mt-0.5">{altLine}</div>}
    </div>
  );
}

/**
 * [결정 #451 ③ · 구 P-MKT-61] 지금 값이 기준가 × 4(판매 카드 「다 팔 값」 · 한 화면 가격표 · 자동 가격 D의 상한 `PRICE_POLICY.drainMax`)를 넘으면 그 배수(소수 한 자리).
 * 손 병입 제품도 — 「다 팔 값」 카드가 내릴 값을 숨기는 제품(9차 「김포 소주」)에도 이 줄은 보인다. 재고 0 · 면세 · 기준가 0이면 null
 */
export function overGuideMultiple(p: Pick<Product, 'price' | 'stockBottles' | 'dutyFreeOnly'>, suggested: number | null): number | null {
  if (p.dutyFreeOnly || p.stockBottles <= 0 || !suggested || suggested <= 0 || p.price <= suggested * PRICE_POLICY.drainMax) return null;
  return Math.round((p.price / suggested) * 10) / 10;
}

/** 가격 칸 아래 주황 한 줄 — 「⚠ 지금 값은 기준가 × 6.9 — 길잡이 범위(× 4) 위」 */
export function OverGuideNote({ p, suggested }: { p: Product; suggested: number | null }) {
  const k = overGuideMultiple(p, suggested);
  if (k == null) return null;
  const title = `판매 카드 「다 팔 값」 · 한 화면 가격표 · 자동 가격 D는 기준가 × ${PRICE_POLICY.drainMax}까지만 고른다. 보충으로 숙성 표기가 내려가면 기준가가 함께 내려가, 그대로 둔 값이 이 범위를 넘을 수 있다(11차: 표기 1년 · 기준가 × 5.9 ~ 6.9에 0병). 같은 범주에 싼 제품이 있으면 이 값에서는 거의 팔리지 않는다. 일부러 비싸게 둔 것이면 그대로 둬도 된다. 기준가는 아는 품질(리뷰 · 샘플 어림)로 셌다`;
  return <div className="mt-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300" title={title}>⚠ 지금 값은 기준가 × {k.toFixed(1)} — 길잡이 범위(× {PRICE_POLICY.drainMax}) 위</div>;
}
