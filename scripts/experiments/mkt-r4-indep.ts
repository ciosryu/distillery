// [결정 #467] R4 「지금 맛 유지」 대조 — MKT 독립 셈 (읽기 실험 · 게임 규칙 아님 · 봇 출력과 무관)
// PROD restockFlavorReplay.ts와 설정(제품 9건 · 세이브 넷 · 24달 · 자동 납품 켬)만 같고 세는 길이 다르다:
//   채운 병 = 재고 흐름(달 끝 − 달 처음 + 나간 병 · 메모 줄을 안 읽음) · 매출 = rep.sales와 판매 사건(saleEvents)을 따로 · 이동 · 걸음은 6축 거리를 직접
// 쓰기: [KEEP=1] npx tsx scripts/experiments/mkt-r4-indep.ts   — KEEP=1이면 원천에 flavor: {kind:'keep'}를 더한다
//   ⚠ main은 flavor 필드를 모르는 채 버려 KEEP=1도 어린 통부터와 같게 찍힌다 — 「지금 맛 유지」 값은 R4 코드가 있는 가지(PROD draft #1511)에서 돌린다
import { readFileSync } from 'node:fs';
import { advanceMonth, applyAction } from '../../src/sim/index';
import { autoRestockFloor } from '../../src/sim/economics';
import { HEX_AXES } from '../../src/sim/blendRadar';
import { migrateSave } from '../../src/sim/migrate';
import type { GameState, Product } from '../../src/sim/types';
const SAVES = ['docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json', 'docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json', 'docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json'];
const N = 24;
const KEEP = process.env.KEEP === '1';
let T = { fd: 0, step: 0, fills: 0, bottles: 0, out: 0, rev: 0, revEv: 0, drift: [] as number[], lostMonths: 0, soldOutInMonth: 0 };
for (const path of SAVES) {
  let s: GameState = migrateSave(JSON.parse(readFileSync(path, 'utf8')).save)!;
  const m0 = s.month;
  const ids: string[] = [];
  for (const p of [...s.commerce.products]) {
    if (p.restockMix || !/whisky/.test(p.category)) continue;
    const src = p.autoRestockSource ?? { vessel: 'oak' as const, months: Math.max(1, autoRestockFloor(s, p)) };
    if (src.vessel !== 'oak') continue;
    const r = applyAction(s, { type: 'setAutoRestock', productId: p.id, months: p.autoRestock ?? 3, source: (KEEP ? { ...src, flavor: { kind: 'keep' } } : src) as Product['autoRestockSource'] });
    if (r.error) continue;
    s = r.state; ids.push(p.id);
  }
  const get = (st: GameState, id: string) => st.commerce.products.find((x) => x.id === id)!;
  const hex0 = new Map(ids.map((id) => [id, { ...(get(s, id).hex as Record<string, number>) }]));
  const acc = new Map(ids.map((id) => [id, { fills: 0, bottles: 0, out: 0, rev: 0, revEv: 0, drift: 0, lost: 0, evMissing: 0, other: 0, fd: 0, step: 0 }]));
  for (let i = 0; i < N; i++) {
    const before = new Map(ids.map((id) => [id, get(s, id).stockBottles]));
    const hexBefore = new Map(ids.map((id) => [id, { ...(get(s, id).hex as Record<string, number>) }]));
    s = advanceMonth(s);
    const rep = s.history.reports.at(-1)!;
    for (const id of ids) {
      const p = get(s, id), a = acc.get(id)!;
      const dom = rep.sales.filter((x) => x.productId === id);
      const exp = (rep.exports ?? []).filter((x) => x.productId === id);
      const out = dom.reduce((t, x) => t + x.bottles, 0) + exp.reduce((t, x) => t + x.bottles, 0);
      const ev = (rep.saleEvents ?? []).filter((x) => x.productId === id);
      const evOut = ev.reduce((t, x) => t + x.bottles, 0);
      if (evOut !== out) a.evMissing++;
      const added = p.stockBottles - before.get(id)! + Math.max(out, evOut);
      if (added > 0) { a.fills++; a.bottles += added; }
      if (added < 0) a.other++;
      if (p.stockBottles <= 0) a.out++;
      if (dom.some((x) => x.demandBottles > x.bottles)) a.lost++;
      a.rev += dom.reduce((t, x) => t + x.revenue, 0);
      a.revEv += ev.filter((x) => x.kind === 'domestic' || x.kind === 'dutyfree').reduce((t, x) => t + x.bottles * x.unitPrice, 0);
      const h = p.hex as Record<string, number>, h0 = hex0.get(id)!;
      const dd = Math.sqrt(HEX_AXES.reduce((t, k) => t + (h[k]! - h0[k]!) ** 2, 0));
      a.drift += dd;
      if (added > 0) { a.fd += dd; const hb = hexBefore.get(id)!; a.step += Math.sqrt(HEX_AXES.reduce((t, k) => t + (h[k]! - hb[k]!) ** 2, 0)); }
    }
  }
  for (const id of ids) {
    const a = acc.get(id)!;
    if (a.fills === 0) continue;
    console.log(`${path.match(/playtest\/(\d+)/)![1]}차 ${m0} | ${get(s, id).name} | 채운 달 ${a.fills} · ${a.bottles.toLocaleString()}병 | 품절 달 ${a.out} (수요 > 판매인 달 ${a.lost}) | 이동 ${(a.drift / N).toFixed(2)} | 매출 sales ${Math.round(a.rev / 1e6)} · 사건 ${Math.round(a.revEv / 1e6)} | 사건 ≠ sales 달 ${a.evMissing} · 음수 흐름 달 ${a.other} | 채운 달 이동 ${(a.fd / a.fills).toFixed(2)} · 걸음 ${(a.step / a.fills).toFixed(2)}`);
    T.fills += a.fills; T.bottles += a.bottles; T.out += a.out; T.rev += a.rev; T.revEv += a.revEv; T.drift.push(a.drift / N); T.lostMonths += a.lost; T.fd += a.fd; T.step += a.step;
  }
}
console.log(`합계 | 채운 달 ${T.fills} · ${T.bottles.toLocaleString()}병 | 품절 달 ${T.out} (수요 > 판매 ${T.lostMonths}) | 이동 평균 ${(T.drift.reduce((a, b) => a + b, 0) / T.drift.length).toFixed(2)} (${T.drift.length}건) | 매출 sales ${Math.round(T.rev / 1e6)} · 사건 ${Math.round(T.revEv / 1e6)} | 채운 달 가중 이동 ${(T.fd / T.fills).toFixed(2)} · 걸음 ${(T.step / T.fills).toFixed(2)}`);
