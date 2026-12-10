import { describe, expect, it } from 'vitest';
import { qualityShown } from './format';

// [결정 #523] 화면 품질 표시는 100에서 자른다(표시만 — 시뮬 값은 그대로). BAL #1758: 병입 때 추정값이 최대 101.2까지 나왔다
describe('qualityShown', () => {
  it('100을 넘는 추정값은 100으로, 그 아래는 그대로 보인다', () => {
    expect(qualityShown(101.2)).toBe(100);
    expect(Math.round(qualityShown(100.6))).toBe(100);
    expect(qualityShown(100)).toBe(100);
    expect(qualityShown(87.4)).toBe(87.4);
    expect(qualityShown(0)).toBe(0);
  });
});
