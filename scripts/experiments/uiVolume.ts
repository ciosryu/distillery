// 화면 「양」 세기 (ARCH · 1단계 통합 목록 1절 「마 ① · ⑤」, 2026-12-07 · [결정 #458] 사람 판을 대신하는 확인). **측정 도구이고 게임 규칙이 아니다.**
// 사람형 봇 판(mvp-human.ts P8)이 달마다 부른다 — 그 달 사람이 볼 「이번 달 할 일」(`monthTodos`)과 지난달 결산 메모(`MonthReport.notes`)를 센다.
//   ① 양: 연차마다 달 평균 · 중앙 · 90% · 최대 줄 수(할 일 · 위험/주의 · 결산 메모)
//   ⑤ 죽은 길: 할 일 종류 · 메모 틀마다 「몇 판에서 떴나 · 처음 뜬 달 · 뜬 달 비율 · 가장 길게 이어진 달 수」 — 한 번도 안 뜨는 것을 미리 본다(12차: #451 · #452 · #455 · #456이 0번)
// 실행: UIVOL=1 P8=1 TIER=standard ONLY=X0 AUTORESTOCK=1 npx tsx scripts/experiments/mvp-human.ts <시드수> 180   (UIVOL이 없으면 mvp-human 출력은 그대로다)
//   UIVOL_TOP=<n> 결산 메모 틀을 위에서 n개까지(기본 40 · 999면 전부 — 어떤 메모가 한 번이라도 떴는지 찾을 때)
// 한계: 봇은 할 일을 「읽고」 움직이지 않는다 — 사람이 할 일을 따라 치우면 줄 수는 이보다 적다(상한에 가까운 값). 「닫기」([결정 #448])도 세지 않는다(닫지 않은 사람 기준).
import { writeFileSync } from 'node:fs';
import { advanceMonth, offersExpiringNow, OPS_STOPS, SAFETY_STOPS, stopReasonOf, type GameState, type StopReason } from '../../src/sim';
import { autoRestockStarvedMonths } from '../../src/sim/economics';
import { rivalBoard, rivalBoardOn } from '../../src/sim/rivalBoard';
import { bottleableNow, monthTodos, splitTodos, stockoutGroups, stockoutSoon, todoAges, TODO_ORDER, TODO_SHOWN, TODO_STALE_MONTHS } from '../../src/ui/alerts';

interface MonthRow { month: number; ids: string[]; hard: number; notes: string[]; /** [S3 2차] 주의(warn) 이상으로 뜬 종류 */ warnIds: string[]; /** [S3 3차 측정] 줄마다 — 종류 · 글 열쇠(숫자를 뺀 글) · 등급(0 안내 1 주의 2 위험) · 늘 보임(pin) */ lines: { id: string; key: string; lv: 0 | 1 | 2; pin: boolean }[]; /** [S3 2차] 품절 줄의 묶음 — 곧 품절 · 지금 채울 수 있다 · 손 보충만 · 맞는 원액 없음 · 직접 병입 · (옛 줄이 말하던) 병입할 통 수 */ so: [number, number, number, number, number, number]; /** [결정 #462 S3] 상한 뒤 — 보이는 줄 · 접힌 종류(주의/안내) · 보이는 줄 가운데 STALE_MONTHS달 넘게 떠 있는 줄 */ shown: number; foldedWarn: string[]; foldedInfo: string[]; staleShown: number; /** [S3 3차] 접힌 주의 줄 — 새 줄 · 오래된 줄(6달 이상 이어서 봄) */ freshWarnOut: number; staleWarnOut: number }
/** 「그대로 떠 있다」로 치는 달 수 — S3 다음 걸음(오래된 줄을 먼저 접기)의 근거를 재는 값이고 게임 규칙이 아니다 */
export const STALE_MONTHS = TODO_STALE_MONTHS; // [S3 3차] 화면 규칙의 값과 같다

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
  ['R3 자동 통입 — 고른 통 없음', /^자동 통입 — 고른 통 없음: /],
  ['[결정 #469] 자동 납품 — 어린 원액으로 채웠다', /어린 원액으로 채웠다/],
  ['R8 자동 통입 — 소주 → 나무 통', /^자동 통입 — 소주 → .*나무 통/],
];

