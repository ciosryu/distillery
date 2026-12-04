// [P-MKT-59 · 결정 #444 ⑤] 숙성 소주 표기를 잃을 「채울 원액」 미리 경고 (MKT · 화면만 — 판매 화면 「채울 원액」 고르기 아래).
// 11차 「오크소주」: 채울 원액이 오크 1개월↑였다. 57 · 58개월에 통이 없어 멈췄다가 59개월에 1개월 통으로 채워, 짧은 쪽 규칙(#221 — 보충 뒤 숙성 개월은
// 남은 재고와 새 병 가운데 짧은 쪽)으로 「오크 숙성」 표기를 잃었다. 셈으로 표기만 잃어도 수요 ×0.79였다(docs/playtest/11/mkt.md §3). 알린 화면이 없었다.
// 6개월 문턱(`AGED_WHITE.minMonths`)을 넘을 때만 알린다 — 1년 → 6개월처럼 단계만 내려가면 −4% 안팎이라 잡음이 된다. **읽기만** · 아는 품질(ks)로 센다(I2)
import { domesticDemands, restockLabelChange, type GameState, type Product } from '../sim';
import { AGED_WHITE } from '../sim/content/market';

export interface AgedLabelWarn {
  /** 지금 표기(예: 「오크 1년 숙성」) */
  label: string;
  /** 고른 원액 */
  source: NonNullable<Product['autoRestockSource']>;
  /** 고른 원액이 섞인 뒤 숙성 개월(짧은 쪽) */
  monthsAfter: number;
  /** 이번 달 국내 수요 — 지금 · 표기를 잃은 뒤(같은 값 · 같은 진열, 어림) */
  demandNow: number;
  demandAfter: number;
}

/** 보충할 새 배치의 표기 필드 — PROD `restockLabelChange`의 두 번째 인자와 같다(병입 미리 보기 · 채울 원액) */
export type LabelBatch = Parameters<typeof restockLabelChange>[1];

/** 보충 뒤 제품 표기 필드 — `restockLabelChange` · `restockedProduct`와 같은 짧은 쪽 규칙(재고가 남아 있으면 min, 0이면 새 배치 그대로) */
function afterFields(old: Product, b: LabelBatch): Pick<Product, 'ageYears' | 'oakMonths' | 'restMonths'> {
  if (old.stockBottles <= 0) return { ageYears: b.ageYears ?? null, oakMonths: b.oakMonths, restMonths: b.restMonths };
  const ageYears = old.ageYears == null || b.ageYears == null ? (old.ageYears ?? b.ageYears ?? null) : Math.min(old.ageYears, b.ageYears);
  return { ageYears, oakMonths: Math.min(old.oakMonths ?? b.oakMonths ?? 0, b.oakMonths ?? old.oakMonths ?? 0), restMonths: Math.min(old.restMonths ?? 0, b.restMonths ?? 0) };
}

/**
 * [P-MKT-59 뒷정리] 보충하면 숙성 표기가 바뀌는가 + 이번 달 국내 수요 전 · 후(같은 값 · 같은 진열, 표기 필드만 바꾼 아는 품질 어림). 표기가 그대로면 null.
 * 표기 판정은 PROD `restockLabelChange` 그대로 — 판매 화면 「채울 원액」 경고와 병입 화면 보충 줄이 같은 판정 · 같은 수요 %를 말하게. ks = knownState(s), p는 참 상태 제품
 */
export function labelDemandShift(ks: GameState, p: Product, monthOfYear: number, batch: LabelBatch): { change: NonNullable<ReturnType<typeof restockLabelChange>>; fields: Pick<Product, 'ageYears' | 'oakMonths' | 'restMonths'>; demandNow: number; demandAfter: number } | null {
  const change = restockLabelChange(p, batch);
  if (!change) return null;
  if (!ks.commerce.products.some((x) => x.id === p.id)) return null;
  const fields = afterFields(p, batch);
  const after: GameState = { ...ks, commerce: { ...ks.commerce, products: ks.commerce.products.map((x) => (x.id === p.id ? { ...x, ...fields } : x)) } };
  const demandNow = domesticDemands(ks, monthOfYear).get(p.id)?.demandBottles ?? 0;
  const demandAfter = domesticDemands(after, monthOfYear).get(p.id)?.demandBottles ?? 0;
  return { change, fields, demandNow, demandAfter };
}

/**
 * 「채울 원액」으로 `source`를 고르면(이미 골랐으면 지금 값) 보충 뒤 숙성 소주 표기를 잃는가(6개월 문턱 — 단계만 내려가면 알리지 않는다). 잃지 않으면 null.
 * 새 배치 = 고른 용기에서 고른 개월(다른 용기 · 탱크 원액이면 그 용기 개월은 0). 자동 납품은 고른 개월 이상 통 중 어린 통부터 쓰므로
 * 「그 개월 통이 섞이면」이다(더 묵은 통만 있으면 실제로는 덜 내려간다). ks = knownState(s)
 */
export function agedLabelLossWarn(ks: GameState, p: Product, monthOfYear: number, source: Product['autoRestockSource'] | null | undefined): AgedLabelWarn | null {
  if (!source || !AGED_WHITE.categories.includes(p.category)) return null;
  const batch: LabelBatch = { ageYears: p.ageYears, oakMonths: source.vessel === 'oak' ? source.months : 0, restMonths: source.vessel === 'onggi' ? source.months : 0 };
  const sh = labelDemandShift(ks, p, monthOfYear, batch);
  if (!sh || !sh.change.lost) return null;
  return { label: sh.change.before, source, monthsAfter: Math.max(sh.fields.oakMonths ?? 0, sh.fields.restMonths ?? 0), demandNow: sh.demandNow, demandAfter: sh.demandAfter };
}

/** 경고 한 줄 — 수요 변화는 반올림한 %(수요가 0이면 숫자 없이) */
export function agedLabelWarnText(w: AgedLabelWarn): string {
  const pct = w.demandNow > 0 ? Math.round((w.demandAfter / w.demandNow - 1) * 100) : null;
  const when = w.source.vessel === 'tank' ? '탱크 원액이 섞이면' : `${w.source.vessel === 'onggi' ? '옹기' : '오크'} ${w.source.months}개월 통이 섞이면`;
  return `⚠ ${when} 보충 뒤 「${w.label}」 표기를 잃는다(짧은 쪽 · ${AGED_WHITE.minMonths}개월 미만)${pct != null && pct < 0 ? ` — 이번 달 국내 수요 약 −${Math.abs(pct)}%(어림)` : ''}`;
}
