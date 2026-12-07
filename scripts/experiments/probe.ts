// 사람 판을 대신하는 봇 지표 (PROCESS §2.1 「사람 판을 대신하는 확인」 ③ — [결정 #458] · MGT). 읽기만 한다(상태 · 난수 불변).
// 「지루함」이 아니라 **결정할 것이 없는 구간 · 돈이 묶인 구간 · 사람 판이 찾던 이상 징후**를 센다. 보정 근거는 사람 2판(10 · 11차)이라 참고값이다.
//
//  ① 새 결정 간격 — 단계 열림 · 목표 달성/기한 · 선택 이벤트 · 제안(납품 · IB 입찰) · 판정 사이의 개월 수. 가장 긴 빈 구간과 연차별 건수
//  ② 쓸 곳 없는 현금 — 월말 현금 ≥ 최근 12개월 지출 합이고 최근 12개월 영업 현금이 +인 달 수(`idleCash` — 창업 자금이 남아 있는 초반은 세지 않는다) · 그 가운데 살 수 있는 한 번짜리 시설이 하나도 없는 달 수(`idleNoSink` — 상태가 있을 때만)
//  ③ 예상 플레이 분 — 행동 종류 기록(사람 플레이 기록)에 실측 단가를 곱한다(`minutesOf`). 봇 판은 행동 기록이 없어 상태 변화 수(`changes` — 자동 포함)만 낸다
//  ④ 병목 — 품절 수요 병 · 소매 역량이 찬 달 · 빈 통 비율(상태가 있을 때만)
//  ⑤ 이상 징후 — 아는 품질 − 참 품질 > 10인 재고 제품 · 재고가 있는데 석 달 0병 · 같은 메모 되풀이(24개월 안 6번↑) · 답 없이 만료된 제안
//
// 쓰는 법: 달마다 `probe.add(결산, 그 결산 뒤 상태?)` → `probe.result()`. 사람 세이브는 `probeSave(save)`(결산 기록만 — 상태 기반 항목은 끝 달만).
import { EQUIPMENT } from '../../src/sim/content/catalog';
import { isLocked } from '../../src/sim/scenario';
import { knownProductQuality } from '../../src/sim/productView';
import type { GameState, MonthReport } from '../../src/sim/types';

export const PROBE = {
  /** ② 현금이 이만큼(개월치 지출) 넘으면 「쌓였다」 */ idleCashMonths: 12,
  /** ⑤ 아는 품질 − 참 품질이 이보다 크면 어긋남(11차 163개월: 20 ~ 31) */ qualityGap: 10,
  /** ⑤ [결정 #453] 흔적을 재는 값(MKT 권고 · 통합 목록 3.1절 F2) — 이 점수 이상 벌어진 진열 제품-달 ÷ 재고 있는 제품-달 */ qualityGapWide: 15,
  /** ⑤ 재고가 있는데 이 달 수만큼 0병 */ unsoldMonths: 3,
  /** ⑤ 같은 메모가 이 창(개월) 안에 이만큼 되풀이 */ memoWindow: 24, memoRepeat: 6,
  /** ③ 사람 실측 단가(분) — 10 · 11차 첫 72턴 최소제곱 어림(`docs/playtest/11/mgt.md` 72개월 5절). 턴 고정은 두 판의 가운데 */
  minutes: { turn: 0.6, bottle: 0.4, setPrice: 0.1, fillCasks: 0.05, setOrder: 0.5, sampleCask: 0.4, buyCasks: 0.3 } as Record<string, number>,
} as const;

export type DecisionKind = 'unlock' | 'goal' | 'choice' | 'offer' | 'verdict';
export interface ProbeResult {
  months: number;
  /** ① */ decisions: { total: number; perYear: Record<number, number>; byKind: Partial<Record<DecisionKind, number>>; maxGap: number; gapFrom: number; gapTo: number };
  /** ② */ idleCash: { months: number; first: number | null; noSinkMonths: number | null; noSinkFirst: number | null };
  /** ③ 봇: 달라진 것 수(자동 포함) — 새 로트 · 값이 바뀐 제품 · 새로 찬 통 */ changes: { lots: number; prices: number; fills: number } | null;
  /** ④ */ bottleneck: { stockoutBottles: number; stockoutMonths: number; retailFullMonths: number; emptyCaskShareEnd: number | null };
  /** ⑤ */ anomalies: { qualityGapProductMonths: number | null; /** 15점↑ 제품-달 */ qualityGapWideProductMonths: number | null; /** 재고 있는 진열 제품-달(분모) */ stockedProductMonths: number | null; /** 15점↑ ÷ 재고 있는 제품-달 */ qualityGapWideShare: number | null; qualityGapMax: number | null; unsoldProductMonths: number | null; repeatedMemos: number; topMemo: string | null; topMemoCount: number; expiredOffers: number };
}

