// [결정 #448] 피니싱 효과 측정을 넓힌다 (PROD, 읽기만 · 설계 근거용) — prod-finish-effect.ts(11차 72개월 · ex-버번 3통 · 한 나이)를
// 판 세이브 여러 개 · 원래 통 종류 · 나이 띠로 넓힌다. 같은 세이브를 시즈닝 통 4종으로 옮긴 판과 옮기지 않은 판으로 24개월 굴려
// 원액 참 품질(lotQuality) 차이(옮김 − 안 옮김)를 3 · 6 · 12 · 24개월에 잰다. 한 판에서 후보 통을 모두 같은 종류로 한꺼번에 옮긴다(자동 납품은 꺼 통이 빠지지 않게).
//   npx tsx scripts/experiments/prod-finish-sweep.ts [세이브 ...]   (기본: docs/playtest/{7,9,10,11}/*.json)
// 참 품질을 읽으므로 화면은 이 값을 보이지 않는다(#310) — 화면 문장 「3 ~ 6개월 거의 그대로 · 12개월부터 내려감」의 근거다
import { readFileSync, readdirSync } from 'node:fs';
import { migrateSave, applyAction, advanceMonth, emptyCaskOf, type GameState, type Cask } from '../../src/sim';
import { CASKS } from '../../src/sim/content/catalog';
import { lotQuality } from '../../src/sim/bulk';
import { FINISH } from '../../src/sim/maturation';

const files = process.argv.slice(2).length ? process.argv.slice(2) : ['7', '9', '10', '11'].flatMap((d) => readdirSync(`docs/playtest/${d}`).filter((f) => f.endsWith('.json')).map((f) => `docs/playtest/${d}/${f}`));
const TARGETS = ['sherry_hogshead', 'oloroso_butt', 'wine_barrique', 'port_pipe'] as const;
const AT = [3, 6, 12, 24];
const BANDS: [string, number, number][] = [['1~3년', 12, 36], ['3~6년', 36, 72], ['6~10년', 72, 120], ['10년↑', 120, 999]];
const PER_GROUP = 3;
const band = (m: number) => BANDS.find(([, lo, hi]) => m >= lo && m < hi)?.[0];
const peated = (c: Cask) => (c.contents!.flavor.peat_smoke ?? 0) >= 15;

