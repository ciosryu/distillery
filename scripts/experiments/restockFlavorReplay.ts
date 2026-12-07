// [결정 #437 ②] R4 「조건으로 자동 납품」 실측 재생 — 설계 docs/design/prod-restock-blend.md §17.3 (PROD · [결정 #467] 대조용)
// 쓰기: npx tsx scripts/experiments/restockFlavorReplay.ts [달 수 = 24] [세이브 경로 …]
//   세이브마다 통 원액으로 채우는 위스키 제품(블렌디드 제외) 모두에 자동 납품(켜져 있던 개월분 · 없으면 3개월분)을 켜고
//   (가) 향미 방향 없이(어린 통부터) (나) 모두 「지금 맛 유지」로 사람 없이 진행한다. 한 번이라도 채운 제품만 표에 적는다.
// 참 향미 · 참 품질을 읽는다 — 재생 스크립트만의 값이다(게임 화면 · 규칙은 읽지 않는다).
import { readFileSync } from 'node:fs';
import { advanceMonth, applyAction } from '../../src/sim/index';
import { hexOf } from '../../src/sim/blendRadar';
import { knownReads } from '../../src/sim/blendTable';
import { autoRestockFloor, autoRestockPlan, autoRestockShortReason } from '../../src/sim/economics';
import { migrateSave } from '../../src/sim/migrate';
import type { GameState, Product } from '../../src/sim/types';

const DEFAULT_SAVES = [
  'docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json',
  'docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json',
  'docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json',
  'docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json',
];
const N = Number(process.argv[2] ?? 24);
const SAVES = process.argv.length > 3 ? process.argv.slice(3) : DEFAULT_SAVES;
const load = (path: string): GameState => migrateSave(JSON.parse(readFileSync(path, 'utf8')).save)!;
type Hex = Record<string, number>;
/** 육각형 6축 유클리드 거리 */
const dist = (a: Hex | null | undefined, b: Hex | null | undefined): number => (!a || !b ? NaN : Math.sqrt(Object.keys(a).reduce((t, k) => t + (a[k]! - b[k]!) ** 2, 0)));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const label = (path: string) => { const s = load(path); return `${path.match(/playtest\/(\d+)\//)?.[1] ?? '?'}차 ${s.month}개월`; };

interface Row { fdrift: number; fstep: number; save: string; name: string; variant: string; fills: number; bottles: number; short: number; out: number; q0: number; q1: number; drift: number; known: number; revenue: number }
const VARIANTS = ['어린 통부터', '지금 맛 유지'] as const;
const rows: Row[] = [];
const noPlan: Record<string, { all: number; flavor: number; flavorOnly: number }> = {};

for (const path of SAVES) {
  for (const variant of VARIANTS) {
    let s = load(path);
    const ids: string[] = [];
    for (const p of [...s.commerce.products]) {
      if (p.restockMix || !/whisky/.test(p.category)) continue; // 블렌디드(레시피 비율) 제외 — 단종 제품은 목록(commerce.products)에 없다
      const src = p.autoRestockSource ?? { vessel: 'oak' as const, months: Math.max(1, autoRestockFloor(s, p)) };
      if (src.vessel !== 'oak') continue;
      const source = (variant === '지금 맛 유지' ? { ...src, flavor: { kind: 'keep' } } : src) as Product['autoRestockSource'];
      const r = applyAction(s, { type: 'setAutoRestock', productId: p.id, months: p.autoRestock ?? 3, source });
      if (r.error) continue;
      s = r.state;
      ids.push(p.id);
    }
    const get = (id: string) => s.commerce.products.find((x) => x.id === id)!;
    const start = new Map(ids.map((id) => [id, { hex: { ...(get(id).hex as Hex) }, q: get(id).quality, known: get(id).qualityKnown?.hex ? { ...(get(id).qualityKnown!.hex as Hex) } : null }]));
    const stat = new Map(ids.map((id) => [id, { fills: 0, bottles: 0, short: 0, out: 0, sum: 0, revenue: 0, fsum: 0, step: 0, prev: { ...(get(id).hex as Hex) } }]));
    const np = (noPlan[variant] ??= { all: 0, flavor: 0, flavorOnly: 0 });
    for (let i = 0; i < N; i++) {
      s = advanceMonth(s);
      const rep = s.history.reports.at(-1)!;
      for (const id of ids) {
        const p = get(id), st = stat.get(id)!;
        let filledNow = false;
        for (const n of rep.notes) {
          if (!n.startsWith(`자동 납품 「${p.name}」`)) continue;
          const m = n.match(/\+(\d[\d,]*)병/);
          if (m) { filledNow = true; st.fills++; st.bottles += Number(m[1]!.replace(/,/g, '')); }
          if (/못 채웠다|까지만/.test(n)) st.short++; // 일부만 채운 달 + 못 채운 달
        }
        if (p.stockBottles <= 0) { // 품절 달 = 결산 뒤 재고 0
          st.out++;
          if (!autoRestockPlan(s, p)) {
            const why = (autoRestockShortReason(s, p) ?? '').split(' · ').filter(Boolean);
            np.all++;
            if (why.some((x) => x.includes('향미 방향'))) { np.flavor++; if (why.length === 1) np.flavorOnly++; }
          }
        }
        st.sum += dist(start.get(id)!.hex, p.hex as Hex); // 참 향미 이동 = 시작 때 참 육각형과의 거리(결산 뒤, 달마다)
        if (filledNow) { st.fsum += dist(start.get(id)!.hex, p.hex as Hex); st.step += dist(st.prev, p.hex as Hex); } // 채운 달만(MKT 대조 반론 — 못 채운 달이 이동을 낮추는 몫을 뺀다)
        st.prev = { ...(p.hex as Hex) };
        st.revenue += rep.sales.filter((x) => x.productId === id).reduce((t, x) => t + x.revenue, 0); // MonthReport.sales(제품 병입 매출 줄)의 revenue
      }
    }
    for (const id of ids) {
      const p = get(id), st = stat.get(id)!, a = start.get(id)!;
      rows.push({ save: label(path), name: p.name, variant, fills: st.fills, bottles: st.bottles, short: st.short, out: st.out, q0: a.q, q1: p.quality, drift: st.sum / N, fdrift: st.fills ? st.fsum / st.fills : NaN, fstep: st.fills ? st.step / st.fills : NaN, known: dist(a.known, p.qualityKnown?.hex as Hex | undefined), revenue: st.revenue });
    }
  }
}

