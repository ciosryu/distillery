// 화면 「양」 세기 (ARCH · 1단계 통합 목록 1절 「마 ① · ⑤」, 2026-12-07 · [결정 #458] 사람 판을 대신하는 확인). **측정 도구이고 게임 규칙이 아니다.**
// 사람형 봇 판(mvp-human.ts P8)이 달마다 부른다 — 그 달 사람이 볼 「이번 달 할 일」(`monthTodos`)과 지난달 결산 메모(`MonthReport.notes`)를 센다.
//   ① 양: 연차마다 달 평균 · 중앙 · 90% · 최대 줄 수(할 일 · 위험/주의 · 결산 메모)
//   ⑤ 죽은 길: 할 일 종류 · 메모 틀마다 「몇 판에서 떴나 · 처음 뜬 달 · 뜬 달 비율 · 가장 길게 이어진 달 수」 — 한 번도 안 뜨는 것을 미리 본다(12차: #451 · #452 · #455 · #456이 0번)
// 실행: UIVOL=1 P8=1 TIER=standard ONLY=X0 AUTORESTOCK=1 npx tsx scripts/experiments/mvp-human.ts <시드수> 180   (UIVOL이 없으면 mvp-human 출력은 그대로다)
//   UIVOL_TOP=<n> 결산 메모 틀을 위에서 n개까지(기본 40 · 999면 전부 — 어떤 메모가 한 번이라도 떴는지 찾을 때)
// 한계: 봇은 할 일을 「읽고」 움직이지 않는다 — 사람이 할 일을 따라 치우면 줄 수는 이보다 적다(상한에 가까운 값). 「닫기」([결정 #448])도 세지 않는다(닫지 않은 사람 기준).
import type { GameState } from '../../src/sim';
import { monthTodos, splitTodos, TODO_ORDER, TODO_SHOWN } from '../../src/ui/alerts';

interface MonthRow { month: number; ids: string[]; hard: number; notes: string[]; /** [결정 #462 S3] 상한 뒤 — 보이는 줄 · 접힌 종류(주의/안내) · 보이는 줄 가운데 STALE_MONTHS달 넘게 떠 있는 줄 */ shown: number; foldedWarn: string[]; foldedInfo: string[]; staleShown: number }
/** 「그대로 떠 있다」로 치는 달 수 — S3 다음 걸음(오래된 줄을 먼저 접기)의 근거를 재는 값이고 게임 규칙이 아니다 */
export const STALE_MONTHS = 6;

/** 메모 틀 — 제품 이름 · 숫자를 지워 같은 종류끼리 묶는다(앞 28자) */
export const noteTemplate = (n: string) => n.replace(/「[^」]*」/g, '「·」').replace(/[\d,.]+/g, 'n').slice(0, 28);
/** 같은 메모(제품 이름은 두고 숫자만 지움) — 같은 제품의 같은 말이 달마다 되풀이되는지 */
const noteKey = (n: string) => n.replace(/[\d,.]+/g, 'n').slice(0, 60);

/** 감시 메모 — 최근 결정으로 넣은 결산 메모가 봇 판에서 한 번이라도 뜨는가(틀 표는 앞 28자라 꼬리로 갈리는 메모를 못 가른다). 새 메모를 넣으면 여기에 한 줄 */
export const WATCH_NOTES: [string, RegExp][] = [
  ['[결정 #451] 자동 납품 — 표기가 내려감(값 함께)', /^자동 납품 「.*(」 → (「[^」]*」 표기|표기 없음)|표기 「[^」]*」 → )/],
  // 통 다툼은 전문(권고 셋)과 접힌 꼴이 머리말이 같다 — 따로 센다(PROD 2026-12-07: 합쳐 세면 「접히지 않는다」로 잘못 읽힌다)
  ['[결정 #452] 통 다툼 — 전문(권고 셋)', /어린 통 \d+개를 가져간다(?!.*달째 — 할 일 참고)/],
  ['[결정 #452] 통 다툼 — 접힌 꼴(n달째 — 할 일 참고)', /어린 통 \d+개를 가져간다.*달째 — 할 일 참고/],
  ['[결정 #456] 접힌 메모 — 같은 까닭', /같은 까닭 — 할 일 참고/],
  ['P-PROD-94 접힌 메모 — 최근 12달 n번째', /최근 \d+달 \d+번째/],
  ['P-PROD-86 자동 통입 쉼', /^자동 통입 쉼/],
  ['[결정 #454] 핸드필 다음 통 자동 지정', /다음 통 자동 지정/],
  ['납품 제안 만료', /납품 제안 만료/],
  ['IB 입찰 제안', /^IB 입찰 제안/],
  ['블렌딩 의뢰', /^블렌딩 의뢰 — /],
];

