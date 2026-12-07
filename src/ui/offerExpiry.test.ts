// 제안 만료 문구 — 만료 달 화면에는 제안이 아직 있다(그달 결산에서 지움). 「0개월 후 만료」가 아니라 「이번 달 만료」 (MKT)
import { describe, expect, it } from 'vitest';
import { RETAIL_OFFER_MONTHS } from '../sim/deals';
import { RETAIL_OFFER_MONTHS as BAND_MONTHS } from './newChoices';
import { offerExpiryText } from './offerExpiry';

describe('제안 만료 문구', () => {
  it('남은 달이 있으면 「n개월 후 만료」 · 만료 달이면 「이번 달 만료」', () => {
    expect(offerExpiryText(87, 84)).toBe('3개월 후 만료');
    expect(offerExpiryText(87, 86)).toBe('1개월 후 만료');
    expect(offerExpiryText(87, 87)).toBe('이번 달 만료');
  });
  it('대형 유통 제안 기간은 규칙(deals.ts)과 화면 띠(newChoices.ts)가 같은 숫자다', () => {
    expect(BAND_MONTHS).toBe(RETAIL_OFFER_MONTHS);
  });
});
