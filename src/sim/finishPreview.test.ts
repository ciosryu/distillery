// [결정 #448] 피니싱 미리 보기 — 공개 값만 · transferCask와 같은 원가 셈 · 권장 기간 상수
import { describe, expect, it } from 'vitest';
import { CASK_COST_SHARE_PER_FILL, CASKS, FINISH_LABEL } from './content/catalog';
import { FINISH } from './maturation';
import { FINISH_QUALITY_AGE_MONTHS, finishPreview, finishQualityNote } from './finishPreview';

describe('finishPreview — [결정 #448] 고르기 전에 효과 보이기', () => {
  const lot = { volumeL: 190, abv: 0.6 };
  it('표기 효과는 FINISH_LABEL 그대로 · 맛 방향은 시즈닝 향 표 큰 순(색 제외)', () => {
    const pv = finishPreview(lot, 'sherry_hogshead')!;
    expect(pv.label).toBe('셰리 캐스크 피니시');
    expect(pv).toMatchObject({ minMonths: FINISH_LABEL.minMonths, appeal: FINISH_LABEL.appeal, expectedPrice: FINISH_LABEL.expectedPrice, luxury: FINISH_LABEL.luxury });
    expect(pv.axes).toEqual(['dried_fruit', 'sweetness', 'nutty_rancio']);
    expect(pv.darkens).toBe(true);
    expect(finishPreview(lot, 'ex_bourbon_barrel')!.axes).toEqual(['vanilla_caramel', 'sweetness', 'tropical']);
    expect(finishPreview(lot, 'ex_bourbon_barrel')!.darkens).toBe(false);
  });
  it('원가는 transferCask와 같은 셈(통 정가 × 1/3) · 병당은 700mL 40% 기준', () => {
    const pv = finishPreview(lot, 'sherry_hogshead')!;
    expect(pv.caskShare).toBeCloseTo(CASKS.sherry_hogshead.price * CASK_COST_SHARE_PER_FILL);
    const lpa = 190 * (1 - FINISH.lossShare) * 0.6;
    expect(pv.perBottle).toBeCloseTo((pv.caskShare / lpa) * 0.28);
    expect(pv.lossL).toBeCloseTo(190 * FINISH.lossShare);
    expect(finishPreview({ volumeL: 0, abv: 0.6 }, 'port_pipe')!.perBottle).toBe(0);
  });
  it('시즈닝 없는 통은 null', () => {
    expect(finishPreview(lot, 'virgin_oak_barrel')).toBeNull();
  });
  it('권장 3 ~ 6개월 · 경고 12개월 · 품질 문장은 4년 문턱으로 나뉜다', () => {
    expect(FINISH.recommendedMonths).toEqual([3, 6]);
    expect(FINISH.longWarnMonths).toBe(12);
    expect(finishQualityNote(FINISH_QUALITY_AGE_MONTHS)).toBe('품질은 3 ~ 6개월이면 거의 그대로, 12개월을 넘기면 내려간다');
    expect(finishQualityNote(FINISH_QUALITY_AGE_MONTHS - 1)).toMatch(/조금 오른다\(어린 원액\), 12개월을 넘기면 내려간다$/);
  });
});
