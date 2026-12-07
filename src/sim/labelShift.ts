// [결정 #451] 보충으로 숙성 표기가 내려가면 값을 함께 말한다 — 셈 한 곳 (MKT · 읽기만, 새 규칙 · 새 상태 없음).
// 11차 163개월: 재고 0 제품 넷이 12 ~ 20개월 통으로 보충돼 표기가 1년이 됐는데 값은 앞 로트에 맞춘 그대로(기준가 × 5.9 ~ 6.9)라 0병이었다
// (`docs/playtest/11/mkt.md` §9 · §9.9 ②). 숙성 표기는 기준가를 통해서만 수요를 움직이므로(각 표기의 권장 값이면 수요는 거의 같다),
// 「표기 n년 → m년」만 말하면 고칠 행동이 안 보인다 — 「지금 값은 새 기준가 × k」를 함께 말한다.
// 부르는 곳: 판매 화면 위스키 통 하한 경고(MKT ①) · 병입 화면 보충 줄 · 자동 납품 결산 메모(PROD ②) — 세 곳이 같은 숫자를 말하게.
// 판정은 PROD `restockLabelChange`, 보충 뒤 필드는 `restockedAgeFields`(짧은 쪽 규칙 한 곳), 기준가는 `currentSuggested` 그대로.
// 수요는 `restockedDemand`(품절 배지 「다시 채우면 수요」와 같은 셈) — 재고가 있으면 `domesticDemands`와 같은 값이고, 재고 0에서 보충하는 제품(11차 넷)도 센다.
// 순환 주의: `economics.ts`(결산 메모)가 이 파일을 부르면 economics ↔ labelShift 순환이 된다 — 그래서 최상위에서는 import한 값을 쓰지 않는다(함수 안에서만).
import { restockedAgeFields, restockLabelChange, type RestockBatchAge } from './blending';
import { currentSuggested } from './economics';
import { restockedDemand } from './market';
import type { GameState, Product } from './types';

export type LabelShift = {
  /** 표기 판정 — PROD `restockLabelChange` 그대로 */
  change: NonNullable<ReturnType<typeof restockLabelChange>>;
  /** 보충 뒤 숙성 필드(짧은 쪽 규칙) */
  fields: Pick<Product, 'ageYears' | 'oakMonths' | 'restMonths'>;
  /** 이번 달 국내 수요 — 지금 · 보충 뒤(같은 값 · 같은 진열, 표기 필드만 바꾼 아는 품질 어림 · 재고 0이면 「다시 채우면」) */
  demandNow: number;
  demandAfter: number;
  /** 지금 값(보충은 값을 바꾸지 않는다) */
  price: number;
  /** 기준가 — 지금 · 보충 뒤(아는 품질) */
  suggestedNow: number;
  suggestedAfter: number;
};

/**
 * 보충하면 숙성 표기가 바뀌는가 + 이번 달 국내 수요 · 기준가 전후. 표기가 그대로면 null(단계만 내려가도 준다 — 문턱은 부르는 곳이 정한다).
 * ks = knownState(s)(I2 — 아는 품질), p = 참 상태 제품(재고 · 값). 상태를 바꾸지 않는다
 */
export function labelShift(ks: GameState, p: Product, monthOfYear: number, batch: RestockBatchAge): LabelShift | null {
  const change = restockLabelChange(p, batch);
  if (!change) return null;
  const kp = ks.commerce.products.find((x) => x.id === p.id);
  if (!kp) return null;
  const fields = restockedAgeFields(p, batch);
  const kpAfter: Product = { ...kp, ...fields };
  const after: GameState = { ...ks, commerce: { ...ks.commerce, products: ks.commerce.products.map((x) => (x.id === p.id ? kpAfter : x)) } };
  return {
    change,
    fields,
    demandNow: restockedDemand(ks, kp, monthOfYear).demandBottles,
    demandAfter: restockedDemand(after, kpAfter, monthOfYear).demandBottles,
    price: p.price,
    suggestedNow: currentSuggested(ks, kp),
    suggestedAfter: currentSuggested(after, kpAfter),
  };
}

/** 숫자 둘 — 수요 변화(반올림 %, 지금 수요가 0이면 null) · 지금 값 ÷ 새 기준가(소수 한 자리, 기준가가 0이면 null) */
export function labelShiftParts(sh: Pick<LabelShift, 'demandNow' | 'demandAfter' | 'price' | 'suggestedAfter'>): { demandPct: number | null; multiple: number | null } {
  return {
    demandPct: sh.demandNow > 0 ? Math.round((sh.demandAfter / sh.demandNow - 1) * 100) : null,
    multiple: sh.suggestedAfter > 0 && sh.price > 0 ? Math.round((sh.price / sh.suggestedAfter) * 10) / 10 : null,
  };
}

/** 한 줄 — 「「5년」 → 「1년」 표기 · 국내 수요 약 −x%(어림) · 지금 값은 새 기준가 × k」. 수요가 줄지 않거나 셀 수 없으면 % 칸을 뺀다 */
export function labelShiftText(sh: LabelShift): string {
  const { demandPct, multiple } = labelShiftParts(sh);
  const parts = [`「${sh.change.before}」 → ${sh.change.after ? `「${sh.change.after}」 표기` : '표기 없음'}`];
  if (demandPct != null && demandPct < 0) parts.push(`국내 수요 약 −${Math.abs(demandPct)}%(어림)`);
  if (multiple != null) parts.push(`지금 값은 새 기준가 × ${multiple.toFixed(1)}`);
  return parts.join(' · ');
}
