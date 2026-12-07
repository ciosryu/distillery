// [결정 #455 ① — 「까닭 셈은 MKT 함수」] 안 팔리는 재고의 까닭 후보 (MKT · 화면만 — 읽기만 · 새 규칙 · 새 상태 없음)
// 할 일 「안 팔리는 재고」(ARCH `alerts.ts unsoldStock`)가 부른다. 순서: ① 숙성 표기가 내려감 → ② 값이 기준가보다 높음 → ③ 같은 종류 형제에 손님이 쏠림.
// ① · ②의 문구는 #1424 · #1427 그대로다. **③은 이름만 보던 「더 싼 형제가 지난달 팔렸다」를 같은 범주 나눔(CES) 몫으로 바꿨다** — 몫이 `splitUnder` 아래일 때만 까닭으로 꼽는다.
// 셈은 아는 품질(`ks` = knownState)로만 한다(I2). `s`는 통 원액 양(판매 카드 「내릴 값」의 공급)에만 쓴다
import { domesticDemands, type GameState, type Product } from '../sim';
import { CATEGORY } from '../sim/content/categories';
import { currentSuggested } from '../sim/economics';
import { STOCKOUT_LOOKBACK_MONTHS } from '../sim/market';
import { CARD_SELL_THROUGH_MONTHS, sellThroughView } from './SellThroughNote';

export const UNSOLD_CAUSE = {
  /** ② 「값이 기준가보다 높다」로 꼽는 배수 `[튜닝]` — 기준가 근처의 손 값은 까닭으로 치지 않는다(#455 · ARCH `UNSOLD_PRICE_OVER`와 같은 값) */
  priceOver: 1.1,
  /**
   * ③ 「형제에 손님이 쏠린다」로 꼽는 같은 범주 몫 `[튜닝]` — 지금 진열(아니면 평소 진열)에서 이 제품의 나눔 배수가 이 값 아래.
   * 사람 판 기록: 0병이 이어진 제품은 0.0004 ~ 0.017(11차 163 넷 · 9차 159 「셰리캐스크 피니시 12년」), 적게나마 팔리던 제품은 0.05 ~ 0.10
   * (9차 133 「3년 셰리 캐스크」 0.050 월 12 ~ 25병 · 9차 159 「싱글그레인 3년」 0.072 월 2 ~ 16병 · 12차 「오크소주 진」 0.078 월 13병)
   */
  splitUnder: 0.05,
  /** ③ 혼자 팔아도 한 달 이 병 수가 안 되면 형제 탓이 아니다(값 · 인지도 쪽) */
  aloneMin: 1,
} as const;

/**
 * 평소 진열 — 지금 재고가 0이어도 최근 6개월(`STOCKOUT_LOOKBACK_MONTHS` — T8 품절 손실 · 「맞는 원액」 나눔과 같은 잣대) 안에 판 제품을 1병 들인 사본.
 * 자동 납품 제품은 결산 **안에서** 채워져 팔리고 다시 바닥난다 — 화면을 보는 때에는 재고 0이라 「이번 달 수요」 셈에서 빠진다.
 * 11차 163개월: 화면의 「포트캐스크」 수요는 월 12병인데, 「더 퍼스트」가 채워진 달의 실제 수요는 0.02병이다(같은 범주 몫 0.77 → 0.001).
 * 면세 전용 한정판은 국내 매대에 없어 뺀다. `ks`는 knownState(결산 기록은 참 상태와 같다)
 */
export function usualShelf(ks: GameState): GameState {
  const sold = new Set(ks.history.reports.slice(-STOCKOUT_LOOKBACK_MONTHS).flatMap((r) => r.sales.filter((x) => x.bottles > 0).map((x) => x.productId)));
  if (!ks.commerce.products.some((x) => x.stockBottles <= 0 && !x.dutyFreeOnly && sold.has(x.id))) return ks;
  return { ...ks, commerce: { ...ks.commerce, products: ks.commerce.products.map((x) => (x.stockBottles <= 0 && !x.dutyFreeOnly && sold.has(x.id) ? { ...x, stockBottles: 1 } : x)) } };
}

export type SiblingCrowding = {
  /** 손님이 쏠리는 형제 — 평소 진열의 같은 범주에서 혼자 팔 때 수요(L)가 가장 큰 제품 */
  sibling: Product;
  /** 그 형제가 지금은 재고 0인가(다시 진열되면 쏠린다) */
  siblingOut: boolean;
  /** 그 진열(형제가 진열에 있으면 지금 진열, 품절이면 평소 진열)에서 이 제품의 같은 범주 나눔 배수(0 ~ 1) */
  split: number;
  /** 지금 값 · 혼자 팔 때 이번 달 국내 수요(병) */
  alone: number;
  /** 지금 값 · 그 진열에서 이번 달 국내 수요(병) */
  together: number;
};

