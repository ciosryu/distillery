// 제안 만료 문구 (MKT · 화면만) — 원액 B2B 탭(대형 유통 · 위탁생산) · 수출 탭 · 증류소 탭 「받을 제안」 띠(ARCH `newChoices.ts`)가 같은 말을 쓴다.
// 제안은 만료 달의 결산에서 지운다(`deals.ts expireDeals` · `exportDeals.ts` — `expiresMonth <= s.month`). 그래서 만료 달 화면에는 아직 있고 그 턴에 받을 수 있다.
// 예전 탭은 그 달에 「0개월 후 만료」라고 했다(ARCH #1466 교차 대조에서 찾음).

/** 「n개월 후 만료」 — 만료 달이면 「이번 달 만료」 */
export const offerExpiryText = (expiresMonth: number, month: number): string => (expiresMonth - month <= 0 ? '이번 달 만료' : `${expiresMonth - month}개월 후 만료`);
