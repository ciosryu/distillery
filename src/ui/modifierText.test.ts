import { describe, expect, it } from 'vitest';
import { EVENTS } from '../sim/content/events';
import { modifierEffectText, modifierTarget } from './modifierText';

describe('[제안 P-REV-11 ①] 시장 조건을 사람 말로', () => {
  it('키 대신 대상과 % — 오너 11차 85개월 화면에 보이던 둘', () => {
    expect(modifierEffectText('ingredient:rice_domestic', 1.35)).toBe('국산 쌀 값 +35%');
    expect(modifierEffectText('training:S38', 1)).toBe(''); // 교육 중 표시일 뿐 — 라벨(「○○ 교육」)이 말한다
  });
  it('주종 · 통 · 생산 중단 · 내림', () => {
    expect(modifierEffectText('demand:whisky', 0.8)).toBe('위스키 수요 −20%');
    expect(modifierEffectText('cask:ex_bourbon_barrel', 1.4)).toBe('ex-버번 배럴 200L 값 +40%');
    expect(modifierEffectText('production', 0)).toBe('생산 중단');
    expect(modifierEffectText('packaging', 1.5)).toBe('포장재 값 +50%');
  });
  it('모르는 키도 키를 그대로 내보내지 않는다', () => {
    const t = modifierEffectText('some_new:key_x', 1.2);
    expect(t).toBe('영향 +20%');
    expect(t).not.toContain('some_new');
  });
  it('이벤트 콘텐츠가 만드는 모든 키에 대상 말이 있다', () => {
    const keys = new Set<string>();
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) { v.forEach(walk); return; }
      if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        if (o.type === 'modifier' && typeof o.key === 'string') keys.add(o.key);
        Object.values(o).forEach(walk);
      }
    };
    walk(EVENTS);
    expect(keys.size).toBeGreaterThan(10);
    for (const k of keys) if (k !== 'production') expect(modifierTarget(k), k).toBeDefined();
  });
});
