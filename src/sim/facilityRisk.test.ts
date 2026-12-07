// [결정 #444] ⑤ P-MGT-74 — 방재 설비 카드의 「이 입지에서 막는 재해 · 확률 · 한 번 피해」(events.ts facilityRisks · facilityRiskLine)
import { describe, expect, it } from 'vitest';
import { newGame } from './newGame';
import { EVENT_RATE, facilityRiskLine, facilityRisks } from './events';
import { EVENT } from './content/events';
import { REGIONS } from './content/regions';

describe('facilityRisks (P-MGT-74)', () => {
  const kr = newGame({ seed: 1, region: 'KR' });
  it('김포(KR 기본 입지): 태풍 · 침수 설비는 침수만 막는다 — 태풍은 JP · TW · 제주', () => {
    const r = facilityRisks(kr, 'facility_storm');
    expect(r.map((x) => [x.defId, x.here])).toEqual([['typhoon', false], ['flood', true]]);
    const p = EVENT.flood!.chance * (REGIONS.KR.eventWeights.disaster ?? 1) * EVENT_RATE;
    const flood = r.find((x) => x.defId === 'flood')!;
    expect(flood.monthChance).toBeCloseTo(p, 10);
    expect(flood.yearChance).toBeCloseTo(1 - (1 - p) ** 2, 10); // 7 · 8월 두 달
    expect(flood.damage).toEqual(['통 원액 2% 잃음', '생산 1개월 멈춤', '현금 −1,000만 원']);
    expect(facilityRiskLine(kr, 'facility_storm')).toBe('이 입지: 집중호우 침수 — 7 · 8월 · 한 해 약 8% · 한 번 통 원액 2% 잃음 · 생산 1개월 멈춤 · 현금 −1,000만 원 / 태풍 상륙: 이 입지에서 일어나지 않음');
  });
  it('제주 입지는 태풍이 들어온다(입지 이벤트 #86)', () => {
    const j = newGame({ seed: 1, region: 'KR', site: 'jeju' });
    expect(facilityRisks(j, 'facility_storm').every((x) => x.here)).toBe(true);
  });
  it('폭설은 채운 통이 있을 때 · 통 소실 범위 · 증류기 멈춤', () => {
    const r = facilityRisks(kr, 'facility_snow')[0]!;
    expect(r.needsFilledCasks).toBe(true);
    expect(r.damage).toEqual(['통 1 ~ 3% 잃음', '증류기 1대 1개월 멈춤', '현금 −2,000만 원']);
    expect(facilityRiskLine(kr, 'facility_snow')).toContain('12 · 1 · 2월(채운 통이 있을 때) · 한 해 약 18%');
  });
  it('막을 재해가 이 지역에 없으면 그렇게 적고, 방재 설비가 아니면 빈 문자열', () => {
    expect(facilityRiskLine(kr, 'facility_seismic')).toBe('이 입지에는 막을 재해가 없음(지진)');
    expect(facilityRiskLine(kr, 'kr_farm_registration')).toBe('');
    expect(facilityRisks(kr, 'pot_onion_1000')).toEqual([]);
  });
  it('상태를 바꾸지 않는다', () => {
    const before = JSON.stringify(kr);
    for (const id of ['facility_storm', 'facility_snow', 'facility_heating', 'facility_dehumid', 'facility_seismic']) facilityRiskLine(kr, id);
    expect(JSON.stringify(kr)).toBe(before);
  });
});
