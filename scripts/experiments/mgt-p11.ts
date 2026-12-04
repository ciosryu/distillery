// 11차 판 72개월 기록 MGT 실험 (docs/playtest/11/mgt.md) — 읽기 전용. 세이브를 복제해 갈래를 나눠 돌린다(원본 세이브 · 게임 규칙 불변).
//   npx tsx scripts/experiments/mgt-p11.ts <기록.json> [what=s|rev|fac|aging|time] [시드 수] [10차 기록.json(rev)]
// s     — PM 물음 1: 72개월에서 갈래(그대로 · 위스키 B · 위스키 D · 3년/5년 제품을 내는 사람 흉내 · 흉내 + D)를 시드 n개로 158개월까지 돌려
//         108 · 146 · 150개월 순자산, 첫 적격 달, 리필 K60이 12년(목재 144)이 되는 달의 병입 품질 · S 문턱([결정 #434] 20억 + 0.25억 × max(0, 판정 달 − 첫 적격 − 2)) · 여유를 본다.
//         모든 갈래에서 리필 버번 7통(K60 · K64 · K78 · K191 · K277 · K279 · K281)에 「플래그십 예비」를 손으로 붙인다(오너가 S를 노린다고 보고 — 물음 6 답 전 `[추정]`).
//         시드는 `s.seed`를 바꿔 이후 난수(이벤트 · 수요 잡음)만 갈라 놓는다 — 72개월까지의 판은 그대로다.
// rev   — PM 물음 2: 5 · 6년 차(48 ~ 59 · 60 ~ 71개월) 매출을 제품 범주 · 표기 연수로 나눠 10차와 견준다(결산 sales · 접은 제품은 productArchive 이름에서 연수)
// fac   — PM 물음 3: 방재 설비(침수 · 폭설) 있음 대 없음(설비를 빼고 산 값 1억을 현금으로 돌려줌) — 같은 시드 짝으로 150개월 순자산 · 재해 횟수
// aging — PM 물음 4: 「숙성 점검」 두 달의 값 — 72개월 세이브에서 디스틸러를 두 달 숙성 점검에 둔 갈래 대 그대로(같은 시드 짝) + 새 원액 품질 차
// time  — PM 물음 5: 턴마다 걸린 시간(activeMs)을 행동 종류로 나눠 어느 행동이 시간을 먹는지 어림(최소제곱 · `[추정]`)
import { readFileSync } from 'node:fs';
import { advanceMonth, applyAction, migrateSave, type GameState } from '../../src/sim';
import { previewBlend } from '../../src/sim/blending';
import { netWorth } from '../../src/sim/progress';
import { caskEligibility } from '../../src/sim/ledger';
import { steadyBatch } from '../../src/sim/production';
import type { Action } from '../../src/sim/actions';
import type { Cask } from '../../src/sim/types';

const file = process.argv[2];
if (!file) throw new Error('기록 파일 경로가 필요하다');
const what = process.argv[3] ?? 's';
const N = Number(process.argv[4] ?? 10);
const raw = JSON.parse(readFileSync(file, 'utf8'));
const load = (): GameState => migrateSave(structuredClone(raw.save)) as GameState;
const eok = (v: number) => (v / 1e8).toFixed(2);
const act = (s: GameState, a: Action): GameState => { const r = applyAction(s, a); if (r.error) throw new Error(`${a.type}: ${r.error}`); return r.state; };
const REFILL = ['K60', 'K64', 'K78', 'K191', 'K277', 'K279', 'K281'];
const FIRST_FILL = ['K10', 'K15', 'K16', 'K18', 'K19'];
const MALT3 = ['K319', 'K320', 'K363', 'K326'];
const sTarget = (verdictMonth: number, fe: number | undefined) => 20e8 + 0.25e8 * Math.max(0, verdictMonth - (fe ?? verdictMonth) - 2);
const caskParts = (s: GameState, ids: string[]) => ids.map((id) => s.inventory.casks.find((c) => c.id === id)).filter((c): c is Cask => !!c?.contents && !c.contaminationKnown).map((c) => ({ source: 'cask' as const, id: c.id, liters: c.contents!.volumeL }));
const Q46 = { name: 'q', targetAbv: 0.46, bottleMl: 700, chillFilter: false, packagingId: 'premium' };
const blendQ = (s: GameState, ids: string[]) => { const p = caskParts(s, ids); return p.length ? previewBlend(s, p, Q46).evaluation?.quality : undefined; };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const range = (a: number[], f = eok) => `${f(Math.min(...a))} ~ ${f(Math.max(...a))}`;
const whiskyIds = (s: GameState) => s.commerce.products.filter((p) => !p.dutyFreeOnly && (p.category === 'whisky' || p.category === 'blended_whisky')).map((p) => p.id);
const setPolicy = (s: GameState, ids: string[], mode: 'profit' | 'drain') => ids.reduce((g, id) => act(g, { type: 'setPricePolicy', productId: id, mode }), s);