type Row = { file: string; id: string; from: string; band: string; peat: boolean; oak: number; q0: number; target: string; d: (number | null)[] };
const rows: Row[] = [];
for (const f of files) {
  const raw = JSON.parse(readFileSync(f, 'utf8'));
  const s0 = migrateSave(raw.save ?? raw)!;
  for (const p of s0.commerce.products) p.autoRestock = undefined; // 자동 납품이 후보 통을 쓰지 않게
  // 후보: 몰트 · 나무 통 · 고객 통 아님 · 피니싱 안 함 — (원래 통 종류 × 나이 띠 × 피트)마다 PER_GROUP통
  const groups = new Map<string, Cask[]>();
  for (const c of s0.inventory.casks) {
    const L = c.contents;
    if (!L || c.owner || L.kind !== 'malt' || (L.caskHistory?.length ?? 1) >= 2 || CASKS[c.typeId]?.wood === 'none') continue;
    const b = band(L.oakMonths); if (!b) continue;
    const key = `${c.typeId}|${b}|${peated(c)}`;
    const g = groups.get(key) ?? []; if (g.length < PER_GROUP) { g.push(c); groups.set(key, g); }
  }
  const cands = [...groups.values()].flat();
  if (!cands.length) continue;
  const run = (target: string | null): Map<string, (number | null)[]> => {
    let s: GameState = structuredClone(s0);
    const idOf = new Map<string, string>();
    for (const c of cands) {
      if (!target) { idOf.set(c.id, c.id); continue; }
      if (c.typeId === target || CASKS[target as keyof typeof CASKS].sizeL < c.contents!.volumeL * (1 - FINISH.lossShare)) continue;
      const e = emptyCaskOf(s, target as Cask['typeId']); s.inventory.casks.push(e);
      const r = applyAction(s, { type: 'transferCask', fromCaskId: c.id, toCaskId: e.id });
      if (r.error) continue;
      s = r.state; idOf.set(c.id, e.id);
    }
    const out = new Map<string, (number | null)[]>([...idOf.keys()].map((k) => [k, []]));
    for (let m = 1; m <= 24; m++) {
      s = advanceMonth(s);
      if (!AT.includes(m)) continue;
      for (const [orig, id] of idOf) { const L = s.inventory.casks.find((x) => x.id === id)?.contents; out.get(orig)!.push(L ? lotQuality(L) : null); }
    }
    return out;
  };
  const base = run(null);
  for (const t of TARGETS) {
    const moved = run(t);
    for (const c of cands) {
      const mv = moved.get(c.id); const bs = base.get(c.id); if (!mv || !bs) continue;
      rows.push({ file: f.split('/').slice(-2).join('/'), id: c.id, from: c.typeId, band: band(c.contents!.oakMonths)!, peat: peated(c), oak: c.contents!.oakMonths, q0: lotQuality(c.contents!), target: t,
        d: mv.map((v, i) => (v == null || bs[i] == null ? null : v - bs[i]!)) });
    }
  }
  console.error(`${f}: 후보 ${cands.length}통`);
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const fmt = (x: number) => (Number.isNaN(x) ? '—' : `${x >= 0 ? '+' : ''}${x.toFixed(1)}`);
const summarize = (title: string, keyOf: (r: Row) => string) => {
  console.log(`\n## ${title}\n\n| 묶음 | 통 | ${AT.map((m) => `${m}개월`).join(' | ')} | 3개월 범위 |\n|---|---|${AT.map(() => '---').join('|')}|---|`);
  const keys = [...new Set(rows.map(keyOf))].sort();
  for (const k of keys) {
    const rs = rows.filter((r) => keyOf(r) === k);
    const col = (i: number) => rs.map((r) => r.d[i]).filter((x): x is number => x != null);
    const c3 = col(0);
    console.log(`| ${k} | ${new Set(rs.map((r) => r.file + r.id)).size} | ${AT.map((_, i) => fmt(mean(col(i)))).join(' | ')} | ${fmt(Math.min(...c3))} ~ ${fmt(Math.max(...c3))} |`);
  }
};
summarize('옮긴 통 종류별', (r) => r.target);
summarize('원래 통 종류별', (r) => r.from);
summarize('나이 띠별', (r) => r.band);
summarize('피트', (r) => (r.peat ? '피트' : '논피트'));
summarize('전체', () => '전체');
// 「12개월부터 내려감」 문장 확인: 12개월에 안 옮김보다 낮은 비율 · 3 ~ 6개월에 ±1 안 비율
const at = (i: number) => rows.map((r) => r.d[i]).filter((x): x is number => x != null);
const share = (xs: number[], p: (x: number) => boolean) => `${xs.filter(p).length}/${xs.length} (${Math.round((xs.filter(p).length / xs.length) * 100)}%)`;
console.log(`\n## 문장 확인\n\n- 3개월 |차이| ≤ 1: ${share(at(0), (x) => Math.abs(x) <= 1)}\n- 6개월 |차이| ≤ 1.5: ${share(at(1), (x) => Math.abs(x) <= 1.5)}\n- 12개월 차이 < 0: ${share(at(2), (x) => x < 0)}\n- 24개월 차이 < 0: ${share(at(3), (x) => x < 0)}\n- 24개월이 12개월보다 낮음: ${share(rows.filter((r) => r.d[2] != null && r.d[3] != null).map((r) => r.d[3]! - r.d[2]!), (x) => x < 0)}`);

// 나이(목재 개월)를 잘게 — 어느 나이부터 「12개월이 6개월보다 낮다」 · 「안 옮김보다 낮다」가 되는가, 통마다 가장 좋은 기간
const FINE: [number, number][] = [[12, 24], [24, 36], [36, 48], [48, 60], [60, 72], [72, 96], [96, 999]];
console.log(`\n## 나이 잘게 (옮긴 통 4종 합침)\n\n| 목재 개월 | 행 | 3개월 | 6개월 | 12개월 | 24개월 | 12 < 6 비율 | 가장 좋은 기간(3/6/12/24) |\n|---|---|---|---|---|---|---|---|`);
for (const [lo, hi] of FINE) {
  const rs = rows.filter((r) => r.oak >= lo && r.oak < hi && r.d.every((x) => x != null));
  if (!rs.length) continue;
  const col = (i: number) => mean(rs.map((r) => r.d[i]!));
  const best = AT.map((_, i) => rs.filter((r) => r.d.indexOf(Math.max(...(r.d as number[]))) === i).length);
  console.log(`| ${lo}~${hi === 999 ? '' : hi - 1} | ${rs.length} | ${AT.map((_, i) => fmt(col(i))).join(' | ')} | ${share(rs.map((r) => r.d[2]! - r.d[1]!), (x) => x < 0)} | ${best.join(' / ')} |`);
}