/**
 * [통합 목록 S4 · 잠정] 여러 달 진행 멈춤 재기 — 봇이 그 달 일을 마친 상태에서 **손대지 않고** n달을 굴려(사람이 「분기 진행」 · 「1년 진행」을 누른 것과 같다) 달마다 멈출 까닭을 적는다.
 * 굴린 결과는 버린다(봇 판은 그대로 — `advanceMonth`는 순수 함수). 멈춤은 읽기만 하므로 한 번 굴려 옛 멈춤 · 새 멈춤을 함께 잰다
 */
interface Step { old: StopReason | null; now: StopReason | null; safeOld: StopReason | null; safeNow: StopReason | null; soldOut: boolean; starved: boolean; retail: boolean; expRetail: boolean; expBid: boolean; /** [결정 #471] 이 달 결산에서 답 없이 만료된 IB 입찰 — 건수 · 제안가 합 */ lostN: number; lostWon: number; /** 후보 정의(측정용) */ cand: Record<string, boolean> }
interface Press { month: number; span: number; steps: Step[] }
const S4_NEW: StopReason[] = ['stockout', 'restockStarved', 'retailOffer', 'offerExpiring'];
const OPS_OLD = OPS_STOPS.filter((r) => !S4_NEW.includes(r));
const SAFE_OLD = SAFETY_STOPS.filter((r) => !S4_NEW.includes(r));
/** 「재고 0 · 자동 납품 못 채움」 멈춤의 후보 정의들 — 어느 정의가 분기 진행을 살리는지 한 번 굴려 함께 잰다(측정용 · 게임 규칙 아님) */
const WHISKY = new Set(['whisky', 'grain_whisky', 'blended_whisky']);
export function stopCandidates(prev: GameState, next: GameState): Record<string, boolean> {
  const shelf = (s: GameState) => s.commerce.products.filter((p) => !p.dutyFreeOnly);
  const had = new Map(prev.commerce.products.map((p) => [p.id, p.stockBottles]));
  const out = shelf(next).filter((p) => p.stockBottles <= 0 && (had.get(p.id) ?? 0) > 0);
  const group = (c: string) => (c === 'soju_distilled' ? 'soju' : WHISKY.has(c) ? 'whisky' : c);
  const stockBy = (s: GameState) => { const m = new Map<string, number>(); for (const p of shelf(s)) m.set(group(p.category), (m.get(group(p.category)) ?? 0) + p.stockBottles); return m; };
  const a = stockBy(prev), b = stockBy(next);
  const reps = next.history.reports;
  const starvedFresh = next.commerce.products.some((p) => {
    const head = `자동 납품 「${p.name}」 — 쓸 원액이 없어 못 채웠다`;
    return !!p.autoRestock && !!reps.at(-1)?.notes.some((n) => n.startsWith(head)) && !reps.slice(-7, -1).some((r) => r.notes.some((n) => n.startsWith(head)));
  });
  return {
    anyOut: out.length > 0, // 원안 — 제품 하나라도 새로 0병
    manualOut: out.some((p) => !p.autoRestock), // 자동 납품을 켜지 않은 제품이 새로 0병
    shelfEmpty: shelf(prev).some((p) => p.stockBottles > 0) && !shelf(next).some((p) => p.stockBottles > 0), // 진열이 통째로 빔
    groupOut: [...b].some(([g, n]) => n <= 0 && (a.get(g) ?? 0) > 0), // 한 묶음(소주 / 위스키)이 통째로 0병
    starvedFresh, // 자동 납품이 못 채움 — 앞선 6달에는 없던 제품만
  };
}
/** 이 달부터 잰다 — 운영 모드가 열리는 달 */
export const ROLLOUT_FROM = 72;