// 한 번이라도(어느 갈래에서든) 채운 제품만
const filled = new Set(rows.filter((r) => r.fills > 0).map((r) => `${r.save}|${r.name}`));
const shown = rows.filter((r) => filled.has(`${r.save}|${r.name}`));
console.log(`\n**R4 재생 — ${N}달 · 세이브 ${SAVES.length}개 · 채운 제품 ${filled.size}건**\n`);
console.log('| 세이브 | 제품 | 방식 | 채운 달 | 병 | 일부 · 못 채움 달 | 품절 달 | 참 품질 | 참 향미 이동(달 평균) | 채운 달 한 번 걸음 | 아는 향미 이동(끝) | 매출(백만) |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of shown) console.log(`| ${r.save} | ${r.name} | ${r.variant} | ${r.fills} | ${r.bottles.toLocaleString()} | ${r.short} | ${r.out} | ${r.q0.toFixed(1)}→${r.q1.toFixed(1)} | ${r.drift.toFixed(1)} | ${Number.isNaN(r.fstep) ? '—' : r.fstep.toFixed(2)} | ${r.known.toFixed(1)} | ${Math.round(r.revenue / 1e6)} |`);
console.log(`\n| 합계(${filled.size}건) | 채운 달 | 병 | 일부 · 못 채움 달 | 품절 달 | 참 향미 이동 평균 | 매출 합(백만) |\n| --- | --- | --- | --- | --- | --- | --- |`);
for (const v of VARIANTS) {
  const rs = shown.filter((r) => r.variant === v);
  const sum = (f: (r: Row) => number) => rs.reduce((t, r) => t + f(r), 0);
  console.log(`| ${v} | ${sum((r) => r.fills)} | ${sum((r) => r.bottles).toLocaleString()} | ${sum((r) => r.short)} | ${sum((r) => r.out)} | ${avg(rs.map((r) => r.drift)).toFixed(1)} | ${Math.round(sum((r) => r.revenue) / 1e6).toLocaleString()} |`);
}
console.log('\n채운 달만 — 이동(시작과의 거리 · 채운 달 평균) · 한 번 걸음(직전 달 → 채운 뒤 거리 · 채운 달 평균), 채운 달 가중:');
for (const v of VARIANTS) {
  const rs = shown.filter((r) => r.variant === v && r.fills > 0);
  const w = rs.reduce((t, r) => t + r.fills, 0);
  console.log(`- ${v}: 이동 ${(rs.reduce((t, r) => t + r.fdrift * r.fills, 0) / w).toFixed(1)} · 한 번 걸음 ${(rs.reduce((t, r) => t + r.fstep * r.fills, 0) / w).toFixed(2)} (채운 달 ${w})`);
}
console.log('\n품절이고 자동 납품 계획이 안 서는 제품 · 달(자동 납품을 켠 모든 제품):');
for (const v of VARIANTS) console.log(`- ${v}: ${noPlan[v]!.all} — 까닭에 「향미 방향」이 든 달 ${noPlan[v]!.flavor} · 그것이 유일한 까닭인 달 ${noPlan[v]!.flavorOnly}`);

// 샘플 기록의 오차 — 읽기(아는 육각형) ↔ 참 육각형
console.log('\n| 세이브 | 기록 있는 찬 통 | 읽기 ↔ 참 향미 거리 평균 | σ 평균 | 기록 나이 평균(달) | 위스키 제품의 추정 ↔ 참 향미 거리(평균 · 범위) |\n| --- | --- | --- | --- | --- | --- |');
for (const path of SAVES) {
  const s = load(path);
  const reads = knownReads(s);
  const cs = s.inventory.casks.filter((c) => c.contents && reads.has(c.id));
  const d = cs.map((c) => dist(reads.get(c.id)!.hex as unknown as Hex, hexOf(c.contents!.flavor) as unknown as Hex));
  const pd = s.commerce.products.filter((p) => /whisky/.test(p.category) && p.hex && p.qualityKnown?.hex).map((p) => dist(p.hex as Hex, p.qualityKnown!.hex as Hex));
  console.log(`| ${label(path)} | ${cs.length} | ${avg(d).toFixed(1)} | ${avg(cs.map((c) => reads.get(c.id)!.sigma)).toFixed(1)} | ${avg(cs.map((c) => s.month - reads.get(c.id)!.month)).toFixed(0)} | ${avg(pd).toFixed(1)} · ${Math.min(...pd).toFixed(1)} ~ ${Math.max(...pd).toFixed(1)} (${pd.length}개) |`);
}
