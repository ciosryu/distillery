// 등급 분포 · F5d 전후 측정 래퍼 (MGT, [결정 #339] T1·T6 · F5d(#338) 전후 표 · ARCH architecture §10.10) — P8(mvp-human.ts) 위에 끼움 자리(p8Hooks)만 쓴다. 게임 규칙·봇 행동은 바꾸지 않는다(MODE가 정한 것만).
//   ONLY=X0,X0R0,X40,X41 TIER=standard GRADE_MODE=base npx tsx scripts/experiments/grade-dist.ts 40 180
// GRADE_MODE:
//   base     — 그대로(F5d 전 빌드면 기준, F5d 빌드면 「F5d」 행)
//   nosample — 판 시작 때 자동 샘플을 끈다(`inventory.autoSample = { off: true }`) — 「봇이 샘플을 안 떠서 생긴 몫」
//   oracle   — 매달 advance 직전·직후에 제품·보관 제품의 `qualityKnown`을 지운다(F5d의 「아는 품질 없음 = 공개」 길 — 정보를 가린 몫의 상한).
//              F5d 전 빌드에는 그 필드가 없어 base와 같다. 면세 전용 제품은 짝 일반 제품의 추정을 빌리므로 같이 지워진다(MKT 확인 2026-11-21)
//   truepick — [T-a S3 · PM 2026-12-08] 승리 출시 통을 **참값 품질 높은 순**으로 고른다(적격 통 가운데 `lotQuality(통 원액)` 내림차순 — 지금 봇은 예비 → 목재 긴 순).
//              「샘플이 완벽했다면」의 상한 — 자동 샘플은 그대로 둔다. 다른 병입(일반 · 자동 납품)은 그대로
// BOTTLE_ORDER=age|known|knownfirst|true — [T-a X0-Q · PM 범위 ⓑ] 봇 **일반 병입**(mvp-human `ready` — 집합은 그대로: 몰트 · 표기 하한 이상 · 보호 통 제외)의 통 순서만 바꾼다.
//   age = 지금 순서 그대로(비교 기준 — `rev`만 더 적는다) · known = X0-Q(PROD 권장 (가) — 추정 없는 통은 기존 자리, 추정 있는 통끼리만 `knownReads` 추정 높은 순 · 동점은 기존 순서) ·
//   knownfirst = 추정 있는 통을 앞으로(샘플 여부가 순서에 섞이는 대조) · true = 참값 높은 순(상한). known은 끝에 「병입 때 몰트 통 중 추정 있는 비율 · 자리가 바뀐 비율」 한 줄을 낸다.
//   GRADE_MODE=base(S1 자동 샘플 켬) · nosample(S0)와 함께 쓴다. 승리 출시 · 자동 납품 통 고르기는 그대로. #G에 `rev`(판 매출 누계)를 더한다(켰을 때만)
// QK_LOG=1 — 병입 제품의 아는 품질 갈래(public · σ 0 탱크만 · 사전값 σ≥15 · 샘플 추정)별 수 · (est − 참값) 평균과 10점 칸 분포 `dHist` · 첫 출고가 · 제품·월 평균가 · 자동 샘플 지출 `sampleCost`와 원액 손실 `sampleLoss` ·
//   qualityKnown 없는 제품 수(120개월 `noQk120` · 판 중 최대 `noQkMax`) · 판매 병 수(종류:채널 `bottles`) · 국내 소매 판매 가중 (실판매가 ÷ 참 품질 기준가 `pxRatio` · ÷ 아는 품질 기준가 `pxKnownRatio`, 분모 `pxW`)를 #G `qk`에, 판 매출을 `rev`에 더한다(켰을 때만 — PM · PROD 확인 요청)
// GRADE_AC=1 — #G `v`에 판정 품질 정의 두 칸을 더한다([T-b] A · C — PM 2026-12-08): qA = 지금 판정 품질(승리 제품 `p.quality` 참값 = verdict.flagshipQuality) ·
//   qC = 판정 달의 표기값(`knownProductQuality(s, 승리 제품).q` — 화면이 보이던 추정) · gC = C 정의일 때의 등급(S 조건 = 순자산 ≥ 문턱 ∧ qC ≥ 80 ∧ 인지도 ≥ 20%).
//   B · D(병입 로트 참값)는 PROD 병입 품질 기록이 필요해 아직 없다
// 판마다 `#G {…}` 한 줄(판정 달 verdict · 판정 달까지·끝까지 납품 매출 · 끝 순자산)과, 정책마다 요약 표를 낸다.
// 순자산은 `progress.ts netWorth`(처분 예상액 #317) — 등급 판정과 같은 함수. 성과 기준은 시나리오 자본금 × 배수(지금 규칙), S 순자산은 × GRADE.sNetWorthRatio
import { setP8Hooks } from './p8Hooks';
import { GRADE, netWorth } from '../../src/sim/progress';
import { lotQuality } from '../../src/sim/bulk';
import { knownProductQuality, UNKNOWN_QUALITY_SIGMA } from '../../src/sim/productView';
import { currentSuggested } from '../../src/sim/economics';
import { isWhiskyCategory, suggestedPrice } from '../../src/sim/blending';
import { regionOf, traditionalTaxFactor } from '../../src/sim/content/regions';
import { AUTO_SAMPLE_EXPENSE, knownReads } from '../../src/sim/blendTable';
import type { GameState } from '../../src/sim';