export class VolumeTracker {
  rows: MonthRow[] = [];
  presses: Press[] = [];
  /** 봇이 그 달 일을 마친 뒤(달을 넘기기 직전) 부른다 — 분기 첫 달이면 3달, 해 첫 달이면 12달을 굴려 본다 */
  observeRollout(s: GameState): void {
    if (process.env.UIVOL_ROLL === '0' || s.month < ROLLOUT_FROM || s.month % 3 !== 0 || s.status !== 'running') return; // UIVOL_ROLL=0 — 굴림을 건너뛴다(할 일 줄만 볼 때 · 약 4배 빠르다)
    for (const span of s.month % 12 === 0 ? [3, 12] : [3]) {
      const steps: Step[] = [];
      let cur = s;
      for (let k = 0; k < span && cur.status === 'running'; k++) {
        const next = advanceMonth(cur);
        const exp = offersExpiringNow(next);
        const lost = cur.b2b.caskBids.filter((b) => b.expiresMonth <= cur.month && !next.b2b.caskBids.some((c) => c.id === b.id));
        steps.push({ old: stopReasonOf(cur, next, OPS_OLD), now: stopReasonOf(cur, next, OPS_STOPS), safeOld: stopReasonOf(cur, next, SAFE_OLD), safeNow: stopReasonOf(cur, next, SAFETY_STOPS),
          soldOut: stopCandidates(cur, next).anyOut!, starved: next.commerce.products.some((p) => autoRestockStarvedMonths(next, p) === 1), retail: next.commerce.retailOffers.some((o) => !cur.commerce.retailOffers.some((p) => p.id === o.id)),
          expRetail: exp.some((e) => e.kind === 'retail'), expBid: exp.some((e) => e.kind === 'caskBid'), lostN: lost.length, lostWon: lost.reduce((a, b) => a + b.price, 0), cand: stopCandidates(cur, next) });
        cur = next;
      }
      this.presses.push({ month: s.month, span, steps });
    }
  }
  private lastReport = -1;
  private seen: string[] = [];
  /** [결정 #471] 봇 판에 온 IB 입찰 — 온 달 · 제안가(현물 견적 × 1.35) */
  bids: { month: number; price: number }[] = [];
  private seenBids = new Set<string>();
  /** [통합 목록 S7 · PM 요청] 경쟁 자리판 — 해 첫 달(지난 12개월 매출)마다 내 순위 · 줄 수 · 바로 위와의 매출 비 */
  ranks: { month: number; rank: number; total: number; gapUp: number | null }[] = [];
  observe(s: GameState): void {
    if (rivalBoardOn(s) && s.month > 0 && s.month % 12 === 0) { const b = rivalBoard(s); const me = b.find((r) => r.isPlayer)!; const up = b[me.rank - 2]; this.ranks.push({ month: s.month, rank: me.rank, total: b.length, gapUp: up && up.revenue12 > 0 ? me.revenue12 / up.revenue12 : null }); }
    for (const b of s.b2b.caskBids) if (!this.seenBids.has(b.id)) { this.seenBids.add(b.id); this.bids.push({ month: s.month, price: b.price }); }
    const todos = monthTodos(s);
    const r = s.history.reports.at(-1);
    const notes = r && r.month !== this.lastReport ? r.notes : [];
    if (r) this.lastReport = r.month;
    // [S3 3차] 화면과 같은 길 — 본 줄 기록(todoAges)으로 나이를 내고 같은 등급 안에서 새 줄 먼저. UIVOL_AGES=0이면 3차 전(나이 무시) 규칙으로 접는다(나이는 그대로 센다)
    const aged = todoAges(todos, this.seen, s.month);
    this.seen = aged.next;
    const { shown, folded } = splitTodos(todos, TODO_SHOWN, process.env.UIVOL_AGES === '0' ? undefined : aged.ages);
    const old = (t: { id: string }) => (aged.ages.get(t.id) ?? 0) >= TODO_STALE_MONTHS;
    const kind = (t: { id: string }) => t.id.split(':')[0]!;
    this.rows.push({ month: s.month, ids: todos.map(kind), hard: todos.filter((t) => t.level !== 'info').length, notes: [...notes], warnIds: todos.filter((t) => t.level !== 'info').map(kind), lines: todos.map((t) => ({ id: t.id, key: `${t.id}|${t.text.replace(/[\d,.]+/g, '#')}`, lv: t.level === 'danger' ? 2 : t.level === 'warn' ? 1 : 0, pin: !!t.pin })), so: (() => { const o = stockoutSoon(s); const g = stockoutGroups(s, o.empty); return [o.soon.length, g.fill.length, g.byHand.length, g.none.length, g.other.length, o.empty.length ? bottleableNow(s).ready : 0] as [number, number, number, number, number, number]; })(),
      shown: shown.length, foldedWarn: folded.filter((t) => t.level !== 'info').map(kind), foldedInfo: folded.filter((t) => t.level === 'info').map(kind),
      staleShown: shown.filter(old).length, freshWarnOut: folded.filter((t) => t.level !== 'info' && !old(t)).length, staleWarnOut: folded.filter((t) => t.level !== 'info' && old(t)).length });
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

/**
 * [S3 3차 측정] 「오래 뜬 줄 먼저 접기」 후보 — 달마다 본다고 치고(봇 판) 규칙마다 보이는 줄을 다시 센다. 화면 코드와 무관한 오프라인 계산.
 * 나이 = 같은 열쇠가 이어서 뜬 달 수(한 달 빠졌다 돌아온 것은 잇는다 — 깜빡임). 열쇠: `id`만 / `id + 숫자를 뺀 글`(글이 바뀌면 새 줄).
 * 규칙: now = 3차 전(상한 6 · 위험 · pin 먼저 → 주의 → 안내) · R = 넣은 것(같은 등급 안에서 새 줄 먼저 — `splitTodos` ages) · A′ = 나이가 등급보다 먼저(새 주의 → 새 안내 → 오래된 주의 → 오래된 안내) · B = 오래된 주의 · 안내는 늘 접는다(보이는 줄이 3 미만이면 오래된 줄로 채운다)
 */
function staleFoldTable(runs: VolumeTracker[]): void {
  const STALE = Number(process.env.UIVOL_STALE ?? 6), CAP = TODO_SHOWN, MIN_B = 3;
  type L = MonthRow['lines'][number] & { age: number; ageId: number };
  const per: { month: number; lines: L[] }[] = [];
  let changed = 0, changedStale = 0, lineMonths = 0;
  for (const t of runs) {
    const start = new Map<string, { since: number; last: number }>(), startId = new Map<string, { since: number; last: number }>();
    const prevKey = new Map<string, string>();
    for (const r of t.rows) {
      const age = (m: Map<string, { since: number; last: number }>, k: string) => { const o = m.get(k); if (!o || r.month - o.last > 2) { m.set(k, { since: r.month, last: r.month }); return 0; } o.last = r.month; return r.month - o.since; };
      const ls = r.lines.map((l) => ({ ...l, ageId: age(startId, l.id), age: age(start, l.key) }));
      for (const l of ls) { lineMonths++; const pk = prevKey.get(l.id); if (pk && pk !== l.key) { changed++; if (l.ageId >= STALE) changedStale++; } }
      prevKey.clear(); for (const l of ls) prevKey.set(l.id, l.key);
      per.push({ month: r.month, lines: ls });
    }
  }
  const split = (ls: L[], rule: 'now' | 'R' | 'A' | 'B', by: 'age' | 'ageId'): Set<L> => {
    const keep = new Set<L>(ls.filter((l) => l.lv === 2 || l.pin));
    if (ls.length <= CAP + 1 && rule !== 'B') return new Set(ls);
    const fresh = (l: L) => l[by] < STALE;
    const order = rule === 'now' ? [ls.filter((l) => l.lv === 1), ls.filter((l) => l.lv === 0)]
      : rule === 'R' ? [ls.filter((l) => l.lv === 1 && fresh(l)), ls.filter((l) => l.lv === 1 && !fresh(l)), ls.filter((l) => l.lv === 0 && fresh(l)), ls.filter((l) => l.lv === 0 && !fresh(l))]
      : rule === 'A' ? [ls.filter((l) => l.lv === 1 && fresh(l)), ls.filter((l) => l.lv === 0 && fresh(l)), ls.filter((l) => l.lv === 1 && !fresh(l)), ls.filter((l) => l.lv === 0 && !fresh(l))]
      : [ls.filter((l) => l.lv === 1 && fresh(l)), ls.filter((l) => l.lv === 0 && fresh(l))];
    for (const g of order) for (const l of g) if (keep.size < CAP) keep.add(l);
    if (rule === 'B') for (const g of [ls.filter((l) => l.lv === 1 && !fresh(l)), ls.filter((l) => l.lv === 0 && !fresh(l))]) for (const l of g) if (keep.size < MIN_B) keep.add(l);
    return ls.length - keep.size <= 1 ? new Set(ls) : keep;
  };
  const pct = (xs: boolean[]) => `${Math.round((xs.filter(Boolean).length / Math.max(1, xs.length)) * 100)}%`;
  console.log(`\n**「오래 뜬 줄 먼저 접기」 후보(S3 3차 측정 · 오래됨 = ${STALE}달 이상 이어서 뜸 · 달마다 본다고 침)**\n`);
  console.log('| 연차 | 규칙 | 보이는 줄(평균) | 보이는 줄 가운데 오래된 줄(평균) | 새 주의 줄이 접힌 달 | 오래된 주의 줄이 접힌 달 | 접힌 오래된 주의 줄(평균) |');
  console.log('|---|---|---|---|---|---|---|');
  for (const [a0, a1] of [[0, 3], [3, 6], [6, 9], [9, 12], [12, 15]] as const) {
    const ms = per.filter((x) => x.month >= a0 * 12 && x.month < a1 * 12);
    if (!ms.length) continue;
    for (const [name, rule, by] of [['3차 전(상한 6 · 나이 무시)', 'now', 'age'], ['**넣은 것** — 등급 안에서 새 줄 먼저 · 글 열쇠', 'R', 'age'], ['등급 안에서 새 줄 먼저 — 종류 열쇠', 'R', 'ageId'], ['A′ 나이가 등급보다 먼저(새 안내 > 오래된 주의) — 글 열쇠', 'A', 'age'], [`B 오래된 줄은 늘 접음(최소 ${MIN_B}줄) — 글 열쇠`, 'B', 'age']] as const) {
      const res = ms.map((x) => { const keep = split(x.lines, rule, by); const out = x.lines.filter((l) => !keep.has(l)); return { shown: keep.size, staleShown: [...keep].filter((l) => l.age >= STALE).length, freshWarnOut: out.filter((l) => l.lv >= 1 && l.age < STALE).length, staleWarnOut: out.filter((l) => l.lv >= 1 && l.age >= STALE).length }; });
      console.log(`| ${a0 + 1} ~ ${a1} | ${name} | ${avg(res.map((x) => x.shown)).toFixed(1)} | ${avg(res.map((x) => x.staleShown)).toFixed(1)} | ${pct(res.map((x) => x.freshWarnOut > 0))} | ${pct(res.map((x) => x.staleWarnOut > 0))} | ${avg(res.map((x) => x.staleWarnOut)).toFixed(1)} |`);
    }
  }
  console.log(`\n- 같은 종류의 줄이 이어지면서 글(숫자 빼고)이 바뀐 것: 줄 · 달 ${lineMonths.toLocaleString()} 가운데 ${changed.toLocaleString()}번(${((changed / Math.max(1, lineMonths)) * 100).toFixed(1)}%) — 그 가운데 종류로는 「오래된 줄」이던 것 ${changedStale.toLocaleString()}번(종류 열쇠로 접으면 가려질 수 있는 바뀐 글)`);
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
  console.log(`| 연차 | 전체 줄 평균 | 보이는 줄 평균 | 최대 | 접힌 달 | 주의가 접힌 달 | 상한을 넘겨 보인 달 | 보이는 줄 가운데 ${STALE_MONTHS}달 이상 떠 있는 줄(평균 · 글이 바뀌면 새 줄 · 한 달 빠졌다 돌아온 줄은 잇는다) | 새 주의 줄이 접힌 달 | 오래된 주의 줄이 접힌 달 |`);
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  const pct = (xs: boolean[]) => `${Math.round((xs.filter(Boolean).length / Math.max(1, xs.length)) * 100)}%`;
  for (let y = 0; y * 12 <= maxMonth; y++) {
    const rs = runs.flatMap((t) => t.rows.filter((r) => Math.floor(r.month / 12) === y));
    if (!rs.length) continue;
    console.log(`| ${y + 1} | ${avg(rs.map((r) => r.ids.length)).toFixed(1)} | ${avg(rs.map((r) => r.shown)).toFixed(1)} | ${Math.max(...rs.map((r) => r.shown))} | ${pct(rs.map((r) => r.foldedWarn.length + r.foldedInfo.length > 0))} | ${pct(rs.map((r) => r.foldedWarn.length > 0))} | ${pct(rs.map((r) => r.shown > TODO_SHOWN && r.foldedWarn.length + r.foldedInfo.length > 0))} | ${avg(rs.map((r) => r.staleShown)).toFixed(1)} | ${pct(rs.map((r) => r.freshWarnOut > 0))} | ${pct(rs.map((r) => r.staleWarnOut > 0))} |`);
  }
  const all = runs.flatMap((t) => t.rows);
  const foldCount = (pick: (r: MonthRow) => string[]) => { const m = new Map<string, number>(); for (const r of all) for (const k of new Set(pick(r))) m.set(k, (m.get(k) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const line = (xs: [string, number][]) => xs.slice(0, 10).map(([k, n]) => `${k} ${Math.round((n / all.length) * 100)}%`).join(' · ') || '없음';
  console.log(`\n- 주의(warn)인데 접힌 종류(전체 달 가운데): ${line(foldCount((r) => r.foldedWarn))}`);
  console.log(`- 안내(info)로 접힌 종류: ${line(foldCount((r) => r.foldedInfo))}`);
  staleFoldTable(runs);
  // [S3 2차] 종류마다 뜬 달 · 그 가운데 주의 이상인 달 — 등급을 바꾼 줄의 전 · 후를 본다
  const LEVEL_WATCH = ['stockout', 'soju-supply', 'restock-starved', 'restock-short', 'casks-low', 'idle-cash'];
  console.log('\n**종류마다 뜬 달 / 주의 이상으로 뜬 달(전체 달 가운데)**\n');
  console.log(`| 연차 | ${LEVEL_WATCH.join(' | ')} | 주의 이상 줄 수(평균) |`);
  console.log(`|---|${LEVEL_WATCH.map(() => '---').join('|')}|---|`);
  const BANDS5 = [[0, 3], [3, 6], [6, 9], [9, 12], [12, 15]] as const;
  for (const [a0, a1] of BANDS5) {
    const rs = all.filter((r) => r.month >= a0 * 12 && r.month < a1 * 12);
    if (!rs.length) continue;
    console.log(`| ${a0 + 1} ~ ${a1} | ${LEVEL_WATCH.map((k) => `${pct(rs.map((r) => r.ids.includes(k)))} / ${pct(rs.map((r) => r.warnIds.includes(k)))}`).join(' | ')} | ${avg(rs.map((r) => r.hard)).toFixed(1)} |`);
  }
  console.log('\n**품절 줄의 묶음(S3 2차) — 품절 제품이 있는 달 가운데**\n');
  console.log('| 연차 | 품절이 있는 달 | 품절 종 수(평균) | 지금 채울 수 있는 것이 있다 | 손 보충만 되는 것이 있다 | 맞는 원액 없는 것이 있다 | **맞는 원액 없는 것뿐**(채울 것 0) | 그 가운데 옛 줄이 「병입할 통 n개」를 말했을 달 | 직접 병입 묶음 |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  for (const [a0, a1] of BANDS5) {
    const rs = all.filter((r) => r.month >= a0 * 12 && r.month < a1 * 12);
    const em = rs.filter((r) => r.so[1] + r.so[2] + r.so[3] + r.so[4] > 0);
    if (!em.length) { if (rs.length) console.log(`| ${a0 + 1} ~ ${a1} | 0% | — | — | — | — | — | — | — |`); continue; }
    const only = em.filter((r) => r.so[1] + r.so[2] === 0);
    console.log(`| ${a0 + 1} ~ ${a1} | ${pct(rs.map((r) => em.includes(r)))} | ${avg(em.map((r) => r.so[1] + r.so[2] + r.so[3] + r.so[4])).toFixed(1)} | ${pct(em.map((r) => r.so[1] > 0))} | ${pct(em.map((r) => r.so[2] > 0))} | ${pct(em.map((r) => r.so[3] > 0))} | ${pct(em.map((r) => only.includes(r)))} | ${pct(em.map((r) => only.includes(r) && r.so[5] > 0))} | ${pct(em.map((r) => r.so[4] > 0))} |`);
  }

  // [통합 목록 S4 · 잠정] 여러 달 진행 멈춤 — 분기 · 해 첫 달마다 손대지 않고 굴려 본 결과
  if (process.env.UIVOL_DUMP && runs.some((t) => t.presses.length)) writeFileSync(process.env.UIVOL_DUMP, JSON.stringify(runs.map((t) => t.presses)));
  if (runs.some((t) => t.presses.length)) {
    /** 끝까지 간 누름 비율 · 누름마다 평균 개월(멈춘 달까지) — 마지막 달에 걸린 멈춤은 「끝까지 감」이다(game.ts와 같다) */
    const cell = (span: number, pick: (r: Step) => unknown, y0: number, y1: number) => {
      const ps = runs.flatMap((t) => t.presses.filter((p) => p.span === span && p.steps.length === span && p.month >= y0 * 12 && p.month < y1 * 12));
      if (!ps.length) return '—';
      const went = ps.map((p) => { const k = p.steps.findIndex((x) => pick(x)); return k < 0 ? span : k + 1; });
      return `${Math.round((went.filter((k) => k === span).length / ps.length) * 100)}% · ${avg(went).toFixed(1)}개월`;
    };
    const YEARS = [[6, 9], [9, 12], [12, 15]] as const;
    const rows = (title: string, list: [string, (r: Step) => unknown][]) => {
      console.log(`\n**${title} — ${ROLLOUT_FROM}개월 뒤 · 끝까지 간 누름 비율 · 누름마다 평균 개월**\n`);
      console.log('| 멈춤 묶음 | 분기 진행 7 ~ 9년 차 | 10 ~ 12 | 13 ~ 15 | 1년 진행 7 ~ 9년 차 | 10 ~ 12 | 13 ~ 15 |');
      console.log('|---|---|---|---|---|---|---|');
      for (const [k, f] of list) console.log(`| ${k} | ${[3, 12].flatMap((sp) => YEARS.map(([a0, a1]) => cell(sp, f, a0, a1))).join(' | ')} |`);
    };
    rows('운영 모드 여러 달 진행(통합 목록 S4 · `[잠정]`)', [
      ['옛 멈춤(#388)', (r) => r.old],
      ['**S4(지금 코드)** — 옛 + 새 유통 제안 + 진열이 통째로 빔 + 6달 만에 처음 못 채움', (r) => r.now],
      ['옛 + 새 유통 제안', (r) => r.old || r.retail],
      ['옛 + 새 유통 제안 + 처음 못 채움(달마다 — 원안)', (r) => r.old || r.retail || r.starved],
      ['옛 + 새 유통 제안 + 한 묶음(소주 / 위스키)이 통째로 0병', (r) => r.old || r.retail || r.cand.groupOut],
      ['옛 + 새 유통 제안 + 자동 납품 안 켠 제품이 새로 0병', (r) => r.old || r.retail || r.cand.manualOut],
      ['옛 + 새 유통 제안 + 제품 하나라도 새로 0병(원안)', (r) => r.old || r.retail || r.soldOut],
    ]);
    rows('보통 여러 달 진행(운영 모드 끔)', [
      ['옛 안전 멈춤', (r) => r.safeOld],
      ['**S4(지금 코드 · [결정 #471])** — 옛 + 유통 제안 「이번 달까지」', (r) => r.safeNow],
      ['옛 + 유통 제안 · IB 입찰 「이번 달까지」(둘 다 — 처음 올린 안)', (r) => r.safeOld || r.expRetail || r.expBid],
      ['옛 + IB 입찰 「이번 달까지」만', (r) => r.safeOld || r.expBid],
    ]);
    const st = runs.flatMap((t) => t.presses.filter((p) => p.span === 3).flatMap((p) => p.steps));
    const share = (f: (r: Step) => unknown) => `${((st.filter((x) => !!f(x)).length / Math.max(1, st.length)) * 100).toFixed(1)}%`;
    console.log(`\n- 굴린 달마다 사유가 생긴 비율(겹쳐 셈 · 분기 굴림 ${st.length}달): 제품 하나라도 새로 0병 ${share((r) => r.soldOut)} · 자동 납품 안 켠 제품 새로 0병 ${share((r) => r.cand.manualOut)} · 한 묶음이 통째로 0병 ${share((r) => r.cand.groupOut)} · 진열이 통째로 빔 ${share((r) => r.cand.shelfEmpty)} · 자동 납품 처음 못 채움 ${share((r) => r.starved)} · 6달 만에 처음 못 채움 ${share((r) => r.cand.starvedFresh)} · 새 유통 제안 ${share((r) => r.retail)} · 유통 제안 「이번 달까지」 ${share((r) => r.expRetail)} · IB 입찰 「이번 달까지」 ${share((r) => r.expBid)} · 옛 운영 멈춤 가운데 하나 ${share((r) => r.old)}`);
    // [결정 #471] IB 입찰 값 — 멈추지 않는 대신 무엇을 놓치나
    const man = (v: number) => `${Math.round(v / 1e4).toLocaleString('ko-KR')}만`;
    console.log('\n**IB 입찰 값([결정 #471]) — 봇 판에 온 입찰 · 손대지 않고 1년 굴렸을 때 만료되는 입찰**\n');
    console.log('| 연차 | 판마다 한 해 건수(평균) | 건당 제안가 중앙값(25 ~ 75%) | 한 해 제안가 합(평균) | 그 가운데 웃돈(현물 견적보다 더 받는 몫) | 1년 진행 한 번에 만료(평균 건수 · 제안가 합 중앙값 · 0건인 누름) |');
    console.log('|---|---|---|---|---|---|');
    for (const [a0, a1] of YEARS) {
      const bs = runs.flatMap((t) => t.bids.filter((b) => b.month >= a0 * 12 && b.month < a1 * 12));
      const years = runs.reduce((a, t) => a + t.rows.filter((r) => r.month >= a0 * 12 && r.month < a1 * 12).length, 0) / 12;
      const ps = runs.flatMap((t) => t.presses.filter((x) => x.span === 12 && x.steps.length === 12 && x.month >= a0 * 12 && x.month < a1 * 12));
      const lostN = ps.map((x) => x.steps.reduce((a, r) => a + r.lostN, 0)), lostWon = ps.map((x) => x.steps.reduce((a, r) => a + r.lostWon, 0));
      const sum = bs.reduce((a, b) => a + b.price, 0);
      console.log(`| ${a0 + 1} ~ ${a1}년 차 | ${years ? (bs.length / years).toFixed(1) : '—'} | ${bs.length ? `${man(q(bs.map((b) => b.price), 0.5))}(${man(q(bs.map((b) => b.price), 0.25))} ~ ${man(q(bs.map((b) => b.price), 0.75))})` : '—'} | ${years ? man(sum / years) : '—'} | ${years ? man((sum - sum / 1.35) / years) : '—'} | ${ps.length ? `${avg(lostN).toFixed(1)}건 · ${man(q(lostWon, 0.5))} · ${Math.round((lostN.filter((n) => n === 0).length / ps.length) * 100)}%` : '—'} |`);
    }
    const first = new Map<string, number>(); let cut = 0;
    for (const t of runs) for (const p of t.presses.filter((x) => x.span === 3)) { const k = p.steps.findIndex((x) => x.now); if (k >= 0 && k < 2) { cut++; first.set(p.steps[k]!.now!, (first.get(p.steps[k]!.now!) ?? 0) + 1); } }
    console.log(`- 운영 모드 분기 진행을 끊은 사유(S4 · 먼저 걸린 것 · 끊긴 ${cut}번 가운데): ${[...first].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${Math.round((n / Math.max(1, cut)) * 100)}%`).join(' · ') || '없음'}`);
  }

  // [통합 목록 S7 · PM 요청] 경쟁 자리판 순위 — 연차 끝(지난 12개월 매출)
  if (runs.some((t) => t.ranks.length)) {
    console.log('\n**경쟁 자리판 — 연차 끝 내 순위(지난 12개월 매출 · S7 `rivalBoard`)**\n');
    console.log('| 연차 끝 | 줄 수 | 순위 중앙값(25 ~ 75%) | 1위 | 3위 안 | 꼴찌 | 바로 위 증류소 매출 대비(중앙값) |');
    console.log('|---|---|---|---|---|---|---|');
    const ys = [...new Set(runs.flatMap((t) => t.ranks.map((r) => r.month)))].sort((a, b) => a - b);
    for (const m of ys) {
      const rs = runs.flatMap((t) => t.ranks.filter((r) => r.month === m));
      const gaps = rs.map((r) => r.gapUp).filter((g): g is number => g != null);
      const tot = [...new Set(rs.map((r) => r.total))].join(' · ');
      console.log(`| ${m / 12}년 차 | ${tot} | ${q(rs.map((r) => r.rank), 0.5)}(${q(rs.map((r) => r.rank), 0.25)} ~ ${q(rs.map((r) => r.rank), 0.75)}) | ${pct(rs.map((r) => r.rank === 1))} | ${pct(rs.map((r) => r.rank <= 3))} | ${pct(rs.map((r) => r.rank === r.total))} | ${gaps.length ? `${Math.round(q(gaps, 0.5) * 100)}%` : '—'} |`);
    }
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