/** 사람 흉내: 3년 싱글 몰트(올로로소 · 와인 · 리필 36 ~ 48개월 통) · 5년 싱글 몰트(첫 채움 버번 67 ~ 70개월 통)를 지금 내고 자동 납품을 켠다 */
function human(s: GameState): { s: GameState; ids: string[] } {
  const ids: string[] = [];
  for (const [name, casks, minMonths, packagingId] of [['김포 싱글몰트 3년', MALT3, 36, 'standard'], ['김포 싱글몰트 5년', FIRST_FILL, 60, 'premium']] as const) {
    const before = new Set(s.commerce.products.map((p) => p.id));
    s = act(s, { type: 'bottle', components: caskParts(s, [...casks]), options: { name, targetAbv: 0.46, bottleMl: 700, chillFilter: false, packagingId } });
    const p = s.commerce.products.find((x) => !before.has(x.id))!;
    ids.push(p.id);
    s = act(s, { type: 'setAutoRestock', productId: p.id, months: 2, minMonths });
  }
  return { s, ids };
}

type Branch = { key: string; label: string; prep: (s: GameState) => GameState };
const BRANCHES: Branch[] = [
  { key: 'A', label: '그대로', prep: (s) => s },
  { key: 'AB', label: '그대로 + 위스키 B', prep: (s) => setPolicy(s, whiskyIds(s), 'profit') },
  { key: 'AD', label: '그대로 + 위스키 D', prep: (s) => setPolicy(s, whiskyIds(s), 'drain') },
  { key: 'H', label: '흉내(3년 · 5년 출시, 새 제품 B)', prep: (s) => { const h = human(s); return setPolicy(h.s, h.ids, 'profit'); } },
  { key: 'HB', label: '흉내 + 위스키 전부 B', prep: (s) => { const h = human(s); return setPolicy(h.s, whiskyIds(h.s), 'profit'); } },
  { key: 'HD', label: '흉내 + 위스키 전부 D', prep: (s) => { const h = human(s); return setPolicy(h.s, whiskyIds(h.s), 'drain'); } },
];

