// [결정 #448] 피니싱 효과를 고르기 전에 보이기 (PROD 잎 · 화면 안내 전용 — 규칙 · 값 불변). 피니싱 줄(FinishRow)이 통 종류마다 한 줄로 읽는다.
// 공개 값만 읽는다(#310): 표기 효과는 규칙 상수(FINISH_LABEL), 맛 방향은 종류별 시즈닝 향 표(SEASONING_EXTRACT)의 순서, 원가는 통 정가 × 배분 비율 ÷ 원액 LPA.
// 원액의 참 맛 · 참 품질은 읽지 않는다 — 품질 흐름은 숫자 대신 규칙 문장(FINISH_QUALITY_NOTE)으로 보인다.
import { CASK_COST_SHARE_PER_FILL, CASKS, SEASONING_EXTRACT } from './content/catalog';
import { FINISH_LABEL } from './content/market';
import { STANDARD_BOTTLE } from './economics';
import { FINISH, finishLabel } from './maturation';
import type { AxisId, CaskTypeId, SpiritLot } from './types';

export interface FinishPreview {
  /** 붙을 표기(「셰리 캐스크 피니시」) */
  label: string;
  /** 표기 효과가 켜지는 개월 · 배수(매력도 · 기대 가격) · 럭셔리 가산 — `FINISH_LABEL` 그대로 */
  minMonths: number;
  appeal: number;
  expectedPrice: number;
  luxury: number;
  /** 맛 방향 — 시즈닝 향 표에서 큰 순(색 제외, 최대 3축). 크기는 원액 · 통마다 달라 숫자 없이 방향만 */
  axes: AxisId[];
  /** 색이 짙어지는가(시즈닝 향 표에 색이 있으면) */
  darkens: boolean;
  /** 원액 원가에 붙는 새 통값 몫(원) — `transferCask`와 같은 셈(통 정가 × CASK_COST_SHARE_PER_FILL) */
  caskShare: number;
  /** 위 몫을 표준 위스키 병(700mL · 40%)으로 나눈 병당 원가(원). 원액이 없으면 0 */
  perBottle: number;
  /** 옮길 때 잃는 원액(L) */
  lossL: number;
}

/** 원액 `lot`을 `toTypeId` 통으로 피니싱하면 무엇이 바뀌나 — 화면 안내용. 시즈닝 없는 통이면 null */
export function finishPreview(lot: Pick<SpiritLot, 'volumeL' | 'abv'>, toTypeId: CaskTypeId): FinishPreview | null {
  const def = CASKS[toTypeId];
  if (!def || def.seasoningType === 'none') return null;
  const extract = Object.entries(SEASONING_EXTRACT[def.seasoningType]) as [AxisId, number][];
  const axes = extract.filter(([k, v]) => k !== 'color' && v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
  const keep = lot.volumeL * (1 - FINISH.lossShare);
  const lpa = keep * lot.abv;
  const caskShare = def.price * CASK_COST_SHARE_PER_FILL;
  const bottleLPA = (STANDARD_BOTTLE.whisky.bottleMl / 1000) * STANDARD_BOTTLE.whisky.abv;
  return {
    label: finishLabel(toTypeId), minMonths: FINISH_LABEL.minMonths, appeal: FINISH_LABEL.appeal, expectedPrice: FINISH_LABEL.expectedPrice, luxury: FINISH_LABEL.luxury,
    axes, darkens: (SEASONING_EXTRACT[def.seasoningType].color ?? 0) > 0,
    caskShare, perBottle: lpa > 0 ? (caskShare / lpa) * bottleLPA : 0, lossL: lot.volumeL * FINISH.lossShare,
  };
}

/**
 * [결정 #448] 품질 흐름 — 통별 숫자 대신 규칙 문장. 근거: `scripts/experiments/prod-finish-sweep.ts`(판 세이브 8개 · 몰트 125통 × 시즈닝 통 4종, 옮김 − 안 옮김 참 품질).
 * 목재 4년(48개월) 넘은 원액은 3 ~ 6개월이 꼭대기이고 12개월부터 안 옮긴 통보다 낮아진다. 더 어린 원액은 활성 통에서 품질이 오르기도 하지만 12개월을 넘기면 내려간다(24 < 12개월이 84%)
 */
export const FINISH_QUALITY_AGE_MONTHS = 48;
export function finishQualityNote(oakMonths: number): string {
  const [lo, hi] = FINISH.recommendedMonths;
  return oakMonths >= FINISH_QUALITY_AGE_MONTHS
    ? `품질은 ${lo} ~ ${hi}개월이면 거의 그대로, ${FINISH.longWarnMonths}개월을 넘기면 내려간다`
    : `품질은 ${lo} ~ ${hi}개월이면 거의 그대로이거나 조금 오른다(어린 원액), ${FINISH.longWarnMonths}개월을 넘기면 내려간다`;
}
