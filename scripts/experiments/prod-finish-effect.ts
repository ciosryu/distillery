// [결정 #448 · 구 P-PROD-88] 피니싱 효과 측정 (넓힌 측정은 prod-finish-sweep.ts) (PROD, 읽기만) — 11차 72개월 세이브의 ex-버번 몰트 통(목재 36개월↑, 피니싱 안 함)을
// 시즈닝 통 4종으로 옮긴 판과 옮기지 않은 판을 같은 시드로 24개월 굴려 3 · 6 · 12 · 24개월의 원액 참 품질(lotQuality)과 주요 축을 비교한다.
//   npx tsx scripts/experiments/prod-finish-effect.ts [세이브 경로]
// 참 품질을 읽으므로 설계 근거용이다 — 화면은 이 값을 보이지 않는다(#310)
import { readFileSync } from 'node:fs';
import { migrateSave, applyAction, advanceMonth, emptyCaskOf, type GameState } from '../../src/sim';
import { lotQuality } from '../../src/sim/bulk';
const raw = JSON.parse(readFileSync(process.argv[2] ?? 'docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8'));
const s0 = migrateSave(raw.save ?? raw)!;
const clone = (s: GameState) => structuredClone(s);
const cands = s0.inventory.casks.filter((c) => c.contents && !c.owner && c.contents.kind === 'malt' && c.contents.oakMonths >= 36 && (c.contents.caskHistory?.length ?? 1) < 2 && c.typeId === 'ex_bourbon_barrel').slice(0, 3);
const AX = ['dried_fruit', 'vanilla_caramel', 'fresh_fruit', 'sweetness', 'oak_tannin', 'vinous'] as const;
const targets = ['none', 'sherry_hogshead', 'oloroso_butt', 'wine_barrique', 'port_pipe'] as const;
for (const c of cands) {
  console.log(`\n## ${c.id} ${c.typeId} oak ${c.contents!.oakMonths} · q ${lotQuality(c.contents!).toFixed(1)} · ${c.contents!.volumeL.toFixed(0)}L`);
  for (const t of targets) {
    let s = clone(s0);
    let id = c.id;
    if (t !== 'none') {
      const e = emptyCaskOf(s, t); s.inventory.casks.push(e);
      const r = applyAction(s, { type: 'transferCask', fromCaskId: c.id, toCaskId: e.id });
      if ((r as { ok?: boolean }).ok === false) { console.log(t, 'fail', r.message); continue; }
      s = r.state; id = e.id;
    }
    const row: string[] = [];
    for (let m = 1; m <= 24; m++) {
      s = advanceMonth(s);
      if ([3, 6, 12, 24].includes(m)) {
        const k = s.inventory.casks.find((x) => x.id === id);
        const L = k?.contents; if (!L) { row.push(`${m}:gone`); continue; }
        row.push(`${m}m q${lotQuality(L).toFixed(1)} ` + AX.map((a) => `${a.slice(0, 4)}${(L.flavor[a] ?? 0).toFixed(0)}`).join(' '));
      }
    }
    console.log(t.padEnd(16), row.join(' | '));
  }
}
