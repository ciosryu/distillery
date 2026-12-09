// MKT 측정 손잡이 (단계 T 「T 첫 일」 — docs/design/mkt-stage-t.md 0절 · bal-plan.md §4.1) — 환경 변수로 켠다. 아무것도 안 주면 아무 일도 하지 않는다(출력 불변).
//   PRICE_K=<곡률>   수요 곡선 k (`PRICE_CURVE.k`, 지금 1) — T9 (다)
//   RHO=<ρ>          같은 범주 나눔 ρ (`SKU.rho`, 지금 3 · `SKU.rhoBrand` 2보다 커야 한다) — MKT-M2 · T-MKT-5
//   MARKET=<배수>    국내 점유 상한 배수 (`SKU.domesticShareCap`, 지금 1.08 — [결정 #307])에 **곱한다**. 모든 지역 국내 시장 · 수출 · 면세는 그대로
//   YOUNG_SPLIT=future  [결정 #502 · P-MKT-66 (가)] 정책 D · 길잡이 공급 셈에서 들어올 어린 통을 「앞으로 쓸 수 있는 진열 제품 수」로 나눈다(`PRICE_POLICY.youngSplit`, 기본 h)
// 실험 안에서만 콘텐츠 값을 바꾼다 — 게임 코드 · 기본 출력은 그대로다. 같은 프로세스에서 여러 번 불러도 한 번만 건다(mkt-p8v → mvp-human).
// 쓰는 법: 실험 스크립트 맨 앞에서 applyMktKnobs()를 부른다. P8(mvp-human.ts)이 부르므로 mgt-x0r.ts · mkt-p8v.ts도 같이 듣는다.
// balance-sim.ts는 BAL이 같은 이름으로 붙인다(bal-plan.md §4.1).
import { PRICE_CURVE, SKU } from '../../src/sim/content/market';
import { PRICE_POLICY } from '../../src/sim/pricePolicy';

let applied: string | null = null;

/** 환경 변수를 MKT 손잡이에 넣는다. 켠 것이 있으면 한 줄 설명(stderr)을 남긴다 */
export function applyMktKnobs(env: NodeJS.ProcessEnv = process.env): string {
  if (applied != null) return applied;
  const on: string[] = [];
  const num = (k: string) => {
    const v = env[k];
    if (v == null || v === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`MKT 손잡이 ${k}=${v}가 숫자가 아니다`);
    return n;
  };
  const k = num('PRICE_K');
  if (k != null) {
    if (k <= 0) throw new Error(`PRICE_K=${k} — 0보다 커야 한다`);
    PRICE_CURVE.k = k; on.push(`k=${k}`);
  }
  const rho = num('RHO');
  if (rho != null) {
    if (rho <= SKU.rhoBrand) throw new Error(`RHO=${rho} — 브랜드 사이 ρ(${SKU.rhoBrand})보다 커야 한다`);
    SKU.rho = rho; on.push(`ρ=${rho}`);
  }
  const market = num('MARKET');
  if (market != null) {
    if (market <= 0) throw new Error(`MARKET=${market} — 0보다 커야 한다`);
    SKU.domesticShareCap *= market; on.push(`국내 점유 상한 ×${market}(→ ×${+SKU.domesticShareCap.toFixed(4)})`);
  }
  const split = env.YOUNG_SPLIT;
  if (split != null && split !== '') {
    if (split !== 'h' && split !== 'future') throw new Error(`YOUNG_SPLIT=${split} — h · future 중 하나`);
    if (split === 'future') { (PRICE_POLICY as { youngSplit: string }).youngSplit = split; on.push('어린 통 나눔=future'); }
  }
  applied = on.join(' ');
  if (applied) console.error(`MKT 손잡이: ${applied}`);
  return applied;
}
