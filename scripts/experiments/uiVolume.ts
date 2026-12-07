// 화면 「양」 세기 (ARCH · 1단계 통합 목록 1절 「마 ① · ⑤」, 2026-12-07 · [결정 #458] 사람 판을 대신하는 확인). **측정 도구이고 게임 규칙이 아니다.**
// 사람형 봇 판(mvp-human.ts P8)이 달마다 부른다 — 그 달 사람이 볼 「이번 달 할 일」(`monthTodos`)과 지난달 결산 메모(`MonthReport.notes`)를 센다.
//   ① 양: 연차마다 달 평균 · 중앙 · 90% · 최대 줄 수(할 일 · 위험/주의 · 결산 메모)
//   ⑤ 죽은 길: 할 일 종류 · 메모 틀마다 「몇 판에서 떴나 · 처음 뜬 달 · 뜬 달 비율 · 가장 길게 이어진 달 수」 — 한 번도 안 뜨는 것을 미리 본다(12차: #451 · #452 · #455 · #456이 0번)
// 실행: UIVOL=1 P8=1 TIER=standard ONLY=X0 AUTORESTOCK=1 npx tsx scripts/experiments/mvp-human.ts <시드수> 180   (UIVOL이 없으면 mvp-human 출력은 그대로다)
// 한계: 봇은 할 일을 「읽고」 움직이지 않는다 — 사람이 할 일을 따라 치우면 줄 수는 이보다 적다(상한에 가까운 값). 「닫기」([결정 #448])도 세지 않는다(닫지 않은 사람 기준).
import type { GameState } from '../../src/sim';
import { monthTodos, TODO_ORDER } from '../../src/ui/alerts';

interface MonthRow { month: number; ids: string[]; hard: number; notes: string[] }

/** 메모 틀 — 제품 이름 · 숫자를 지워 같은 종류끼리 묶는다(앞 28자) */
export const noteTemplate = (n: string) => n.replace(/「[^」]*」/g, '「·」').replace(/[\d,.]+/g, 'n').slice(0, 28);
/** 같은 메모(제품 이름은 두고 숫자만 지움) — 같은 제품의 같은 말이 달마다 되풀이되는지 */
const noteKey = (n: string) => n.replace(/[\d,.]+/g, 'n').slice(0, 60);

export class VolumeTracker {
  rows: MonthRow[] = [];
  private lastReport = -1;
  observe(s: GameState): void {
    const todos = monthTodos(s);
    const r = s.history.reports.at(-1);
    const notes = r && r.month !== this.lastReport ? r.notes : [];
    if (r) this.lastReport = r.month;
    this.rows.push({ month: s.month, ids: todos.map((t) => t.id.split(':')[0]!), hard: todos.filter((t) => t.level !== 'info').length, notes: [...notes] });
  }
}

const q = (xs: number[], p: number) => { if (!xs.length) return 0; const a = [...xs].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]!; };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
/** 열쇠마다 { 처음 뜬 달, 뜬 달 수, 가장 긴 연속 달 수 } — 한 판 */
function spans(rows: MonthRow[], keysOf: (r: MonthRow) => string[]): Map<string, { first: number; months: number; streak: number }> {
  const out = new Map<string, { first: number; months: number; streak: number }>();
  const run = new Map<string, number>();
  for (const r of rows) {
    const ks = new Set(keysOf(r));
    for (const k of ks) {
      const o = out.get(k) ?? { first: r.month, months: 0, streak: 0 };
      const n = (run.get(k) ?? 0) + 1; run.set(k, n);
      o.months++; o.streak = Math.max(o.streak, n); out.set(k, o);
    }
    for (const k of [...run.keys()]) if (!ks.has(k)) run.delete(k);
  }
  return out;
}

