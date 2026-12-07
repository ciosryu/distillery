// [P-MKT-60 · #443 앞 오너 물음] 「다 팔 값」 기본 기간 세 안 — 제품별 길잡이 비교 (MKT · 읽기 실험 — 게임 규칙 아님).
// 판매 카드 규칙(자동 납품이면 병 + 맞는 원액, 아니면 병만 · 양쪽 찾기 · [이익 나는 바닥, 기준가 × 4] · 아는 품질)으로 기간만 바꿔 센다.
//   지금 · 다 = 6개월 · 나 = 12개월 · 가 = 통 범위 폭(상한 − 하한 + 1, 상한이 없으면 6개월)
// 쓰는 법: npx tsx scripts/experiments/mkt-horizon.ts
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../../src/store/playlog';
import { calendar, knownState, priceModeOf, type GameState } from '../../src/sim';
import { autoRestockCeiling, autoRestockFloor, currentSuggested } from '../../src/sim/economics';
import { domesticDemands, sellOutPrice } from '../../src/sim/market';
import { drainBounds, matchingCaskBottles } from '../../src/sim/pricePolicy';

const SAVES = [
  ['10차 70개월', 'docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json'],
  ['10차 153개월', 'docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json'],
  ['11차 72개월', 'docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json'],
] as const;
const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const k = (v: number) => `${(v / 1000).toFixed(1)}k`;

for (const [label, f] of SAVES) {
  const s = load(f); const ks = knownState(s); const moy = calendar(s).monthOfYear;
  const d = domesticDemands(ks, moy);
  console.log(`\n### ${label}\n`);
  console.log('| 제품 | 지금 값(기준가 배수) · 병 · 월 수요 | 범위 | 6개월(지금 · 다) | 12개월(나) | 범위 폭(가) |');
  console.log('|---|---|---|---|---|---|');
  for (const p of s.commerce.products) {
    if (p.dutyFreeOnly || p.stockBottles <= 0 || p.price <= 0) continue;
    const kp = ks.commerce.products.find((x) => x.id === p.id)!;
    const sug = currentSuggested(ks, kp); const b = drainBounds(ks, kp);
    if (sug <= 0 || !b) continue;
    const ceil = autoRestockCeiling(s, p);
    const width = Number.isFinite(ceil) ? ceil - autoRestockFloor(s, p) + 1 : null;
    const at = (h: number) => {
      const sup = p.stockBottles + (p.autoRestock ? matchingCaskBottles(s, p, h) : 0);
      const r = sellOutPrice(ks, p.id, moy, h, sup, b.lo, b.hi);
      if (!r) return '—';
      const dir = Math.abs(r.price - p.price) <= p.price * 0.05 ? '≈' : r.price > p.price ? '↑' : '↓';
      return `${k(r.price)} ×${(r.price / sug).toFixed(2)} ${dir}${r.at === 'floor' ? ' 바닥' : r.at === 'cap' ? ' 상한' : ''}`;
    };
    const range = Number.isFinite(ceil) ? `${autoRestockFloor(s, p)} ~ ${ceil}` : p.autoRestock ? '상한 없음' : '자동 납품 끔';
    console.log(`| ${p.name}${priceModeOf(p) === 'drain' ? ' (D)' : ''} | ${k(p.price)}(×${(p.price / sug).toFixed(2)}) · ${p.stockBottles} · ${Math.round(d.get(p.id)?.demandBottles ?? 0)} | ${range} | ${at(6)} | ${at(12)} | ${width ? `${width}개월: ${at(width)}` : '= 6개월'} |`);
  }
}
