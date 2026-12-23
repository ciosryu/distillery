// [제안 P-REV-11 ①] 시장 조건(Modifier)의 내부 키를 사람 말로 — 화면만(sim 불변).
// 대시보드 「현재 시장 조건」이 `ingredient:rice_domestic × 1.35`처럼 키를 그대로 보이던 것을 고친다.
import { CASKS, INGREDIENTS } from '../sim/content/production';
import { CATEGORY } from '../sim/content/categories';
import { EXPORT_MARKETS } from '../sim/content/exports';

const SCALAR: Record<string, string> = {
  energy: '에너지 비용', packaging: '포장재 값', evaporation: '숙성 증발', bulk: '원액 B2B 값', 'bulk:peated': '피티드 원액 B2B 값',
  dutyfree: '면세 수요', domestic_premium: '국내 프리미엄 수요', awareness_gain: '마케팅 인지도 효과', house_style_loss: '하우스 스타일 손실',
};
const APPEAL: Record<string, string> = { all: '모든 제품', peated: '피티드 제품', sherried: '셰리 캐스크 제품', premium: '프리미엄 제품' };
const DEMAND_GROUP: Record<string, string> = { all: '모든 주종', whisky: '위스키' };

const name = (rec: Record<string, { nameKo: string } | undefined>, id: string): string | undefined => rec[id]?.nameKo;

/** 키가 가리키는 대상(무엇이 바뀌나). 모르는 키면 undefined — 화면은 키를 보이지 않고 배수만 보인다 */
export function modifierTarget(key: string): string | undefined {
  if (SCALAR[key]) return SCALAR[key];
  const i = key.indexOf(':');
  const [fam, id] = i < 0 ? [key, ''] : [key.slice(0, i), key.slice(i + 1)];
  switch (fam) {
    case 'ingredient': { const n = name(INGREDIENTS, id); return n ? `${n} 값` : '원재료 값'; }
    case 'cask': { const n = name(CASKS as Record<string, { nameKo: string }>, id); return n ? `${n} 값` : '통 값'; }
    case 'demand': { const n = DEMAND_GROUP[id] ?? name(CATEGORY as Record<string, { nameKo: string }>, id); return n ? `${n} 수요` : '수요'; }
    case 'appeal': return `${APPEAL[id] ?? '제품'} 매력`;
    case 'consumerPrice': return '소비자가';
    case 'export': { const n = id === 'all' ? '모든 시장' : name(EXPORT_MARKETS as Record<string, { nameKo: string }>, id); return `${n ?? '수출 시장'} 수출 수요`; }
    case 'tariff': { const n = name(EXPORT_MARKETS as Record<string, { nameKo: string }>, id); return `${n ?? '수출 시장'} 관세`; }
    default: return undefined;
  }
}

/** 한 줄: 「국산 쌀 값 +35%」 · 「위스키 수요 −20%」 · 생산 0이면 「생산 중단」 · 표시만 하는 조건(교육 등 ×1)은 빈 문자열 */
export function modifierEffectText(key: string, factor: number): string {
  if (key === 'production') return factor === 0 ? '생산 중단' : `생산 ×${factor.toFixed(2)}`;
  if (key.startsWith('training:')) return '';
  const pctText = factor === 1 ? '' : `${factor > 1 ? '+' : '−'}${Math.round(Math.abs(factor - 1) * 100)}%`;
  const target = modifierTarget(key);
  if (!target) return pctText ? `영향 ${pctText}` : '';
  return pctText ? `${target} ${pctText}` : target;
}