const yearOf = (m: number) => Math.floor(m / 12) + 1;
/** ⑤ 되풀이를 셀 「문제」 메모 — 못 한 일 · 모자람 · 건너뜀 · 넘침 · 통 다툼 */
const WARN_MEMO = /못 |못했|모자라|부족|없어 |건너뜀|건너뛰|초과|가져간다/;
/** 메모에서 숫자 · 이름표를 지워 「같은 메모」를 가린다 */
const memoKey = (n: string) => n.replace(/[\d,.]+/g, '#').replace(/「[^」]*」/g, '「」').replace(/K#/g, 'K').slice(0, 60);
/** 결정 사건을 결산에서 읽는다(문구는 게임이 쓰는 머리 그대로 — scenario.ts · progress.ts · lateGoals.ts · bulk.ts · retail) */
function decisionsOf(r: MonthReport): DecisionKind[] {
  const out: DecisionKind[] = [];
  for (const n of r.notes) {
    if (n.startsWith('새 기능 열림')) out.push('unlock');
    else if (/^(중반|후반) 목표 (달성|기한 지남)/.test(n)) out.push('goal');
    else if (n.startsWith('IB 입찰 제안') || /납품 제안 —/.test(n) || n.startsWith('블렌딩 의뢰 —')) out.push('offer');
    else if (/승리|판정/.test(n) && /12년|유산|등급/.test(n)) out.push('verdict');
  }
  for (const e of r.events) if (e.includes(' → ')) out.push('choice'); // 선택 이벤트에 답한 달(제목 → 고른 것)
  return out;
}
/** 한 번만 사는 시설 가운데 지금 살 수 있는데 아직 없는 것이 있나 — 현금을 쓸 곳(증류기 · 숙성고처럼 여러 번 사는 것은 병목 판단이 필요해 세지 않는다) */
export function hasOneTimeSink(s: GameState): boolean {
  const own = new Set(s.production.equipment.map((e) => e.catalogId));
  return Object.values(EQUIPMENT).some((d) => (d.kind === 'facility' || d.kind === 'visitor') && !own.has(d.id) && !isLocked(s, `facility:${d.id}`)
    && !(d.kind === 'facility' && d.regions && !d.regions.includes(s.regionId)) && (!d.requires || own.has(d.requires)));
}

export class Probe {
  private reports = 0;
  private lastMonth = -1;
  private decisionMonths: number[] = [];
  private perYear: Record<number, number> = {};
  private byKind: Partial<Record<DecisionKind, number>> = {};
  private spend: number[] = [];
  private op: number[] = [];
  private idle = 0; private idleFirst: number | null = null;
  private noSink: number | null = null; private noSinkFirst: number | null = null;
  private stockout = 0; private stockoutMonths = 0; private retailFull = 0;
  private emptyShare: number | null = null;
  private gapPM: number | null = null; private gapMax: number | null = null;
  private gapWidePM: number | null = null; private stockedPM: number | null = null;
  private unsoldPM: number | null = null;
  private zeroRun = new Map<string, number>();
  private memos = new Map<string, number[]>();
  private expired = 0;
  private prev: { lots: Set<string>; prices: Map<string, number>; filled: Set<string> } | null = null;
  private changes: { lots: number; prices: number; fills: number } | null = null;

  /** 그달 결산과(있으면) 그 결산 뒤 상태 */
  add(r: MonthReport, s?: GameState): void {
    this.reports++; this.lastMonth = r.month;
    // ①
    for (const k of decisionsOf(r)) { this.decisionMonths.push(r.month); this.perYear[yearOf(r.month)] = (this.perYear[yearOf(r.month)] ?? 0) + 1; this.byKind[k] = (this.byKind[k] ?? 0) + 1; }
    // ②
    this.spend.push(Object.values(r.expenses).reduce((a, b) => a + b, 0));
    const yearSpend = this.spend.slice(-12).reduce((a, b) => a + b, 0) * (12 / Math.min(12, this.spend.length));
    this.op.push(r.operatingCash ?? 0);
    // 벌어서 쌓인 현금만 센다 — 창업 자금이 남은 초반(영업 현금 −)은 「쓸 곳 없는 돈」이 아니다(마이크로 40시드: 이 조건이 없으면 11개월부터 잡힌다)
    const idle = r.cashEnd >= yearSpend * (PROBE.idleCashMonths / 12) && this.spend.length >= 12 && this.op.slice(-12).reduce((a, b) => a + b, 0) > 0;
    if (idle) { this.idle++; this.idleFirst ??= r.month; }
    if (s) { this.noSink ??= 0; if (idle && !hasOneTimeSink(s)) { this.noSink++; this.noSinkFirst ??= r.month; } }
    // ④
    const so = (r.stockoutDemand ?? []).reduce((a, x) => a + x.bottles, 0);
    this.stockout += so; if (so > 0) this.stockoutMonths++;
    if ((r.retailCapacityCases ?? 0) > 0 && (r.retailSoldCases ?? 0) >= (r.retailCapacityCases ?? 0) - 0.5) this.retailFull++;
    // ⑤ 메모 · 만료
    for (const n of r.notes) {
      if (/제안 만료/.test(n)) this.expired++;
      if (!WARN_MEMO.test(n)) continue; // 「자동 납품 +n병」 같은 평소 메모는 되풀이가 정상이다 — 못 한 일 · 모자람 · 다툼만 센다
      const k = memoKey(n); this.memos.set(k, [...(this.memos.get(k) ?? []), r.month]);
    }
    // 상태 기반
    if (s) {
      const casks = s.inventory.casks.filter((c) => !c.owner);
      this.emptyShare = casks.length ? casks.filter((c) => !c.contents).length / casks.length : null;
      const sold = new Map(r.sales.map((x) => [x.productId, x.bottles]));
      this.gapPM ??= 0; this.unsoldPM ??= 0; this.gapWidePM ??= 0; this.stockedPM ??= 0;
      for (const p of s.commerce.products) {
        if (p.dutyFreeOnly || p.stockBottles <= 0) { this.zeroRun.delete(p.id); continue; }
        const gap = knownProductQuality(s, p).q - p.quality;
        this.stockedPM++;
        if (gap >= PROBE.qualityGapWide) this.gapWidePM++;
        if (gap > PROBE.qualityGap) { this.gapPM++; this.gapMax = Math.max(this.gapMax ?? 0, gap); }
        const run = (sold.get(p.id) ?? 0) > 0 ? 0 : (this.zeroRun.get(p.id) ?? 0) + 1;
        this.zeroRun.set(p.id, run);
        if (run >= PROBE.unsoldMonths) this.unsoldPM++;
      }
      // ③ 달라진 것(자동 포함)
      const lots = new Set((s.commerce.lots ?? []).map((l) => l.id));
      const prices = new Map(s.commerce.products.filter((p) => !p.dutyFreeOnly).map((p) => [p.id, p.price]));
      const filled = new Set(s.inventory.casks.filter((c) => c.contents).map((c) => `${c.id}:${c.contents!.id}`));
      if (this.prev) {
        this.changes ??= { lots: 0, prices: 0, fills: 0 };
        for (const id of lots) if (!this.prev.lots.has(id)) this.changes.lots++;
        for (const [id, v] of prices) { const o = this.prev.prices.get(id); if (o != null && o !== v) this.changes.prices++; }
        for (const id of filled) if (!this.prev.filled.has(id)) this.changes.fills++;
      }
      this.prev = { lots, prices, filled };
    }
  }

  result(): ProbeResult {
    // ① 가장 긴 빈 구간(첫 결산 달 ~ 끝 달 사이)
    const ms = [...new Set(this.decisionMonths)].sort((a, b) => a - b);
    const first = this.lastMonth - this.reports + 1;
    const pts = [first, ...ms, this.lastMonth];
    let maxGap = 0, gapFrom = first, gapTo = first;
    for (let i = 1; i < pts.length; i++) if (pts[i]! - pts[i - 1]! > maxGap) { maxGap = pts[i]! - pts[i - 1]!; gapFrom = pts[i - 1]!; gapTo = pts[i]!; }
    // ⑤ 되풀이 메모 — 창 안에서 가장 많이 겹친 횟수
    let repeated = 0, top: string | null = null, topN = 0;
    for (const [k, months] of this.memos) {
      let best = 0;
      for (let i = 0; i < months.length; i++) { let j = i; while (j < months.length && months[j]! - months[i]! < PROBE.memoWindow) j++; best = Math.max(best, j - i); }
      if (best >= PROBE.memoRepeat) repeated++;
      if (best > topN) { topN = best; top = k; }
    }
    return {
      months: this.reports,
      decisions: { total: this.decisionMonths.length, perYear: this.perYear, byKind: this.byKind, maxGap, gapFrom, gapTo },
      idleCash: { months: this.idle, first: this.idleFirst, noSinkMonths: this.noSink, noSinkFirst: this.noSinkFirst },
      changes: this.changes,
      bottleneck: { stockoutBottles: this.stockout, stockoutMonths: this.stockoutMonths, retailFullMonths: this.retailFull, emptyCaskShareEnd: this.emptyShare },
      anomalies: { qualityGapProductMonths: this.gapPM, qualityGapWideProductMonths: this.gapWidePM, stockedProductMonths: this.stockedPM, qualityGapWideShare: this.stockedPM ? (this.gapWidePM ?? 0) / this.stockedPM : null, qualityGapMax: this.gapMax, unsoldProductMonths: this.unsoldPM, repeatedMemos: repeated, topMemo: top, topMemoCount: topN, expiredOffers: this.expired },
    };
  }
}

/** 사람 세이브 — 결산 기록(최근 120개월)만 넣고, 상태 기반 항목은 끝 달 상태 한 번만 본다 */
export function probeSave(s: GameState): ProbeResult {
  const p = new Probe();
  const reps = s.history.reports;
  reps.forEach((r, i) => p.add(r, i === reps.length - 1 ? s : undefined));
  return p.result();
}

/** ③ 예상 플레이 분 — 플레이 기록 턴(행동 종류별 횟수)에 실측 단가를 곱한다. 연차별 */
export function minutesOf(turns: readonly { month: number; kinds?: Record<string, number>; advance?: string }[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const t of turns) {
    const y = yearOf(t.month - 1);
    let m = PROBE.minutes.turn! / (t.advance === 'quarter' ? 3 : t.advance === 'year' ? 12 : t.advance && t.advance !== 'month' ? 3 : 1); // 분기 · 1년 진행은 한 번 누른 것을 달마다 적으므로 나눈다
    for (const [k, n] of Object.entries(t.kinds ?? {})) m += (PROBE.minutes[k] ?? 0) * n;
    out[y] = (out[y] ?? 0) + m;
  }
  return out;
}

/** 지금 상태의 이상 징후 목록(세이브 한 장) — 재고 제품마다 아는 품질 − 참 품질 · 결산 기록으로 센 0병 연속 달 수 */
export function snapshotAnomalies(s: GameState): { name: string; price: number; stock: number; gap: number; zeroMonths: number }[] {
  const reps = s.history.reports;
  return s.commerce.products.filter((p) => !p.dutyFreeOnly && p.stockBottles > 0).map((p) => {
    let zero = 0;
    const lots = (s.commerce.lots ?? []).filter((l) => l.productId === p.id && l.bottles > 0);
    const since = lots.length ? Math.min(...lots.map((l) => l.bottledMonth)) : p.createdMonth; // 지금 재고에서 가장 오래된 병입 달 — 그 전의 0병은 재고가 없던 달일 수 있다
    for (let i = reps.length - 1; i >= 0 && reps[i]!.month >= since; i--) { if ((reps[i]!.sales.find((x) => x.productId === p.id)?.bottles ?? 0) > 0) break; zero++; }
    return { name: p.name, price: p.price, stock: p.stockBottles, gap: +(knownProductQuality(s, p).q - p.quality).toFixed(1), zeroMonths: zero };
  }).filter((x) => x.gap > PROBE.qualityGap || x.zeroMonths >= PROBE.unsoldMonths);
}