type Verdict = { month: number; nw: number; q?: number; aw: number; grade?: string; st?: number; qA?: number; qC?: number; gC?: string };
interface Run { pol: string; seed: number; target: number; v?: Verdict; retail: number; retailAtVerdict?: number; nwEnd: number; months: number; rev?: number; qk?: QkAcc }

export const MODES = ['base', 'nosample', 'oracle', 'truepick'] as const;
export type Mode = (typeof MODES)[number];
const MODE = (process.env.GRADE_MODE ?? 'base') as Mode; // MODE는 Vite·Vitest가 쓰는 이름이라 피한다
if (!MODES.includes(MODE)) throw new Error(`MODE는 ${MODES.join('·')} 중 하나 — 받은 값 ${MODE}`);

/** 아는 품질을 지운다(오라클) — 제품과 보관 제품 모두. F5d 전 빌드에서는 지울 것이 없다 */
export function wipeKnown(s: GameState): void {
  for (const p of s.commerce.products as { qualityKnown?: unknown }[]) delete p.qualityKnown;
  for (const p of (s.commerce.productArchive ?? []) as { qualityKnown?: unknown }[]) delete p.qualityKnown;
}

const pct = (a: number[], p: number) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.round(p * (b.length - 1)))]!; };
const eok = (v: number) => (v / 1e8).toFixed(2);
const mean = (a: number[]) => (a.length ? a.reduce((t, x) => t + x, 0) / a.length : NaN);

/** 정책 하나의 판들을 표 한 줄로 */
export function summarize(rows: Run[]): Record<string, string | number> {
  const vs = rows.filter((r) => r.v).map((r) => r as Run & { v: Verdict });
  const nw = vs.map((r) => r.v.nw);
  const q = vs.map((r) => r.v.q ?? 0);
  const target = rows[0]?.target ?? 0;
  return {
    n: rows.length, wins: vs.length,
    verdictMonth: vs.length ? pct(vs.map((r) => r.v.month), 0.5) : '—',
    nwMean: vs.length ? eok(mean(nw)) : '—', nwP10: vs.length ? eok(pct(nw, 0.1)) : '—', nwP50: vs.length ? eok(pct(nw, 0.5)) : '—', nwP90: vs.length ? eok(pct(nw, 0.9)) : '—',
    geTarget: nw.filter((x) => x >= target).length, geS: nw.filter((x) => x >= target * GRADE.sNetWorthRatio).length,
    qP50: vs.length ? pct(q, 0.5).toFixed(1) : '—', qMax: vs.length ? Math.max(...q).toFixed(1) : '—', q80: q.filter((x) => x >= GRADE.sFlagshipQuality).length,
    gradeS: vs.filter((r) => r.v.grade === 'S').length,
    retailAtVerdict: vs.length ? eok(mean(vs.map((r) => r.retailAtVerdict ?? 0))) : '—', retailEnd: eok(mean(rows.map((r) => r.retail))),
    nwEnd: eok(mean(rows.map((r) => r.nwEnd))), endGeTarget: rows.filter((r) => r.nwEnd >= target).length,
  };
}

