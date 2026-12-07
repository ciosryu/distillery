// mgt-x0r.ts `XR_PROBE=1` 출력(#G 줄의 probe)을 판 묶음마다 한 줄로 — 사람 판을 대신하는 봇 지표 요약(PROCESS §2.1 ③). 읽기 전용.
//   XR_PROBE=1 ONLY=X0 npx tsx scripts/experiments/mgt-x0r.ts 40 180 > out.txt && npx tsx scripts/experiments/probe-summary.ts out.txt [out2.txt …]
import { readFileSync } from 'node:fs';
import type { ProbeResult } from './probe';

const med = (a: number[]) => { const b = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)]! : NaN; };
const rng = (a: number[]) => { const b = a.filter((x) => Number.isFinite(x)); return b.length ? `${Math.min(...b)} ~ ${Math.max(...b)}(중앙 ${med(b)})` : '—'; };
console.log('| 묶음 | 판 | ① 가장 긴 빈 구간(개월) | 그 구간(중앙 시작 → 끝) | ① 결정 건수 | ② 현금 쌓인 달 | 처음(중앙) | ② 살 시설도 없는 달 | ④ 품절 수요 병 | ④ 끝 달 빈 통 | ⑤ 품질 어긋남 >10(제품·달) | ⑤ ≥15 제품-달 ÷ 재고 제품-달(묶음 합) | ⑤ 석 달 0병(제품·달) | ⑤ 되풀이 메모 종 | ⑤ 만료 제안 | 이상 징후 있는 판 |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const f of process.argv.slice(2)) {
  const rows = readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith('#G ')).map((l) => JSON.parse(l.slice(3)) as { probe?: ProbeResult });
  const ps = rows.map((r) => r.probe).filter((p): p is ProbeResult => !!p);
  if (!ps.length) { console.log(`| ${f.split('/').at(-1)} | 0 | probe 없음(XR_PROBE=1로 돌린 출력이 아니다) |`); continue; }
  const w = ps.reduce((a, p) => a + (p.anomalies.qualityGapWideProductMonths ?? 0), 0), d = ps.reduce((a, p) => a + (p.anomalies.stockedProductMonths ?? 0), 0);
  const wide = d ? `${w.toLocaleString()} / ${d.toLocaleString()} = ${((w / d) * 100).toFixed(2)}% · 그런 판 ${ps.filter((p) => (p.anomalies.qualityGapWideProductMonths ?? 0) > 0).length}/${ps.length}` : '—';
  const flagged = ps.filter((p) => (p.anomalies.qualityGapProductMonths ?? 0) > 0 || (p.anomalies.unsoldProductMonths ?? 0) > 0 || p.anomalies.repeatedMemos > 0).length;
  console.log(`| ${f.split('/').at(-1)} | ${ps.length} | ${rng(ps.map((p) => p.decisions.maxGap))} | ${med(ps.map((p) => p.decisions.gapFrom))} → ${med(ps.map((p) => p.decisions.gapTo))} | ${rng(ps.map((p) => p.decisions.total))} | ${rng(ps.map((p) => p.idleCash.months))} | ${med(ps.map((p) => p.idleCash.first ?? NaN))} | ${rng(ps.map((p) => p.idleCash.noSinkMonths ?? NaN))} | ${rng(ps.map((p) => p.bottleneck.stockoutBottles))} | ${Math.round(med(ps.map((p) => (p.bottleneck.emptyCaskShareEnd ?? NaN) * 100)))}% | ${rng(ps.map((p) => p.anomalies.qualityGapProductMonths ?? NaN))} | ${wide} | ${rng(ps.map((p) => p.anomalies.unsoldProductMonths ?? NaN))} | ${rng(ps.map((p) => p.anomalies.repeatedMemos))} | ${rng(ps.map((p) => p.anomalies.expiredOffers))} | ${flagged}/${ps.length} |`);
  const top = new Map<string, number>();
  for (const p of ps) if (p.anomalies.topMemo && p.anomalies.topMemoCount >= 6) top.set(p.anomalies.topMemo, (top.get(p.anomalies.topMemo) ?? 0) + 1);
  for (const [k, n] of [...top].sort((a, b) => b[1] - a[1]).slice(0, 3)) console.log(`|  ↳ 가장 되풀이된 메모(${n}판) | | 「${k}」 |`);
}
