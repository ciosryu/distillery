// 사람 세이브에 봇 지표(probe.ts)를 대 본다 — 보정 · 점검용. 읽기 전용.
//   npx tsx scripts/experiments/probe-save.ts <기록.json> [기록 2 …]
// 결산 기록(최근 120개월) 기준이라 「첫 달」은 세이브마다 다르다. ③은 플레이 기록이 있으면 예상 분 대 실제 분(activeMs)을 나란히 적는다.
import { readFileSync } from 'node:fs';
import { migrateSave, type GameState } from '../../src/sim';
import { minutesOf, probeSave, snapshotAnomalies } from './probe';

for (const file of process.argv.slice(2)) {
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const s = migrateSave(raw.save) as GameState;
  const r = probeSave(s);
  const first = s.history.reports[0]?.month ?? 0;
  console.log(`# ${file.split('/').at(-1)} — ${s.month}개월 · 결산 ${first} ~ ${s.month - 1}\n`);
  console.log(`- ① 새 결정: ${r.decisions.total}건(${Object.entries(r.decisions.byKind).map(([k, v]) => `${k} ${v}`).join(' · ')}) · 가장 긴 빈 구간 **${r.decisions.maxGap}개월**(${r.decisions.gapFrom} → ${r.decisions.gapTo}) · 연차별 ${Object.entries(r.decisions.perYear).map(([y, v]) => `${y}:${v}`).join(' ')}`);
  console.log(`- ② 쓸 곳 없는 현금(현금 ≥ 12개월 지출): **${r.idleCash.months}달** · 처음 ${r.idleCash.first ?? '—'}개월 · 끝 달에 살 시설 ${r.idleCash.noSinkMonths ? '없음' : '있음(또는 현금 기준 미달)'}`);
  console.log(`- ④ 병목: 품절 수요 ${r.bottleneck.stockoutBottles.toLocaleString()}병(${r.bottleneck.stockoutMonths}달) · 소매 역량 찬 달 ${r.bottleneck.retailFullMonths} · 빈 통 ${r.bottleneck.emptyCaskShareEnd != null ? `${Math.round(r.bottleneck.emptyCaskShareEnd * 100)}%` : '—'}`);
  console.log(`- ⑤ 이상 징후: 되풀이 메모 ${r.anomalies.repeatedMemos}종(가장 많은 것 ${r.anomalies.topMemoCount}번 — 「${r.anomalies.topMemo ?? ''}」) · 답 없이 만료된 제안 ${r.anomalies.expiredOffers}건`);
  const snap = snapshotAnomalies(s);
  for (const x of snap) console.log(`  - 「${x.name}」 ${x.price.toLocaleString()}원 · 재고 ${x.stock.toLocaleString()} · 아는 − 참 품질 ${x.gap > 0 ? '+' : ''}${x.gap} · 0병 ${x.zeroMonths}달`);
  if (!snap.length) console.log('  - 지금 재고 제품 가운데 품질 어긋남 · 석 달 0병 없음');
  const turns = (raw.playlog?.turns ?? []) as { month: number; activeMs?: number; kinds?: Record<string, number>; advance?: string }[];
  if (turns.length) {
    const est = minutesOf(turns);
    const act: Record<number, number> = {};
    turns.forEach((t, i) => { const y = Math.floor((t.month - 1) / 12) + 1; act[y] = (act[y] ?? 0) + ((t.activeMs ?? 0) - (i ? turns[i - 1]!.activeMs ?? 0 : 0)) / 60000; });
    console.log(`- ③ 예상 분 대 실제 분(연차): ${Object.keys(est).map((y) => `${y}: ${est[+y]!.toFixed(0)} / ${act[+y]!.toFixed(0)}`).join(' · ')}`);
  }
  console.log('');
}