if (what === 's') {
  const only = process.env.ONLY?.split(',');
  console.log(`# 물음 1 — S 전망 갈래 (${N}시드 · 72 → 158개월)\n`);
  const rows: string[] = [];
  for (const b of BRANCHES.filter((x) => !only || only.includes(x.key))) {
    const out: { nw108: number; nw146: number; nw150: number; fe?: number; L?: number; qL?: number; tL?: number; nwL?: number; best: number; bestM: number; rev: number; disasters: number; k60bad?: number }[] = [];
    for (let k = 0; k < N; k++) {
      let s = load();
      s.seed = (raw.save.seed as number) + k * 7919;
      s = act(s, { type: 'tagCasks', caskIds: REFILL, add: ['flagship_reserve'] });
      s = b.prep(s);
      const o = { nw108: 0, nw146: 0, nw150: 0, best: -Infinity, bestM: 0, rev: 0, disasters: 0 } as (typeof out)[number];
      while (s.month < 158 && s.status === 'running') {
        s = advanceMonth(s);
        const r = s.history.reports.at(-1)!;
        o.rev += r.revenue;
        if (s.month === 108) o.nw108 = netWorth(s);
        if (s.month === 146) o.nw146 = netWorth(s);
        if (s.month === 150) o.nw150 = netWorth(s);
        const k60 = s.inventory.casks.find((c) => c.id === 'K60');
        const ready = REFILL.filter((id) => { const c = s.inventory.casks.find((x) => x.id === id); return c?.contents && !c.contaminationKnown && caskEligibility(s, c).eligible; }); // 오염이 드러난 통은 S 병입에 쓰지 않는다고 본다
        if (ready.length && o.L == null) { o.L = s.month; o.qL = blendQ(s, ready); if (o.qL == null && process.env.DEBUG) { const p = caskParts(s, ready); console.error('qL?', k, ready, JSON.stringify(p), previewBlend(s, p, Q46).errors.join(' · ')); } o.tL = sTarget(s.month + 1, s.progress.firstEligibleMonth); o.nwL = netWorth(s); }
        if (ready.length) { const m = netWorth(s) - sTarget(s.month + 1, s.progress.firstEligibleMonth); if (m > o.best) { o.best = m; o.bestM = s.month; } }
        if (k60?.contaminationKnown && o.k60bad == null) o.k60bad = s.month;
      }
      o.fe = s.progress.firstEligibleMonth;
      o.disasters = s.history.reports.filter((r) => r.month > 72).reduce((a, r) => a + (r.events ?? []).filter((t) => /침수|폭설|한파|화재/.test(t)).length, 0);
      out.push(o);
    }
    const ok = out.filter((o) => (o.nwL ?? 0) >= (o.tL ?? Infinity)).length;
    const okBest = out.filter((o) => o.best >= 0).length;
    rows.push(`| ${b.label} | ${range(out.map((o) => o.nw108))} | ${range(out.map((o) => o.nw146))} | ${range(out.map((o) => o.nw150))} | ${[...new Set(out.map((o) => o.fe))].join('·')} | ${[...new Set(out.map((o) => o.L))].join('·')} | ${range(out.map((o) => o.qL ?? NaN), (v) => v.toFixed(1))} | ${range(out.map((o) => o.tL ?? NaN))} | ${range(out.map((o) => (o.nwL ?? 0) - (o.tL ?? 0)))} | ${ok}/${N} | ${eok(mean(out.map((o) => o.best)))}(${[...new Set(out.map((o) => o.bestM))].slice(0, 4).join('·')}) · ${okBest}/${N} | ${eok(mean(out.map((o) => o.rev)))} | ${mean(out.map((o) => o.disasters)).toFixed(2)} | ${out.filter((o) => o.k60bad != null).map((o) => o.k60bad).join('·') || '—'} |`);
    console.error(`done ${b.key}`);
  }
  console.log('| 갈래 | 108 순자산 | 146 순자산 | 150 순자산 | 첫 적격 | 리필 적격 달 L | L 병입 품질 | L 문턱 | L 여유 | L에 S | 158까지 가장 큰 여유(달) · S | 73 ~ 158 매출 합 | 재해(평균 번) | K60 오염 발견 달 |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(r);
}

if (what === 'rev') {
  const other = process.argv[5];
  const years = [[48, 59], [60, 71]] as const;
  const ageOf = (name: string) => { const m = /(\d+)년/.exec(name); return m ? `${m[1]}년` : ''; };
  const decompose = (f: string, tag: string) => {
    const r0 = JSON.parse(readFileSync(f, 'utf8'));
    const s = migrateSave(r0.save) as GameState;
    const meta = new Map<string, { cat: string; age: string }>();
    for (const p of s.commerce.products) meta.set(p.id, { cat: p.category, age: p.ageYears ? `${p.ageYears}년` : ageOf(p.name) });
    for (const p of s.commerce.productArchive ?? []) if (!meta.has(p.id)) meta.set(p.id, { cat: p.category, age: ageOf(p.name) });
    console.log(`\n## ${tag} — ${f.split('/').at(-1)}\n`);
    for (const [a, z] of years) {
      const reps = s.history.reports.filter((r) => r.month >= a && r.month <= z);
      const by = new Map<string, number>();
      let sum = 0, cellar = 0;
      for (const r of reps) {
        for (const x of r.sales) { const m = meta.get(x.productId); const k = m ? (m.cat === 'soju_distilled' ? '증류식 소주' : `${m.cat === 'blended_whisky' ? '블렌디드' : m.cat === 'whisky' ? '몰트' : m.cat} ${m.age || '연수 없음'}`) : '?'; by.set(k, (by.get(k) ?? 0) + x.revenue); sum += x.revenue; }
        cellar += (r.saleEvents ?? []).filter((e) => e.kind === 'cellar_door').reduce((q, e) => q + e.bottles * e.unitPrice, 0);
      }
      const total = reps.reduce((q, r) => q + r.revenue, 0);
      const bulk = reps.reduce((q, r) => q + r.bulkRevenue + (r.spotBulkRevenue ?? 0), 0);
      console.log(`- ${a / 12 + 1}년 차(${a} ~ ${z}개월 · 결산 ${reps.length}개): 제품 매출 ${eok(total)}억(sales 합 ${eok(sum)}) · 원액 ${eok(bulk)}억 · 방문객(saleEvents cellar_door) ${eok(cellar)}억`);
      console.log(`  - ${[...by].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${eok(v)}`).join(' · ')}`);
    }
  };
  decompose(file, '11차');
  if (other) decompose(other, '10차');
}

if (what === 'fac') {
  console.log(`# 물음 3 — 방재 설비 값어치 (${N}시드 짝 · 72 → 150개월)\n`);
  const res: { with: number; without: number; hits: number; dmg: string[] }[] = [];
  for (let k = 0; k < N; k++) {
    const run = (strip: boolean) => {
      let s = load();
      s.seed = (raw.save.seed as number) + k * 7919;
      if (strip) {
        const fac = s.production.equipment.filter((e) => e.catalogId === 'facility_storm' || e.catalogId === 'facility_snow');
        s.production.equipment = s.production.equipment.filter((e) => !fac.includes(e));
        s.finance.cash += 1e8; // 산 값(6,000만 + 4,000만)을 돌려준다 — 「안 샀다면」
      }
      const hits: string[] = [];
      while (s.month < 150 && s.status === 'running') {
        s = advanceMonth(s);
        const r = s.history.reports.at(-1)!;
        for (const t of r.events ?? []) if (/집중호우|폭설/.test(t)) hits.push(`${r.month}:${t}`);
      }
      return { nw: netWorth(s), hits };
    };
    const a = run(false), b = run(true);
    res.push({ with: a.nw, without: b.nw, hits: b.hits.length, dmg: b.hits });
  }
  console.log('| 시드 | 설비 있음 150 순자산 | 없음 | 있음 − 없음 | 없음 갈래 재해(달:결과) |');
  console.log('|---|---|---|---|---|');
  res.forEach((r, i) => console.log(`| ${i} | ${eok(r.with)} | ${eok(r.without)} | ${eok(r.with - r.without)} | ${r.dmg.join(' · ') || '—'} |`));
  console.log(`\n- 평균 차 ${eok(mean(res.map((r) => r.with - r.without)))}억 · 재해 맞은 시드 ${res.filter((r) => r.hits).length}/${N}`);
}

if (what === 'aging') {
  const s0 = load();
  const dist = s0.hr.staff.find((x) => x.role === 'distiller')!;
  const recipes = s0.production.orders.map((o) => s0.production.recipes.find((r) => r.id === o.recipeId)!).filter(Boolean);
  const qOf = (s: GameState) => recipes.map((r) => `${r.name} ${steadyBatch(s, r)?.evaluation.quality.toFixed(1)}`).join(' · ');
  const g = structuredClone(s0); g.hr.staff.find((x) => x.id === dist.id)!.task = 'aging_check' as never;
  console.log(`# 물음 4 — 숙성 점검 두 달 (디스틸러 ${dist.name} · 능력치 ${dist.stats.a}/${dist.stats.b}/${dist.stats.c})\n`);
  console.log(`- 새 원액 품질(steadyBatch) 평소 업무: ${qOf(s0)}`);
  console.log(`- 숙성 점검: ${qOf(g)}`);
  const d: number[] = [];
  for (let k = 0; k < N; k++) {
    const run = (check: boolean) => {
      let s = load();
      s.seed = (raw.save.seed as number) + k * 7919;
      if (check) s.hr.staff.find((x) => x.id === dist.id)!.task = 'aging_check' as never;
      for (let m = 0; m < 2; m++) s = advanceMonth(s);
      s.hr.staff.find((x) => x.id === dist.id)!.task = undefined as never;
      while (s.month < 146 && s.status === 'running') s = advanceMonth(s);
      return netWorth(s);
    };
    d.push(run(true) - run(false));
  }
  console.log(`- 146개월 순자산 차(점검 두 달 − 그대로, ${N}시드): 평균 ${(mean(d) / 1e4).toFixed(0)}만 원 · ${range(d, (v) => `${(v / 1e4).toFixed(0)}만`)}`);
  const lpa = s0.history.reports.filter((r) => r.month === 43 || r.month === 44).map((r) => `${r.month}: ${r.production.map((p) => `${p.name} ${p.lpa.toFixed(0)}LPA`).join(' · ')}`);
  console.log(`- 11차 43 · 44개월 생산: ${lpa.join(' / ')}`);
  const notes = s0.history.reports.filter((r) => r.month >= 42 && r.month <= 46).flatMap((r) => r.notes.filter((n) => /숙성 점검/.test(n)).map((n) => `${r.month}: ${n}`));
  console.log(`- 결산 메모: ${notes.join(' / ') || '없음'}`);
}

if (what === 'time') {
  const turns = (raw.playlog?.turns ?? []) as { month: number; activeMs?: number; kinds?: Record<string, number> }[];
  // activeMs는 누적이다(playlog.ts — 턴마다 그때까지의 합) → 턴 몫은 앞 턴과의 차
  const T = turns.filter((t) => t.activeMs != null).map((t, i, a) => ({ ...t, activeMs: t.activeMs! - (i ? a[i - 1]!.activeMs! : 0) })).filter((t) => t.month <= Number(process.env.TURNS_MAX ?? Infinity));
  const tot: Record<string, number> = {};
  for (const t of T) for (const [k, v] of Object.entries(t.kinds ?? {})) tot[k] = (tot[k] ?? 0) + v;
  const top = Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k]) => k);
  // 최소제곱: 분 = c0 + Σ c_k × 횟수_k (정규방정식 · 가우스 소거)
  const X = T.map((t) => [1, ...top.map((k) => t.kinds?.[k] ?? 0)]);
  const y = T.map((t) => t.activeMs! / 60000);
  const p = X[0]!.length;
  const A = Array.from({ length: p }, (_, i) => Array.from({ length: p + 1 }, (_, j) => (j < p ? X.reduce((q, r) => q + r[i]! * r[j]!, 0) : X.reduce((q, r, n) => q + r[i]! * y[n]!, 0))));
  for (let i = 0; i < p; i++) { const piv = A[i]![i]!; for (let j = i; j <= p; j++) A[i]![j]! /= piv; for (let r = 0; r < p; r++) if (r !== i) { const f = A[r]![i]!; for (let j = i; j <= p; j++) A[r]![j]! -= f * A[i]![j]!; } }
  const coef = A.map((r) => r[p]!);
  console.log(`# 물음 5 — 턴 시간 (${T.length}턴 · 합 ${(y.reduce((a, b) => a + b, 0)).toFixed(0)}분)\n`);
  console.log(`| 항 | 횟수 합 | 분/번(어림) | 합 분(어림) |\n|---|---|---|---|\n| 턴 고정(넘기기 · 읽기) | ${T.length} | ${coef[0]!.toFixed(2)} | ${(coef[0]! * T.length).toFixed(0)} |`);
  top.forEach((k, i) => console.log(`| ${k} | ${tot[k]} | ${coef[i + 1]!.toFixed(2)} | ${(coef[i + 1]! * tot[k]!).toFixed(0)} |`));
  for (const [a, z] of [[0, 11], [12, 23], [24, 35], [36, 47], [48, 59], [60, 71]]) {
    const tt = T.filter((t) => t.month - 1 >= a! && t.month - 1 <= z!);
    const k: Record<string, number> = {};
    for (const t of tt) for (const [kk, v] of Object.entries(t.kinds ?? {})) k[kk] = (k[kk] ?? 0) + v;
    console.log(`- ${a! / 12 + 1}년 차: ${(tt.reduce((q, t) => q + t.activeMs!, 0) / 60000).toFixed(1)}분 · ${Object.entries(k).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([kk, v]) => `${kk} ${v}`).join(' · ')}`);
  }
}

// cal — 사람 몫 보정: 10차 70개월 세이브를 사람 없이 151개월까지 돌린 순자산(사람이 실제로 낸 30.95억과의 차 = 「사람이 더한 값」의 한 점)
if (what === 'cal') {
  const res: number[][] = [];
  const ends: string[] = [];
  for (let k = 0; k < N; k++) {
    let s = load();
    s.seed = (raw.save.seed as number) + k * 7919;
    const row: number[] = [];
    while (s.month < 151 && s.status === 'running') { s = advanceMonth(s); if ([108, 146, 151].includes(s.month)) row.push(netWorth(s)); }
    if (s.status !== 'running') ends.push(`${k}:${s.status}@${s.month}`);
    else res.push(row);
  }
  console.log(`- 끝까지 못 간 시드 ${ends.length}/${N}: ${ends.join(' · ') || '—'}`);
  console.log(`# 보정 — ${file.split('/').at(-1)} (${raw.save.month}개월) 사람 없이 (${N}시드)\n`);
  if (res.length) ['108', '146', '151'].forEach((m, i) => console.log(`- ${m}개월 순자산 ${range(res.map((r) => r[i]!))} · 평균 ${eok(mean(res.map((r) => r[i]!)))}`));
}