/** ③ 같은 종류 형제에 손님이 쏠리나 — 지금 진열 또는 평소 진열에서 이 제품 몫이 `splitUnder` 아래일 때만. 재고 0 · 면세 전용 · 형제 없음 · 혼자서도 안 팔리는 값이면 null */
export function siblingCrowding(ks: GameState, p: Product, monthOfYear: number): SiblingCrowding | null {
  if (p.stockBottles <= 0 || p.dutyFreeOnly) return null;
  // 지금 진열에서 이미 몫이 작으면 지금 진열의 형제를 짚는다(바로 손댈 수 있는 쪽). 아니면 평소 진열(품절 형제가 돌아온 진열)로 본다
  const under = (st: GameState) => { const dm = domesticDemands(st, monthOfYear); const d = dm.get(p.id); return d && d.split > 0 && d.split < UNSOLD_CAUSE.splitUnder ? { st, dm, d } : null; };
  const hit = under(ks) ?? (() => { const u = usualShelf(ks); return u === ks ? null : under(u); })();
  if (!hit) return null;
  const { st: shelf, dm, d } = hit;
  const alone = d.demandBottles / d.split;
  if (alone < UNSOLD_CAUSE.aloneMin) return null;
  const litresAlone = (x: Product) => { const e = dm.get(x.id); return e && e.split > 0 ? (e.demandBottles / e.split) * (x.bottleMl / 1000) : 0; };
  const sibling = shelf.commerce.products.filter((x) => x.id !== p.id && x.category === p.category && x.stockBottles > 0 && !x.dutyFreeOnly)
    .map((x) => ({ x, l: litresAlone(x) })).sort((a, b) => b.l - a.l || a.x.id.localeCompare(b.x.id))[0];
  if (!sibling || sibling.l <= 0) return null;
  const now = ks.commerce.products.find((x) => x.id === sibling.x.id) ?? sibling.x;
  return { sibling: now, siblingOut: now.stockBottles <= 0, split: d.split, alone, together: d.demandBottles };
}

/** ③의 문구 */
export function siblingCrowdingText(p: Product, c: SiblingCrowding): string {
  const n = (v: number) => Math.round(v).toLocaleString();
  const who = `「${c.sibling.name}」(${c.sibling.price.toLocaleString()}원${c.siblingOut ? ' · 지금 품절' : ''})`;
  const when = c.siblingOut ? '그 제품이 다시 진열되면' : '같이 진열된 동안';
  return `같은 종류(${CATEGORY[p.category].nameKo})에서 손님이 ${who} 쪽으로 쏠린다 — ${when} 이 제품 수요는 월 약 ${n(c.together)}병(혼자면 약 ${n(c.alone)}병 · 지금 값 · 어림). 같은 종류는 수요를 나누고, 혼자서도 많이 팔리는 쪽이 거의 다 가져간다`;
}

export type UnsoldCause = { kind: 'label' | 'price' | 'sibling'; text: string };

/**
 * 안 팔리는 재고의 까닭 후보 — 순서대로. `months` = 연달아 0병인 달 수(ARCH `unsoldMonths`).
 * ① 표기 — 0병 구간과 그 직전 달의 자동 납품 메모(PROD [결정 #451] 꼴: 「자동 납품 「이름」 +n병 … — … → … 표기」). 손 보충으로 내려간 것은 기록이 없어 못 짚는다 `[한계]`
 * ② 값 — 기준가 × `priceOver`를 넘으면. 「얼마까지」는 판매 카드 「내릴 값」과 같은 숫자(`sellThroughView`), 카드가 안 보이면 기준가 수요 어림
 * ③ 형제 — `siblingCrowding`
 */
export function unsoldCauses(s: GameState, ks: GameState, p: Product, monthOfYear: number, months: number): UnsoldCause[] {
  const out: UnsoldCause[] = [];
  const relabel = s.history.reports.slice(-(months + 1)).flatMap((r) => r.notes).filter((x) => x.startsWith(`자동 납품 「${p.name}」 +`) && x.includes('→') && x.includes('표기')).at(-1);
  const m = relabel?.match(/「([^」]+)」 → (「([^」]+)」|표기 없음|없음)/);
  if (m) out.push({ kind: 'label', text: `보충으로 숙성 표기가 내려갔다(「${m[1]}」 → ${m[3] ? `「${m[3]}」` : '표기 없음'})` });
  const kp = ks.commerce.products.find((x) => x.id === p.id);
  if (kp) {
    const sug = currentSuggested(ks, kp);
    if (sug > 0 && p.price > sug * UNSOLD_CAUSE.priceOver) {
      const v = sellThroughView(s, ks, p, monthOfYear);
      if (v?.kind === 'down') out.push({ kind: 'price', text: `값이 기준가의 ${(p.price / sug).toFixed(1)}배 — 판매 카드 「내릴 값」 ≈ ${v.price.toLocaleString()}원(공급 ${v.supply.toLocaleString()}병을 ${CARD_SELL_THROUGH_MONTHS}개월에 다 팔 값)` });
      else {
        const at = { ...ks, commerce: { ...ks.commerce, products: ks.commerce.products.map((x) => (x.id === p.id ? { ...x, price: sug } : x)) } };
        const d = Math.round(domesticDemands(at, monthOfYear).get(p.id)?.demandBottles ?? 0);
        out.push({ kind: 'price', text: `값이 기준가의 ${(p.price / sug).toFixed(1)}배(기준가 ${sug.toLocaleString()}원${d > 0 ? ` — 그 값이면 이번 달 국내 수요 약 ${d.toLocaleString()}병(어림)` : ''})` });
      }
    }
    const c = siblingCrowding(ks, kp, monthOfYear);
    if (c) out.push({ kind: 'sibling', text: siblingCrowdingText(p, c) });
  }
  return out;
}
