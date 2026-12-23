// 대형 유통 납품 제안 줄의 「자동 납품이 더 병입한다」 한 줄 (P-PROD-100 · MKT 문구, 2026-12-08 PM 찬성 — n > 0일 때만 · 결과를 말하는 문구)
// 고르기는 PROD economics.ts `autoRestockRetailShare`와 같다: 그 범주에서 납품에 낼 수 있는 자동 납품 제품 중 먼저 만든 제품 하나가 월 물량을 맡는다
import { retailDrawEligible, type GameState, type Product, type ProductCategory } from '../sim';
import { autoRestockMonths } from '../sim/economics';

/** 이 범주의 자동 납품 제품(납품에 낼 수 있는 것) — 먼저 만든 순. [0]이 계약 몫을 맡는다. 없으면 빈 배열 */
export function retailRestockers(s: GameState, category: ProductCategory): Product[] {
  return s.commerce.products.filter((x) => x.category === category && x.autoRestock && retailDrawEligible(s, x)).sort((a, b) => a.createdMonth - b.createdMonth);
}

/** 체결 첫 달에 그 제품의 자동 납품이 더 병입할 수 있는 최대 병 수 — 목표 = ⌈(판매 속도 + 월 물량) × 자동 납품 개월⌉이라 첫 달에 월 물량 × 개월만큼 한꺼번에 오른다(PROD 확인 · 2026-12-08). 개월은 엔진과 같은 `autoRestockMonths` — 위스키는 3 · 6을 골라도 2([결정 #544]) */
export const retailRestockFirstMonth = (p: Product, bottlesPerMonth: number): number => bottlesPerMonth * autoRestockMonths(p);