const runs = new Map<string, Run>();
/** A · C 열은 `GRADE_AC=1`일 때만 더한다 — 끄면 옛 #G와 바이트 같다 */
const AC = process.env.GRADE_AC === '1';
const BOTTLE_ORDER = process.env.BOTTLE_ORDER ?? null;
if (BOTTLE_ORDER && !['age', 'known', 'knownfirst', 'true'].includes(BOTTLE_ORDER)) throw new Error(`BOTTLE_ORDER는 age|known|knownfirst|true — 받은 값 ${BOTTLE_ORDER}`);
const EST_LOG = BOTTLE_ORDER === 'known';
/** `QK_LOG=1` — [PM · PROD 확인 요청] 병입 제품의 아는 품질 갈래(공개 · σ 0 탱크만 · 사전값 · 샘플 추정)와 (est − 참값) · 첫 출고가 · 샘플 비용을 판마다 #G `qk`에 적는다. 끄면 바이트 같다 */
const QK_LOG = process.env.QK_LOG === '1';
type QkAcc = { n: number; pub: number; sig0: number; prior: number; est: number; dEst: number; dPrior: number; dAll: number; sigma: number; trueQ: number; price0: number; pm: number; priceSum: number; sampleCost: number; sampleLoss: number; noQk120?: number; noQkMax: number; bottles: Record<string, number>; pxW: number; pxRatio: number; pxKnownRatio: number; dHist: Record<string, number> };
const qkSeen = new Map<string, Set<string>>();
const estLog = { calls: 0, withEst: 0, total: 0, moved: 0 };
type C = { id: string; contents?: Parameters<typeof lotQuality>[0] };
const young = (a: C, b: C) => (a.contents!.oakMonths - b.contents!.oakMonths) || a.id.localeCompare(b.id);
function bottleOrder(s: GameState): (a: C, b: C) => number {
  if (BOTTLE_ORDER === 'true') return (a, b) => lotQuality(b.contents!) - lotQuality(a.contents!) || young(a, b);
  const kr = knownReads(s);
  if (BOTTLE_ORDER === 'knownfirst') return (a, b) => { const qa = kr.get(a.id)?.estQuality, qb = kr.get(b.id)?.estQuality; if (qa == null || qb == null) return qa == null && qb == null ? young(a, b) : qa == null ? 1 : -1; return qb - qa || young(a, b); };
  // known(PROD 권장 (가)): 추정 없는 통은 봇 기존 자리(어린 순 · 같은 개월은 목록 순 = 지금 정렬과 같음 — 정책 `order: 'young'` 전제, P8 정책은 모두 young · BAL 리뷰 ①)에 그대로 두고, 추정 있는 통끼리만 그 자리들 안에서 추정 높은 순으로 바꾼다.
  // 통 전체(원액 든 몰트)에서 자리를 정하고 비교자는 그 자리 순위만 본다 — 추정이 하나도 없으면(S0) 지금 순서와 같다
  const idx = new Map(s.inventory.casks.map((c, i) => [c.id, i]));
  const base = s.inventory.casks.filter((c) => c.contents?.kind === 'malt').sort((a, b) => a.contents!.oakMonths - b.contents!.oakMonths || idx.get(a.id)! - idx.get(b.id)!);
  const known = base.filter((c) => kr.has(c.id));
  const sortedKnown = [...known].sort((a, b) => kr.get(b.id)!.estQuality - kr.get(a.id)!.estQuality || idx.get(a.id)! - idx.get(b.id)!);
  const rank = new Map<string, number>(); let j = 0;
  base.forEach((c, i) => rank.set(kr.has(c.id) ? sortedKnown[j++]!.id : c.id, i));
  if (EST_LOG) { estLog.calls += 1; estLog.withEst += known.length; estLog.total += base.length; estLog.moved += base.filter((c, i) => rank.get(c.id) !== i).length; }
  return (a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9) || idx.get(a.id)! - idx.get(b.id)!;
}
setP8Hooks({
  ...(BOTTLE_ORDER ? { caskOrder: (s: GameState, _p: unknown, purpose: string) => (purpose === 'bottle' ? (BOTTLE_ORDER === 'age' ? undefined : bottleOrder(s)) : MODE === 'truepick' && purpose === 'launch' ? (a: C, b: C) => lotQuality(b.contents!) - lotQuality(a.contents!) || a.id.localeCompare(b.id) : undefined) } : {}),
  ...(MODE === 'truepick' && !BOTTLE_ORDER ? { caskOrder: (_s: GameState, _p: unknown, purpose: string) => (purpose === 'launch' ? (a: { id: string; contents?: unknown }, b: { id: string; contents?: unknown }) => lotQuality((b as { contents: Parameters<typeof lotQuality>[0] }).contents) - lotQuality((a as { contents: Parameters<typeof lotQuality>[0] }).contents) || a.id.localeCompare(b.id) : undefined) } : {}),
  afterCreate: (s: GameState) => { if (MODE === 'nosample') s.inventory.autoSample = { off: true }; return s; },
  beforeAdvance: (s: GameState) => { if (MODE === 'oracle') wipeKnown(s); },
  afterMonth: (s: GameState, p: { name: string }, m: number, seed: number) => {
    const pol = p.name.split(' ')[0]!;
    const k = `${pol}:${seed}`;
    const r = runs.get(k) ?? { pol, seed, target: (s.scenario?.equity ?? 0) * (s.scenario?.goal.netWorthMultiple ?? 0), retail: 0, nwEnd: 0, months: 0 };
    runs.set(k, r);
    r.retail += s.history.reports.at(-1)?.retailDealRevenue ?? 0;
    if (BOTTLE_ORDER || QK_LOG) r.rev = (r.rev ?? 0) + (s.history.reports.at(-1)?.revenue ?? 0);
    if (QK_LOG) {
      const q: QkAcc = (r.qk ??= { n: 0, pub: 0, sig0: 0, prior: 0, est: 0, dEst: 0, dPrior: 0, dAll: 0, sigma: 0, trueQ: 0, price0: 0, pm: 0, priceSum: 0, sampleCost: 0, sampleLoss: 0, noQkMax: 0, bottles: {}, pxW: 0, pxRatio: 0, pxKnownRatio: 0, dHist: {} });
      const rep = s.history.reports.at(-1);
      q.sampleCost += rep?.expenses[AUTO_SAMPLE_EXPENSE] ?? 0;
      q.sampleLoss += rep?.lossEvents?.find((e) => e.kind === 'sample')?.costKRW ?? 0;
      q.noQkMax = Math.max(q.noQkMax, s.commerce.products.filter((x) => !x.qualityKnown).length);
      // [PROD] 판매 병 수(종류 · 채널별) · 판매 가중 (실판매가 ÷ 참 품질 기준가) · (실판매가 ÷ 아는 품질 기준가) — 국내 소매(retail · overflow)만 비율에 넣는다
      for (const e of rep?.saleEvents ?? []) {
        const key = `${e.kind}${e.channel ? ':' + e.channel : ''}`;
        q.bottles[key] = (q.bottles[key] ?? 0) + e.bottles;
        const pr = s.commerce.products.find((x) => x.id === e.productId);
        if (!pr || e.kind !== 'domestic' || (e.channel && e.channel !== 'retail' && e.channel !== 'overflow')) continue;
        const known = currentSuggested(s, pr);
        const truth = suggestedPrice(regionOf(s), pr.category, pr.bottleMl, pr.quality, isWhiskyCategory(pr.category) ? pr.oakMonths ?? (pr.ageYears ?? 0) * 12 : null, pr.abv, traditionalTaxFactor(regionOf(s), pr.traditional, s.commerce.traditionalReleasedL, s.commerce.traditionalPrevYearL), { oakMonths: pr.oakMonths, restMonths: pr.restMonths });
        if (!(truth > 0) || !(known > 0)) continue;
        q.pxW += e.bottles; q.pxRatio += e.bottles * e.unitPrice / truth; q.pxKnownRatio += e.bottles * e.unitPrice / known;
      }
      const seen = qkSeen.get(k) ?? new Set<string>(); qkSeen.set(k, seen);
      for (const pr of s.commerce.products) {
        q.pm += 1; q.priceSum += pr.price;
        if (seen.has(pr.id)) continue;
        seen.add(pr.id);
        const kq = knownProductQuality(s, pr);
        const qk = pr.qualityKnown;
        q.n += 1; q.trueQ += pr.quality; q.price0 += pr.price;
        if (kq.public) { q.pub += 1; continue; }
        const d = qk!.est - pr.quality; q.dAll += d; q.sigma += qk!.sigma;
        if (qk!.sigma > 0) { const b = String(Math.max(-50, Math.min(30, Math.floor(d / 10) * 10))); q.dHist[b] = (q.dHist[b] ?? 0) + 1; }
        if (qk!.sigma === 0) q.sig0 += 1;
        else if (qk!.sigma >= UNKNOWN_QUALITY_SIGMA) { q.prior += 1; q.dPrior += d; }
        else { q.est += 1; q.dEst += d; }
      }
      if (m + 1 === 120) q.noQk120 = s.commerce.products.filter((x) => !x.qualityKnown).length;
    }
    const v = s.progress.verdict;
    if (v && !r.v && v.result === 'heritage') {
      r.v = { month: v.month, nw: v.netWorth ?? netWorth(s), q: v.flagshipQuality, aw: v.awareness, grade: v.grade ?? undefined };
      if (AC) {
        const wp = s.commerce.products.find((x) => x.id === s.progress.win?.productId);
        const qC = wp ? Math.round(knownProductQuality(s, wp).q * 10) / 10 : undefined;
        const st = v.sNetWorthTarget;
        Object.assign(r.v, { st, qA: v.flagshipQuality, qC, gC: qC == null || st == null ? undefined : r.v.nw >= st && qC >= GRADE.sFlagshipQuality && v.awareness >= GRADE.sAwareness ? 'S' : 'A' });
      }
      r.retailAtVerdict = r.retail;
    }
    r.nwEnd = netWorth(s);
    r.months = m + 1;
    if (MODE === 'oracle') wipeKnown(s);
  },
  atEnd: () => {
    const byPol = new Map<string, Run[]>();
    for (const r of runs.values()) { console.log('#G ' + JSON.stringify({ mode: MODE, tier: process.env.TIER, ...r })); byPol.set(r.pol, [...(byPol.get(r.pol) ?? []), r]); }
    const cols = ['n', 'wins', 'verdictMonth', 'nwMean', 'nwP10', 'nwP50', 'nwP90', 'geTarget', 'geS', 'qP50', 'qMax', 'q80', 'gradeS', 'retailAtVerdict', 'retailEnd', 'nwEnd', 'endGeTarget'];
    console.log(`\n## 등급 분포 — GRADE_MODE=${MODE} · TIER=${process.env.TIER} (판정 달 순자산·납품은 억, 성과 기준 = 자본금 × 배수)`);
    console.log(`| 정책 | ${cols.join(' | ')} |`);
    console.log(`|---|${cols.map(() => '---').join('|')}|`);
    for (const [pol, rows] of byPol) { const s = summarize(rows); console.log(`| ${pol} | ${cols.map((c) => s[c]).join(' | ')} |`); }
    if (EST_LOG && estLog.total) console.log(`\n- X0-Q 병입 순서: 호출 ${estLog.calls}번 · 원액 든 몰트 통 중 추정 있는 비율 ${(100 * estLog.withEst / estLog.total).toFixed(1)}% · 자리가 바뀐 비율 ${(100 * estLog.moved / estLog.total).toFixed(1)}%`);
  },
});
if (!process.env.VITEST) {
  process.env.P8 = '1';
  process.env.TIER ??= 'standard';
  await import('./mvp-human');
}