/** 여러 판을 묶어 표 셋을 낸다(마크다운) */
export function printVolume(label: string, runs: VolumeTracker[]): void {
  const N = runs.length;
  if (!N) return;
  console.log(`\n### 화면 「양」 — ${label} · ${N}판 (UIVOL)\n`);
  console.log('| 연차 | 할 일 평균 | 중앙 | 90% | 최대 | 위험·주의 평균 | 8줄 넘는 달 | 결산 메모 평균 | 90% | 최대 |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  const maxMonth = Math.max(...runs.flatMap((t) => t.rows.map((r) => r.month)));
  for (let y = 0; y * 12 <= maxMonth; y++) {
    const rs = runs.flatMap((t) => t.rows.filter((r) => Math.floor(r.month / 12) === y));
    if (!rs.length) continue;
    const c = rs.map((r) => r.ids.length), n = rs.map((r) => r.notes.length);
    console.log(`| ${y + 1} | ${avg(c).toFixed(1)} | ${q(c, 0.5)} | ${q(c, 0.9)} | ${Math.max(...c)} | ${avg(rs.map((r) => r.hard)).toFixed(1)} | ${Math.round((c.filter((x) => x > 8).length / c.length) * 100)}% | ${avg(n).toFixed(1)} | ${q(n, 0.9)} | ${Math.max(...n)} |`);
  }

  const table = (title: string, per: Map<string, { first: number; months: number; streak: number }>[], keys: string[], lens: number[]) => {
    console.log(`\n${title}\n`);
    console.log('| 종류 | 뜬 판 | 처음 뜬 달(중앙) | 뜬 달 비율(뜬 판 평균) | 가장 긴 연속(최대) |');
    console.log('|---|---|---|---|---|');
    for (const k of keys) {
      const hit = per.map((m, i) => [m.get(k), lens[i]!] as const).filter((x) => x[0]);
      if (!hit.length) { console.log(`| ${k} | **0/${N}** | — | — | — |`); continue; }
      console.log(`| ${k} | ${hit.length}/${N} | ${q(hit.map((x) => x[0]!.first), 0.5)} | ${Math.round(avg(hit.map((x) => x[0]!.months / x[1])) * 100)}% | ${Math.max(...hit.map((x) => x[0]!.streak))} |`);
    }
  };
  const lens = runs.map((t) => t.rows.length);
  const todoSpans = runs.map((t) => spans(t.rows, (r) => r.ids));
  const extra = [...new Set(todoSpans.flatMap((m) => [...m.keys()]))].filter((k) => !TODO_ORDER.includes(k));
  table('**할 일 종류 — 죽은 길(0판)부터 본다**', todoSpans, [...TODO_ORDER, ...extra], lens);

  const tplSpans = runs.map((t) => spans(t.rows, (r) => r.notes.map(noteTemplate)));
  const tplKeys = [...new Set(tplSpans.flatMap((m) => [...m.keys()]))].sort((a, b) => avg(tplSpans.map((m) => m.get(b)?.months ?? 0)) - avg(tplSpans.map((m) => m.get(a)?.months ?? 0)));
  table(`**결산 메모 틀 — 많이 뜨는 순(위 40 / ${tplKeys.length})**`, tplSpans, tplKeys.slice(0, 40), lens);

  // 같은 제품의 같은 메모가 달마다 되풀이 — 가장 긴 것들(11차 W5 유형)
  const rep = runs.flatMap((t) => [...spans(t.rows, (r) => r.notes.map(noteKey))].map(([k, v]) => ({ k, streak: v.streak })));
  const worst = new Map<string, number>();
  for (const x of rep) worst.set(x.k, Math.max(worst.get(x.k) ?? 0, x.streak));
  console.log('\n**같은 메모가 연달아 되풀이된 달 수 — 긴 순(6달 이상 · 위 15)**\n');
  const long = [...worst].filter((x) => x[1] >= 6).sort((a, b) => b[1] - a[1]).slice(0, 15);
  if (!long.length) console.log('- 없음');
  for (const [k, n] of long) console.log(`- ${n}달 — ${k}`);
}