export class VolumeTracker {
  rows: MonthRow[] = [];
  private lastReport = -1;
  private since = new Map<string, number>();
  observe(s: GameState): void {
    const todos = monthTodos(s);
    const r = s.history.reports.at(-1);
    const notes = r && r.month !== this.lastReport ? r.notes : [];
    if (r) this.lastReport = r.month;
    const now = new Set(todos.map((t) => t.id));
    for (const id of now) if (!this.since.has(id)) this.since.set(id, s.month);
    for (const id of [...this.since.keys()]) if (!now.has(id)) this.since.delete(id);
    const { shown, folded } = splitTodos(todos);
    const kind = (t: { id: string }) => t.id.split(':')[0]!;
    this.rows.push({ month: s.month, ids: todos.map(kind), hard: todos.filter((t) => t.level !== 'info').length, notes: [...notes],
      shown: shown.length, foldedWarn: folded.filter((t) => t.level !== 'info').map(kind), foldedInfo: folded.filter((t) => t.level === 'info').map(kind),
      staleShown: shown.filter((t) => s.month - this.since.get(t.id)! >= STALE_MONTHS).length });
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

  // [결정 #462 S3] 상한(TODO_SHOWN) 뒤 — 보이는 줄 · 접힌 줄. 봇은 「닫기」 · 「펼치기」를 누르지 않는다
  console.log(`\n**상한 ${TODO_SHOWN}줄 뒤([결정 #462 S3] \`splitTodos\`)**\n`);
  console.log(`| 연차 | 전체 줄 평균 | 보이는 줄 평균 | 최대 | 접힌 달 | 주의가 접힌 달 | 상한을 넘겨 보인 달 | 보이는 줄 가운데 ${STALE_MONTHS}달 넘게 떠 있는 줄(평균) |`);
  console.log('|---|---|---|---|---|---|---|---|');
  const pct = (xs: boolean[]) => `${Math.round((xs.filter(Boolean).length / Math.max(1, xs.length)) * 100)}%`;
  for (let y = 0; y * 12 <= maxMonth; y++) {
    const rs = runs.flatMap((t) => t.rows.filter((r) => Math.floor(r.month / 12) === y));
    if (!rs.length) continue;
    console.log(`| ${y + 1} | ${avg(rs.map((r) => r.ids.length)).toFixed(1)} | ${avg(rs.map((r) => r.shown)).toFixed(1)} | ${Math.max(...rs.map((r) => r.shown))} | ${pct(rs.map((r) => r.foldedWarn.length + r.foldedInfo.length > 0))} | ${pct(rs.map((r) => r.foldedWarn.length > 0))} | ${pct(rs.map((r) => r.shown > TODO_SHOWN && r.foldedWarn.length + r.foldedInfo.length > 0))} | ${avg(rs.map((r) => r.staleShown)).toFixed(1)} |`);
  }
  const all = runs.flatMap((t) => t.rows);
  const foldCount = (pick: (r: MonthRow) => string[]) => { const m = new Map<string, number>(); for (const r of all) for (const k of new Set(pick(r))) m.set(k, (m.get(k) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const line = (xs: [string, number][]) => xs.slice(0, 10).map(([k, n]) => `${k} ${Math.round((n / all.length) * 100)}%`).join(' · ') || '없음';
  console.log(`\n- 주의(warn)인데 접힌 종류(전체 달 가운데): ${line(foldCount((r) => r.foldedWarn))}`);
  console.log(`- 안내(info)로 접힌 종류: ${line(foldCount((r) => r.foldedInfo))}`);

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
  const top = Number(process.env.UIVOL_TOP ?? 40);
  table(`**결산 메모 틀 — 많이 뜨는 순(위 ${Math.min(top, tplKeys.length)} / ${tplKeys.length})**`, tplSpans, tplKeys.slice(0, top), lens);

  const watchSpans = runs.map((t) => spans(t.rows, (r) => WATCH_NOTES.filter(([, re]) => r.notes.some((n) => re.test(n))).map(([k]) => k)));
  table('**감시 메모 — 최근 결정으로 넣은 메모가 뜨는가**', watchSpans, WATCH_NOTES.map(([k]) => k), lens);

  // 같은 제품의 같은 메모가 달마다 되풀이 — 가장 긴 것들(11차 W5 유형)
  const rep = runs.flatMap((t) => [...spans(t.rows, (r) => r.notes.map(noteKey))].map(([k, v]) => ({ k, streak: v.streak })));
  const worst = new Map<string, number>();
  for (const x of rep) worst.set(x.k, Math.max(worst.get(x.k) ?? 0, x.streak));
  console.log('\n**같은 메모가 연달아 되풀이된 달 수 — 긴 순(6달 이상 · 위 15)**\n');
  const long = [...worst].filter((x) => x[1] >= 6).sort((a, b) => b[1] - a[1]).slice(0, 15);
  if (!long.length) console.log('- 없음');
  for (const [k, n] of long) console.log(`- ${n}달 — ${k}`);
}
