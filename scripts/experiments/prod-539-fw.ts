// [결정 #539 실험 · 브랜치 전용] 봇 84개월 세이브(docs/playtest/save84 표준)를 오너 2판 설정으로 이어 돌린다 — 손 행동 없음(advanceMonth만).
//   MODE=owner(자동 통입 끔 · 뉴메이크 · 소주 자동 납품 켬 — 오너 2판 85개월 설정) | ownerAF(같은데 자동 통입 켬) | bot(자동 통입 켬 · 봇 설정 그대로)
//   손잡이: R1_KEEP02 · R1_KEEP34 · R2_FILLFIRST · FLAGSHIP_RESERVE (prodKnobs.ts)
import { readFileSync } from 'fs';
import { advanceMonth, migrateSave, type GameState } from '../../src/sim';
import { bandCask } from '../../src/sim/ageBand';
import { applyProdKnobs } from './prodKnobs';

const label = applyProdKnobs();
const mode = process.env.MODE ?? 'owner';
const j = JSON.parse(readFileSync('docs/playtest/save84/distillery-final-04404a2-standard-m084.json', 'utf8'));
let s: GameState = migrateSave(j.save ?? j)!;
if (mode !== 'bot') {
  const set: Record<string, number> = { '소주 1': 3, '소주 2': 3, '소주 3': 2, '뉴메이크 1': 2, '뉴메이크 2': 2, '뉴메이크 3': 2, '싱글 몰트 1': 3 };
  for (const p of s.commerce.products) if (set[p.name]) p.autoRestock = set[p.name];
}
s.inventory.autoFill = mode === 'owner' ? undefined : {};
const cnt = (lo: number, hi: number) => s.inventory.casks.filter((c) => bandCask(c) && !c.contents.sourced && c.contents.oakMonths >= lo && c.contents.oakMonths <= hi && c.contents.volumeL >= 1).length;
const out: string[] = [];
let starved = 0, rev = 0, win: number | null = null, minCash = Infinity;
while (s.month < 164 && s.status === 'running') {
  s = advanceMonth(s);
  const r = s.history.reports.at(-1)!;
  rev += r.revenue ?? 0;
  minCash = Math.min(minCash, s.finance.cash);
  starved += (r.notes ?? []).filter((n) => /^자동 납품 「싱글 몰트[^」]*」 — 쓸 원액이 없어/.test(n)).length;
  if (win == null && s.progress?.win) win = s.month;
  if ([100, 112, 124, 136, 148, 164].includes(s.month)) out.push(`${s.month}:${cnt(24, 59)}/${cnt(12, 23)}/${s.inventory.casks.filter((c) => c.contents).length}`);
}
console.log(`#FW ${mode} [${label || 'base'}] 2~4y/1y/full ${out.join(' ')} · starvedSM ${starved} · rev ${(rev / 1e8).toFixed(1)}억 · cash ${(s.finance.cash / 1e8).toFixed(2)}억 · min ${(minCash / 1e8).toFixed(2)}억 · win ${win ?? '-'} · ${s.status}`);
