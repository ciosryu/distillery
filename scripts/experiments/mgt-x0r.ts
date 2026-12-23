// X0-R — 「아는 사람의 길」: 판 초반에 2차 채움 통(활성도 ×0.6)을 만들어 12년 예비로 쓰는 봇 변형 (MGT, [결정 #378] (나) 실험 — mgt-grade-options.md 「#378 단계 T 실험 설계」 §4)
//   XR=1 ONLY=X0 TIER=standard npx tsx scripts/experiments/mgt-x0r.ts 40 180      ← X0-R
//   XR=0 ONLY=X0 TIER=standard npx tsx scripts/experiments/mgt-x0r.ts 40 180      ← 같은 래퍼의 X0(대조 — grade-dist.ts 「#G」 줄과 같은 꼴)
// P8 끼움 자리만 쓴다(게임 규칙 · 봇 기본 행동 그대로). 게임 행동도 사람이 쓸 수 있는 것만 쓴다:
//   XR_AT개월째(기본 3) — XR_AT 전에 통입한 첫 채움 버번 배럴 XR_N개(기본 6 — [결정 #547])에서 원액을 뺀다(`unfillCask` — 손실 0.75%, 통은 한 번 쓴 통 ×0.6 · 원액은 목재 개월을 지닌 채 탱크로)
//   → 같은 원액을 그 통에 다시 넣는다(`fillCasks`) → 「플래그십 예비」 꼬리표(`tagCasks`) — 승리 출시가 예비 통부터 고른다(mvp-human.ts launch)
//   승리 전에는 일반 병입이 그 통을 쓰지 않는다(@hook:bottle-skip). 승리 뒤에는 막지 않는다
//   아는 오염이 생긴 2차 채움 통은 예비 꼬리표를 뗀다(사람과 같은 정보만 — 숨은 오염은 모른다)
//   XR_PICK개월째(기본 138) 예비 통을 샘플로 맛보고, 아는 품질이 가장 좋은 통보다 XR_DROP(기본 15) 넘게 낮은 통은 예비에서 뺀다.
//   같은 달 게임 자동 예비가 채운 첫 채움 통의 예비도 뗀다(승리 출시가 2차 채움 통만 쓰게)
// XR_DELAY(기본 0 = 끼우지 않음)개월 — [결정 #407] 승리 미루기 측정: 첫 적격 통 달(`progress.firstEligibleMonth`)부터 곧바로 출시할 수 있는 달(그다음 달)보다 이만큼 늦게 승리 출시한다(@hook:launch-gate — 판정 달 − 첫 적격 달 − 2 = XR_DELAY).
//   X0 · X0-R 모두에 걸린다. 미루는 동안 일반 병입이 2차 채움 예비 통을 쓰지 않는 것은 그대로(@hook:bottle-skip)
// XR_MODE=buy — [결정 #408] N1 「사기」 방식: 판 처음(생성 직후) 리필(한 번 쓴) 버번 배럴 XR_BUY_N개(기본 6 — 채웠다 빼기 방식의 통 수 중앙)를 쿠퍼리지로 주문(`buyCasks refill`),
//   도착한 달부터 그달 몰트 원액을 그 통에 먼저 넣고(@hook:before-bottle — 나머지는 P8 통입 그대로) 「플래그십 예비」 꼬리표. XR_AT 채웠다 빼기는 하지 않는다. 나머지(샘플 고르기 · 오염 떼기 · 병입 제외)는 같다
// XR_LAUNCH=best — 승리 출시를 「아는 품질이 가장 좋은 예비(2차 채움) 통이 적격일 때」로(@hook:launch-gate). 기본 first = 적격 통이 생긴 첫 달(P8 그대로).
//   XR_DELAY와 함께면 best 문이 처음 열린 달 + XR_DELAY부터. 예비 통이 하나도 없으면 문을 닫지 않는다
// XR_STAFF=aging_check — [결정 #412] 디스틸러에게 「숙성 점검」을 맡긴다(단계 y1_staff가 연 다음 달 13개월째 한 번 — 사람이 쓸 수 있는 행동 `assignStaffTask`). XR=0이어도 걸린다(X0 + 점검)
// XR_STILL=light|heavy|balanced — [결정 #417 · #418] 판을 만든 직후 증류기에 형태 프리셋(PROD STILL_SHAPE_PRESETS)을 넣는다(사업 계획서에서 고르는 것과 같음)
// XR_SHERRY=n — [결정 #418 · #422] 「셰리 15년 명작」 길: 판 처음 새 올로로소 벗 n개를 주문(쿠퍼리지) → 도착한 뒤 몰트 로트 통입을 이 벗에 먼저 한다(@hook:fill-lot — 다 차면 P8 그대로). 15년(목재 180개월) 전에는 어떤 병입도 쓰지 않는다(@hook:bottle-skip).
//   모든 벗이 목재 180개월이 되면 아는 오염 벗을 빼고 「셰리 15년」 새 제품으로 한 번에 병입(P8 bottleAs — 가격 · 판매는 봇 그대로) → 첫 출하 달에 재판정(#422). 승리는 따로(첫 12년 출시 그대로)
// XR_CASK=oloroso_butt — [결정 #418 · PM 2026-11-25] 「채웠다 뺀 셰리 벗」 X0-R: refill 방식(XR_MODE 기본)의 통을 버번 배럴 대신 새 올로로소 벗 XR_BUTT_N개(기본 3)로.
//   판 처음 벗을 주문(쿠퍼리지) → 도착하면 몰트 로트를 먼저 넣고(@hook:fill-lot) → XR_AT개월째(벗일 때 기본 6) 빼서 다시 넣어 2차 채움 셰리 벗(×0.6)으로 예비 꼬리표. 나머지(샘플 고르기 · 오염 떼기 · 병입 제외 · best 출시)는 같다
// XR_REBOTTLE=1 — [결정 #427] 재판정 구멍 측정: 승리 다음 달(병입 앞) 남은 2차 채움 예비 통 가운데 아는 품질이 가장 좋은 적격 통 하나를
//   「리필 12년 B」 새 제품으로 병입(P8 bottleAs) → 첫 출하 달에 재판정. 사람이 「승리 뒤 남은 좋은 통을 따로 낸다」를 흉내 낸다
// XR_PRICES=1 — [결정 #441] B 수리 측정(2026-11-28): 판마다 국내 제품 출고가가 바뀐 횟수(`priceChanges`)와 방향이 뒤집힌 횟수(`priceFlips` — 오르다 내리거나 그 반대)를 #G 줄에 더한다
// DRAIN_MAX=3 — 같은 측정(MKT 물음): `PRICE_POLICY.drainMax`(정책 D 상한 · 기준가 배수)를 바꾼다. 손잡이가 없는 빌드에서는 아무 일도 없다
// NEAR=0.98 — 같은 측정: `PRICE_POLICY.profitNearShare`(#1302 ②-1 「최대 이익의 이 몫 안에서 지금 값에 가장 가까운 값」)를 바꾼다. 그 손잡이가 없는 빌드(옛 B)에서는 아무 일도 없다
// 판마다 `#G {…}` 한 줄(grade-dist와 같은 칸 + 판정 달 설비 목록 `equip`([catalogId, 원가, 산 달 `boughtMonthOf`]) · 판 끝 상태 · X0-R 기록 `xr`)
import { setP8Hooks } from './p8Hooks';
import { drainTarget, PRICE_POLICY } from '../../src/sim/pricePolicy';
import { applyAction } from '../../src/sim/actions';
import { EQUIPMENT } from '../../src/sim/content/catalog';
import { CASKS } from '../../src/sim/content/production';
import { EVENTS } from '../../src/sim/content/events';
import { facilityRisks } from '../../src/sim/events';
import { STILL_SHAPE_PRESETS } from '../../src/sim/stillShape';
import { boughtMonthOf } from '../../src/sim/valuation';
import { orderPlan } from '../../src/sim/production';
import { netWorth, sNetWorthTarget } from '../../src/sim/progress';
import { awarenessOf } from '../../src/sim/brands';
import { campaignWon, caskEligibility } from '../../src/sim/ledger';
import { autoRestockStarvedMonths, productMonthlyPace } from '../../src/sim/economics';
import { FLAGSHIP_RESERVE_TAG, reserveCaskIds } from '../../src/sim/tags';
import { knownReads } from '../../src/sim/blendTable';
import { isWhiskyCategory } from '../../src/sim/blending';
import { retailDrawEligible } from '../../src/sim/deals';
import { tanninOutlook } from '../../src/sim/warehouse';
import { Probe } from './probe';
import { monthlyFixedCost } from '../../src/sim/loans';
import { calendar, warehouseCapacity } from '../../src/sim/util';
import type { GameState } from '../../src/sim';
import type { Cask } from '../../src/sim/types';

const XR = process.env.XR === '1';
/** [PM 2026-11-25] X0-R 통 종류 — 기본 버번 배럴 · oloroso_butt = 채웠다 뺀 셰리 벗 */
const XR_CASK = (process.env.XR_CASK ?? 'ex_bourbon_barrel') as 'ex_bourbon_barrel' | 'oloroso_butt';
const BUTT_N = Number(process.env.XR_BUTT_N ?? 3);
const buttFill = new Map<number, Set<string>>(); // seed → 첫 채움을 기다리는 새 벗(XR_CASK=oloroso_butt)
const AT = Number(process.env.XR_AT ?? (XR_CASK === 'oloroso_butt' ? 6 : 3));
// [결정 #547] 기본 6 = R0([결정 #542]) 전 판정 봇이 XR_AT 전에 넣은 첫 채움 버번 전부(동결 · #539 p2 raw 1040/1040이 6통).
// R0 뒤에는 자동 통입이 2개월 차 원액까지 XR_AT 전에 넣어 「전부」가 8통이 된다 — 사람은 겪지 않는 판정 봇 도구 몫이라 6으로 묶는다(BAL s543 §6.8).
// 6통을 못 채운 판은 #G `xr.short`(실제 통 수)로 표시한다 — 채운 판에는 키가 없어 `XR_N=6` 환경 변수 판과 바이트가 같다. 옛 기본(전부 · 표시 없음 · 옛 raw와 바이트 같음)은 XR_N=99
const N = Number(process.env.XR_N ?? 6);
/** 승리 출시 전 예비 통 샘플 달 · 뺄 차이(아는 품질이 가장 좋은 통보다 이만큼 낮으면 예비에서 뺀다) */
const PICK = Number(process.env.XR_PICK ?? 138);
const DROP = Number(process.env.XR_DROP ?? 15); // 샘플 잡음(±7 ~ 20)이 커서 작게 잡으면 깨끗한 통까지 뺀다
/** [결정 #407] 첫 적격 통 달부터 승리 출시를 미룰 개월(0 = 미루지 않음 — 끼움 자리를 걸지 않아 바이트 동일) */
const DELAY = Number(process.env.XR_DELAY ?? 0);
/** [결정 #408] 'refill' = XR_AT에 채웠다 빼기(앞 측정) · 'buy' = 판 처음 리필 통을 산다(N1) */
const MODE = process.env.XR_MODE === 'buy' ? 'buy' : 'refill';
const BUY_N = Number(process.env.XR_BUY_N ?? 6);
/** 승리 출시 시점 — 'first' = 적격 통이 생긴 첫 달(P8) · 'best' = 아는 품질이 가장 좋은 예비 통이 적격일 때 */
const LAUNCH = process.env.XR_LAUNCH === 'best' ? 'best' : 'first';
/** [결정 #412] 맡길 일(디스틸러) — 없으면 맡기지 않는다 */
const STAFF_TASK = process.env.XR_STAFF as 'aging_check' | undefined;
/** [결정 #418] 증류기 형태 프리셋 · 셰리 벗 수 */
const STILL_PRESET = process.env.XR_STILL ? STILL_SHAPE_PRESETS.find((x) => x.id === process.env.XR_STILL) : undefined;
if (process.env.XR_STILL && !STILL_PRESET) throw new Error(`XR_STILL 프리셋 없음: ${process.env.XR_STILL}`);
/** XR_SHAPE='{"condenser":"shell"}' — 프리셋 위에 부품 하나를 바꿔 원인을 가른다(측정 전용) */
const SHAPE_OVERRIDE = process.env.XR_SHAPE ? (JSON.parse(process.env.XR_SHAPE) as Record<string, string>) : {};
const SHERRY_N = Number(process.env.XR_SHERRY ?? 0);
const SHERRY_AT = 180;
const REBOTTLE = process.env.XR_REBOTTLE === '1';
/** XR_REBOTTLE_OAK=180 — 다시 병입할 통의 목재 개월 하한(15년 길: 승리 뒤 그 통을 15년까지 두었다 낸다). 기본 0 = 승리 다음 달 */
const REBOTTLE_OAK = Number(process.env.XR_REBOTTLE_OAK ?? 0);
const rebottled = new Map<number, number>(); // seed → 다시 병입한 달
const sherry = new Map<number, { set: Set<string>; launched?: number }>();

type Verdict = { month: number; nw: number; q?: number; aw: number; grade?: string; sTarget?: number; fe?: number };
interface Run { sherry?: { casks: string[]; launch?: number; q?: number; cost?: number }; best?: { grade?: string; month: number; q?: number; nw?: number; aw?: number; age?: number; oak?: number }; pol: string; seed: number; target: number; v?: Verdict; retail: number; retailAtVerdict?: number; nwEnd: number; months: number; equip?: [string, number, number][]; status?: string; endMonth?: number; xr?: { mode?: string; buyCost?: number; casks: string[]; lostL: number; activity: number[]; short?: number; bestOpen?: number; usedAtWin?: number; untagged?: string[]; sampled?: [string, number][]; autoOff?: string[] } }
const runs = new Map<string, Run>();
const refill = new Map<number, Set<string>>(); // seed → 2차 채움 예비 통
const buyArrive = new Map<number, number>(); // seed → 리필 통 도착 달(buy)
const bestOpen = new Map<number, number>(); // seed → best 문이 처음 열린 달

/** XR_AT 전에 통입한 첫 채움 버번 배럴 — 통입 이른 순 · id 순 */
const firstFillBourbon = (s: GameState): Cask[] => s.inventory.casks
  .filter((c) => c.contents && !c.owner && c.typeId === XR_CASK && (XR_CASK === 'ex_bourbon_barrel' || !!buttFill.get(s.seed)?.has(c.id)) && c.contents.kind === 'malt' && c.activity >= 0.99 && (c.filledMonth ?? s.month) < s.month)
  .sort((a, b) => (a.filledMonth ?? 0) - (b.filledMonth ?? 0) || a.id.localeCompare(b.id));

function prepareRefill(s: GameState, r: Run): GameState {
  const picks = firstFillBourbon(s).slice(0, N);
  let lost = 0;
  const done: string[] = [];
  for (const c of picks) {
    const before = c.contents!.volumeL;
    const u = applyAction(s, { type: 'unfillCask', caskId: c.id });
    if (u.error) continue;
    s = u.state;
    const lot = s.inventory.lots.at(-1)!; // unfillCask가 탱크에 새 로트를 넣는다
    lost += before - lot.volumeL;
    const f = applyAction(s, { type: 'fillCasks', lotId: lot.id, caskIds: [c.id], entryAbv: lot.abv });
    if (f.error) continue;
    s = f.state;
    done.push(c.id);
  }
  if (done.length) { const t = applyAction(s, { type: 'tagCasks', caskIds: done, add: [FLAGSHIP_RESERVE_TAG] }); if (!t.error) s = t.state; }
  refill.set(s.seed, new Set(done));
  r.xr = { casks: done, lostL: Math.round(lost * 10) / 10, activity: done.map((id) => Math.round((s.inventory.casks.find((c) => c.id === id)?.activity ?? 0) * 100) / 100), ...(N < 99 && done.length < N ? { short: done.length } : {}) };
  return s;
}

/** 승리 출시 전(PICK개월째) 2차 채움 예비 통을 샘플로 맛본다(`sampleCask` — 사람이 쓸 수 있는 행동) → 아는 품질이 가장 좋은 통보다 DROP 넘게 낮은 통은 예비에서 뺀다 */
function pickBySample(s: GameState, r: Run): GameState {
  const ids = [...(refill.get(s.seed) ?? [])].filter((id) => s.inventory.casks.find((c) => c.id === id)?.contents);
  if (!ids.length) return s;
  const a = applyAction(s, { type: 'sampleCask', caskIds: ids });
  if (!a.error) s = a.state;
  const known = knownReads(s);
  const est = ids.map((id) => [id, known.get(id)?.estQuality] as const).filter((x): x is readonly [string, number] => x[1] != null);
  const best = Math.max(...est.map((x) => x[1]));
  const drop = est.filter((x) => x[1] < best - DROP).map((x) => x[0]);
  if (r.xr) r.xr.sampled = est.map(([id, q]) => [id, Math.round(q * 10) / 10]);
  // 게임 자동 예비(목재 긴 순)가 빈자리에 첫 채움 통을 채운다 → 승리 출시가 첫 채움 통을 섞는다. 사람처럼 그 자동 예비를 뗀다(떼면 reserveOptOut — 다시 붙지 않는다)
  const set = refill.get(s.seed)!;
  const autoFirst = [...reserveCaskIds(s)].filter((id) => !set.has(id));
  const off = [...drop, ...autoFirst];
  if (!off.length) return s;
  const t = applyAction(s, { type: 'tagCasks', caskIds: off, remove: [FLAGSHIP_RESERVE_TAG] });
  if (r.xr) { r.xr.untagged = [...(r.xr.untagged ?? []), ...drop]; r.xr.autoOff = autoFirst; }
  return t.error ? s : t.state;
}

/** [결정 #408] 판 처음 리필 통 주문 — 사람이 쓸 수 있는 행동(`buyCasks` refill) */
function orderRefill(s: GameState, r: Run): GameState {
  const cash = s.finance.cash;
  const a = applyAction(s, { type: 'buyCasks', caskType: 'ex_bourbon_barrel', qty: BUY_N, refill: true });
  if (a.error) { r.xr = { mode: 'buy', casks: [], lostL: 0, activity: [] }; return s; }
  buyArrive.set(s.seed, a.state.inventory.caskOrders.at(-1)!.arriveMonth);
  refill.set(s.seed, new Set());
  r.xr = { mode: 'buy', buyCost: cash - a.state.finance.cash, casks: [], lostL: 0, activity: [] };
  return a.state;
}

/** 도착한 리필 통(빈 · 1회 사용 · 활성도 < 1)에 탱크의 몰트 원액을 먼저 넣고 예비 꼬리표 — 도착 달부터 다 찰 때까지 */
function fillBought(s: GameState, r: Run): GameState {
  const at = buyArrive.get(s.seed);
  if (at == null || s.month < at) return s;
  const set = refill.get(s.seed)!;
  // 도착은 arriveMonth 달 결산(phasePrepare)이라 그다음 달 상태에 보인다 — 아직 다 못 잡았으면 빈 1회 사용 버번 통(이 무렵엔 리필 통뿐)을 BUY_N개까지 잡는다
  if (set.size < BUY_N) for (const c of s.inventory.casks) if (set.size < BUY_N && !set.has(c.id) && !c.contents && c.fills === 1 && c.activity < 0.99 && c.typeId === 'ex_bourbon_barrel') set.add(c.id);
  if (!set.size) return s;
  const empty = () => s.inventory.casks.filter((c) => set.has(c.id) && !c.contents && !c.contaminationKnown).map((c) => c.id);
  const done: string[] = [];
  for (const lot of s.inventory.lots.filter((l) => l.kind === 'malt')) {
    const ids = empty();
    if (!ids.length) break;
    const f = applyAction(s, { type: 'fillCasks', lotId: lot.id, caskIds: ids, entryAbv: 0.635 });
    if (f.error) continue;
    done.push(...ids.filter((id) => f.state.inventory.casks.find((c) => c.id === id)?.contents));
    s = f.state;
  }
  if (done.length) {
    const t = applyAction(s, { type: 'tagCasks', caskIds: done, add: [FLAGSHIP_RESERVE_TAG] });
    if (!t.error) s = t.state;
    if (r.xr) { r.xr.casks.push(...done); r.xr.activity.push(...done.map((id) => Math.round((s.inventory.casks.find((c) => c.id === id)?.activity ?? 0) * 100) / 100)); }
  }
  if (set.size >= BUY_N && !empty().length) buyArrive.delete(s.seed); // 다 찼다 — 더 보지 않는다
  return s;
}

/** XR_LAUNCH=best — 아는 품질이 가장 좋은 예비 2차 채움 통(샘플 값, 없으면 목재 긴 통)이 적격인가. 예비 통이 없으면 true */
function bestReady(s: GameState): boolean {
  const set = refill.get(s.seed);
  const tagged = set ? s.inventory.casks.filter((c) => set.has(c.id) && c.contents && (c.contents.tagIds ?? []).includes(FLAGSHIP_RESERVE_TAG)) : [];
  if (!tagged.length) return !buyArrive.has(s.seed); // 산 통이 아직 안 찼으면 닫고, 예비가 아예 없으면 연다
  const known = knownReads(s);
  const best = [...tagged].sort((a, b) => (known.get(b.id)?.estQuality ?? -1) - (known.get(a.id)?.estQuality ?? -1) || b.contents!.oakMonths - a.contents!.oakMonths || a.id.localeCompare(b.id))[0]!;
  return caskEligibility(s, best).eligible;
}

function launchOk(s: GameState): boolean {
  if (LAUNCH === 'first') return s.progress.firstEligibleMonth != null && s.month - s.progress.firstEligibleMonth >= DELAY + 1;
  // 적격 통이 하나도 없으면 열지 않는다(문은 0개월째부터 매달 물어진다 — 예비가 생기기 전에 「예비 없음 → 연다」로 잘못 열리지 않게)
  if (!bestOpen.has(s.seed)) { if (!s.inventory.casks.some((c) => caskEligibility(s, c).eligible) || !bestReady(s)) return false; bestOpen.set(s.seed, s.month); }
  return s.month - bestOpen.get(s.seed)! >= DELAY;
}

/** 판 처음: 증류기 형태 · 셰리 벗 주문 · (buy) 리필 통 주문 */
function onCreate(s: GameState, r: Run): GameState {
  if (STILL_PRESET) for (const e of s.production.equipment) if ((EQUIPMENT as Record<string, { kind?: string }>)[e.catalogId]?.kind === 'still') e.stillShape = { ...STILL_PRESET.shape, ...SHAPE_OVERRIDE };
  if (SHERRY_N > 0) {
    const cash = s.finance.cash;
    const a = applyAction(s, { type: 'buyCasks', caskType: 'oloroso_butt', qty: SHERRY_N });
    if (!a.error) { s = a.state; sherry.set(s.seed, { set: new Set() }); r.sherry = { casks: [], cost: cash - s.finance.cash }; }
  }
  if (XR && MODE === 'buy') s = orderRefill(s, r);
  if (XR && MODE === 'refill' && XR_CASK === 'oloroso_butt') {
    const a = applyAction(s, { type: 'buyCasks', caskType: 'oloroso_butt', qty: BUTT_N });
    if (!a.error) { s = a.state; buttFill.set(s.seed, new Set()); }
  }
  return s;
}

/** XR_CASK=oloroso_butt: 도착한 새 벗(빈 · 0회 사용)에 몰트 로트를 먼저 넣는다(@hook:fill-lot) — XR_AT 전까지 */
function fillButt(s: GameState, lot: { id: string }): GameState | undefined {
  const set = buttFill.get(s.seed);
  if (!set || s.month >= AT) return undefined;
  for (const c of s.inventory.casks) if (set.size < BUTT_N && !set.has(c.id) && !c.contents && c.typeId === 'oloroso_butt' && c.fills === 0) set.add(c.id);
  const ids = s.inventory.casks.filter((c) => set.has(c.id) && !c.contents && !c.contaminationKnown).map((c) => c.id);
  if (!ids.length) return undefined;
  const f = applyAction(s, { type: 'fillCasks', lotId: lot.id, caskIds: ids, entryAbv: 0.635 });
  return f.error ? undefined : f.state;
}

/** P8 몰트 로트 통입 대신(@hook:fill-lot): 도착한 새 셰리 벗(빈 · 0회 사용)이 남아 있으면 이 로트를 먼저 넣는다. 다 찼으면 P8 그대로 */
function fillSherry(s: GameState, lot: { id: string }, r: Run): GameState | undefined {
  const sh = sherry.get(s.seed);
  if (!sh || sh.launched != null) return undefined;
  for (const c of s.inventory.casks) if (sh.set.size < SHERRY_N && !sh.set.has(c.id) && !c.contents && c.typeId === 'oloroso_butt' && c.fills === 0) sh.set.add(c.id);
  const ids = s.inventory.casks.filter((c) => sh.set.has(c.id) && !c.contents && !c.contaminationKnown).map((c) => c.id);
  if (!ids.length) return undefined;
  const f = applyAction(s, { type: 'fillCasks', lotId: lot.id, caskIds: ids, entryAbv: 0.635 });
  if (f.error) return undefined;
  if (r.sherry) r.sherry.casks = [...sh.set].filter((id) => f.state.inventory.casks.find((c) => c.id === id)?.contents);
  return f.state;
}

/** 모든 셰리 벗이 목재 180개월 → 「셰리 15년」 한 번에 병입(P8 bottleAs — 가격 · 납품 처리 그대로) */
function launchSherry(s: GameState, p: unknown, r: Run, api: { bottleAs: (s: GameState, p: any, comps: { source: 'lot' | 'cask'; id: string; liters: number }[], base: { name: string; targetAbv: number; bottleMl: number; chillFilter: boolean; packagingId: string }, cat: 'whisky') => GameState }): GameState {
  const sh = sherry.get(s.seed);
  if (!sh || sh.launched != null) return s;
  const all = s.inventory.casks.filter((c) => sh.set.has(c.id) && c.contents);
  if (!all.length || all.some((c) => c.contents!.oakMonths < SHERRY_AT)) return s;
  const casks = all.filter((c) => !c.contaminationKnown); // 사람과 같은 정보: 아는 오염(곰팡이 · TCA) 벗은 블렌드에서 뺀다(모르는 오염은 모른다)
  if (!casks.length) { sh.launched = -1; if (r.sherry) (r.sherry as Record<string, unknown>).allSpoiled = true; return s; }
  const before = s;
  s = api.bottleAs(s, p, casks.map((c) => ({ source: 'cask' as const, id: c.id, liters: c.contents!.volumeL })), { name: '셰리 15년', targetAbv: 0.46, bottleMl: 700, chillFilter: false, packagingId: 'standard' }, 'whisky');
  if (s !== before) { sh.launched = s.month; if (r.sherry) { r.sherry.launch = s.month; (r.sherry as Record<string, unknown>).used = casks.length; const x = [...s.commerce.products].reverse().find((y) => y.name.startsWith('셰리 15년')); r.sherry.q = x?.quality; (r.sherry as Record<string, unknown>).name = x?.name; } }
  return s;
}

/** XR_REBOTTLE: 승리 뒤 남은 2차 채움 예비 통 하나(아는 품질 최고 · 적격 · 아는 오염 없음)를 새 제품으로 */
function rebottle(s: GameState, p: unknown, r: Run, api: { bottleAs: (s: GameState, p: any, comps: { source: 'lot' | 'cask'; id: string; liters: number }[], base: { name: string; targetAbv: number; bottleMl: number; chillFilter: boolean; packagingId: string }, cat: 'whisky') => GameState }): GameState {
  const set = refill.get(s.seed);
  if (!set) { rebottled.set(s.seed, -1); return s; }
  const known = knownReads(s);
  const cands = s.inventory.casks.filter((c) => set.has(c.id) && c.contents && !c.contaminationKnown && caskEligibility(s, c).eligible && c.contents.oakMonths >= REBOTTLE_OAK)
    .sort((a, b) => (known.get(b.id)?.estQuality ?? 0) - (known.get(a.id)?.estQuality ?? 0) || b.contents!.oakMonths - a.contents!.oakMonths);
  const c = cands[0];
  if (!c) { if (!REBOTTLE_OAK || !s.inventory.casks.some((x) => set.has(x.id) && x.contents)) rebottled.set(s.seed, -1); return s; } // 15년 길은 통이 그 나이가 될 때까지 기다린다
  const before = s;
  s = api.bottleAs(s, p, [{ source: 'cask', id: c.id, liters: c.contents!.volumeL }], { name: '리필 12년 B', targetAbv: 0.46, bottleMl: 700, chillFilter: false, packagingId: 'standard' }, 'whisky');
  rebottled.set(s.seed, s !== before ? s.month : -1);
  if (s !== before) (r as Run & { rebottle?: unknown }).rebottle = { month: s.month, cask: c.id, est: known.get(c.id)?.estQuality, q: [...s.commerce.products].reverse().find((x) => x.name.startsWith('리필 12년 B'))?.quality };
  return s;
}

const runOf = (s: GameState, p: { name: string }, seed: number): Run => {
  const pol = p.name.split(' ')[0]!;
  const k = `${pol}:${seed}`;
  const r = runs.get(k) ?? { pol, seed, target: (s.scenario?.equity ?? 0) * (s.scenario?.goal.netWorthMultiple ?? 0), retail: 0, nwEnd: 0, months: 0 };
  runs.set(k, r);
  return r;
};

const PRICES = process.env.XR_PRICES === '1';
// XR_GUIDE=1 — 정책 D 측정(R7 뒤 · PM 2026-12-07): 「길잡이(D 목표 값 `drainTarget`)가 지금 값의 절반 이하로 떨어진 달」부터 D가 실제 값을 얼마나 내렸나.
//   D는 한 달에 기준가 배수 ±0.1씩만 움직인다(`POLICY_GUARD.drain`) — 길잡이가 되돌아오기 전에 실제 값이 닿은 바닥을 잰다(MKT 11차 72 「더 퍼스트」 길잡이 20,100원 · 실제 최저 31,700원 = −21%의 40시드 꼴).
//   구간 = 길잡이 ≤ 지금 값 × 0.5인 달에 열고, 길잡이 ≥ 지금 값 × 0.9가 되거나 재고가 0이 되거나 24달이 지나면 닫는다. #G `guide` = { pm: D 제품-달 수, ep: [[실제 최저/시작 값 − 1, 길잡이 최저/시작 값 − 1, 달 수], …] }
const GUIDE = process.env.XR_GUIDE === '1';
// XR_BREAKDOWN=off|rush|log — [결정 #477] 증류기 고장 피해 크기(단계 T 측정 항목 · mgt-stage-t.md 「단계 T 준비」 5절). 게임 규칙은 그대로 · 측정 갈래만:
//   off  = 판 시작에 `event:still_breakdown`을 잠근다(시나리오 이벤트 잠금 키 — 고장만 없는 짝 갈래). 폭설 · 지진의 1개월 멈춤은 그대로
//   rush = 고장이 나면 다음 달 결산 전에 「긴급 수리」(3,000만 · 멈춤 없음)를 고른다(사람이 할 수 있는 행동 `resolveEvent` — 봇 기본은 일반 수리 500만 + 2개월 멈춤)
//   log  = 아무것도 바꾸지 않고 기록만
//   #G `bd` = { n: 고장 횟수, rush: 긴급 수리 고른 횟수, down: 「증류기가 준비되지 않아 생산 중단」 메모가 있던 달 수 }
const BREAKDOWN = process.env.XR_BREAKDOWN ?? null;
// XR_AR=1 — [단계 T 차례 3 · BAL · PROD T-PROD-1 · T-PROD-4] 자동 납품 기록(읽기만 — 상태 · 난수 불변). `AUTORESTOCK=1`과 함께 쓴다.
//   #G `ar` = { none: 자동 납품 제품 하나라도 「쓸 원액이 없어 못 채움」이던 달 수(게임 `autoRestockStarvedMonths` > 0 — 결산 메모 · #243 알림과 같은 근거),
//              months: 자동 납품 켠 제품이 하나라도 있던 달 수(분모), maxMonths: [재고 ÷ 최근 3개월 평균 판매의 판 중 최댓값, 제품 id, 달] — 3개월 판매 0이면 그 달은 건너뜀,
//              maxPace: [재고 ÷ 게임 판매 속도(`productMonthlyPace` — 자동 납품이 목표 개월분을 셀 때 쓰는 값)의 최댓값, 제품 id, 달] — 거의 안 팔리는 제품에서 maxMonths가 부풀 때 비교용,
//              over12: 자동 납품 제품 하나라도 재고가 최근 3개월 평균 판매의 12개월치를 넘던 달 수(T-PROD-4 — 3개월 판매 0인 제품은 그 달 빼고 센다),
//              byProd: { 제품 id: [자동 납품 켠 달, 못 채운 달] } }
const AR_LOG = process.env.XR_AR === '1'; // AUTORESTOCK=1 없이 XR_HUMANSET과도 쓴다(읽기만 — 자동 납품 켠 제품이 있는 달만 센다)
// XR_HUMANSET=<달> — [BAL #539 재측정 · #1850 §2 · MGT 2026-12-17] 그 달부터 「사람 설정」: mvp-human `HUMANSET`(손 통입 멈춤 · 통 사기 유지 · 자동 통입 {} · 자동 납품 지원하는 모든 범주 ·
//   그 범주 봇 손 병입 멈춤)을 켠다. 개월분 XR_HUMANSET_MONTHS(→ HUMANSET_MONTHS, 기본 2). 없으면 지금 그대로(바이트 같음)
if (process.env.XR_HUMANSET) { process.env.HUMANSET = process.env.XR_HUMANSET; if (process.env.XR_HUMANSET_MONTHS) process.env.HUMANSET_MONTHS = process.env.XR_HUMANSET_MONTHS; if (process.env.XR_HUMANSET_AF) process.env.HUMANSET_AF = process.env.XR_HUMANSET_AF; }
//   XR_HUMANSET_AF=0(→ HUMANSET_AF) — (b′) 자동 통입만 켜지 않는 사람(나머지는 같음). 기본 1
if (process.env.XR_HUMANSET_AF && !process.env.XR_HUMANSET) throw new Error('XR_HUMANSET_AF는 XR_HUMANSET과 함께만 쓴다');
// XR_CASKAGE=1 — [BAL #539 · #1850 §3] 숙성 통 나이 기록(읽기만 — 상태 · 난수 불변 · 끄면 바이트 같음). 통 = 자기 나무 통(owner 없음 · 옹기 아님) · 내용물 몰트 · 그레인 · 나이 = 달 − filledMonth.
//   #G `ca` = { at: { 달: [2 ~ 4년(24 ≤ 나이 < 48), 1 ~ 4년(12 ≤ 나이 < 48), 숙성 통 전체, 2 ~ 4년 몰트만] } — 60 · 84 · 108 · 120 · 144개월과 판정 달(결산 뒤),
//              min24: [85 ~ 150개월 2 ~ 4년 최솟값, 그 달] · zero14: 25 ~ 150개월에서 1 ~ 4년 통이 0인 달 수 ·
//              cash: { 12 · 24 · 36 · 60 · 84: 결산 뒤 현금 } · cashMin: [1 ~ 84개월 최저 현금, 그 달] · loanMax: 1 ~ 84개월 대출 잔액 최댓값 · v: 판정 달 }
const CA_LOG = process.env.XR_CASKAGE === '1';
const CA_MONTHS = [60, 84, 108, 120, 144];
function caskAges(s: GameState): [number, number, number, number] {
  let a24 = 0, a14 = 0, all = 0, m24 = 0;
  for (const c of s.inventory.casks) {
    if (c.owner || !c.contents || (c.contents.kind !== 'malt' && c.contents.kind !== 'grain') || (CASKS[c.typeId]?.material ?? 'wood') !== 'wood') continue;
    const age = s.month - (c.filledMonth ?? s.month);
    all += 1;
    if (age >= 12 && age < 48) a14 += 1;
    if (age >= 24 && age < 48) { a24 += 1; if (c.contents.kind === 'malt') m24 += 1; }
  }
  return [a24, a14, all, m24];
}
// XR_RD=1 — [PM 2026-12-08 자동 납품 원인 가르기] 대형 유통(소매) 납품 기록(읽기만 — 상태 · 난수 불변). 자동 납품과 무관하게 켤 수 있다(끈 판 대조용).
//   #G `rd` = { offers: 본 제안 수(서로 다른 id) · contracts: 맺은 계약 수(서로 다른 id) · cMonths: 계약이 걸려 있던 계약·달 수(결산 뒤 남은 계약으로 센다 — 만료 · 파기된 계약의 마지막 달은 빠져 계약 수만큼 적게 셀 수 있다) · delivered: 납품한 병(판매 사건 channel 'retail_deal') ·
//              short: 납품 부족 병(결산 메모 「납품 부족 n병」) · penalty: 위약금(원 · `expenses.penalty` — 소매 납품만이 아니라 원액 공급 계약(bulk.ts) · 위탁생산(production.ts) 위약금까지 모든 계약 합) · broken: 「계약 파기 — 누적 미납 과다」 수 · expired: 「계약 만료」 수 } — 모든 범주(봇은 위스키 말고는 거의 받지 않는다)
const RD_LOG = process.env.XR_RD === '1';
// XR_SOJU=1 — [BAL · MKT [제안 P-MKT-72] · PM 2026-12-08 대안 수입 갈래 D11F ~ D13F] 소주 · B2B 기록(읽기만 — 상태 · 난수 불변 · 끄면 바이트 같음).
//   #G `soju` = { y: { 연차(1 ~ 15): [소주 매출 원, 소주 병, 소주 생산 LPA, 탱크 소주 LPA 연간 증가분, B2B 현물 LPA, 몰트 생산 LPA, B2B 원가 원, 현물 매출 원, 소주 수요 병(판매 줄 demandBottles 합 — 판매 ≈ 수요면 수요에 막힘)] },
//                 stock: { 12 · 24 · 36 · 60개월 말: [소주 제품 병 재고, 탱크 소주 LPA] } }
//   - 소주 = 범주 soju_distilled(뉴메이크 · 가향 · B2B 현물 제외). 판매는 결산 `sales` productId → 제품(보관 제품 `productArchive` 포함)으로 범주를 찾는다
//   - 생산 LPA = 결산 `production` 레시피 kind(soju · malt) 합 · B2B = 봇 fill()의 현물 판매(mvp-human `__P8_B2B_LOG`) LPA · 원가(로트 costPerLPA) · 현물 매출 = `spotBulkRevenue`(봇은 통 경매를 안 한다)
//   - 연차 B2B 실현 몫 = B2B LPA ÷ 몰트 생산 LPA · 현물 단가 ÷ 원가 = 현물 매출 ÷ B2B 원가(읽는 쪽이 셈)
const SOJU_LOG = process.env.XR_SOJU === '1';
const b2bBuf = { lpa: 0, cost: 0 };
if (SOJU_LOG) (globalThis as Record<string, unknown>).__P8_B2B_LOG = (_m: number, lpa: number, cost: number) => { b2bBuf.lpa += lpa; b2bBuf.cost += cost; };
const sojuPrevTank = new Map<string, number>();
// XR_SUP=1 — [PM · PROD 2026-12-08 소매 납품 부족 원인 가르기] 위스키 공급 흐름 기록(읽기만 — 상태 · 난수 불변). 자동 납품과 무관하게 켤 수 있다(끔 대 켬 대조).
//   #G `sup` = { end: [달마다 월말(국내 판매 뒤) 납품 가능 위스키 병 재고(`retailDrawEligible`)] · bot: [달마다 그달 병입 병(자동 + 손 — 위스키 제품마다 재고 + 누적 판매의 늘어난 양)] ·
//                need: [달마다 걸린 위스키 납품 약정 병] · lpa: [병입에 쓰인 통 LPA 합, LPA × 목재 개월 합](월초 · 월말 통 비교 — 원액이 5% 넘게 준 몰트 · 그레인 통만, 12개월째부터) ·
//                pen: [[위약금 달, 그달 3년 하한(36개월)에 새로 닿은 자사 몰트 통 LPA ÷ 약정 LPA(700ml · 40% = 병당 0.28 LPA 가정)]] }
const SUP_LOG = process.env.XR_SUP === '1';
const supPrev = new Map<string, { casks: Map<string, [number, number]>; prod: Map<string, number> }>();
const rdSeen = new Map<string, { o: Set<string>; c: Set<string> }>();
// XR_DISASTER=1 — [단계 T 차례 2 · BAL 꼬리 위험] 재해(`category:'disaster'`)마다 #G `dis` = { 이벤트 id: [일어남, 막음(방재 설비), 잃은 원액 LPA, 잃은 통, 그중 12년 승리 적격형 통(목재 말고 적격), 현금 손실(원)] }.
//   읽기만 한다(상태 · 난수 불변): 결산 `events`(제목) · `lossEvents` 'incident'(LPA) · 소식 로그 글(「덕분에 피해가 없었습니다」 · 「현금 −n원」) · 달 앞뒤 통 id 차이.
//   한 달에 재해가 둘 이상이면 LPA · 통은 첫 재해에 붙이고 `dis._multi`에 그 달 수를 센다. 통 차이는 통 판매가 없는 봇 전제(X0 계열은 통을 팔지 않는다)
const DISASTER = process.env.XR_DISASTER === '1';
const DIS_BY_TITLE = new Map(EVENTS.filter((e) => e.category === 'disaster').map((e) => [e.title, e.id]));
const disSnap = new Map<object, { month: number; ids: Set<string>; elig: Set<string> }>();
const guideBook = new Map<number, Map<string, { ref: number; minA: number; minG: number; months: number }>>();
// XR_RESERVE=1 — [결정 #444] ③ P-ARCH-96 측정(2026-12-04): 자동 「플래그십 예비」 구성(tags.ts reserveCaskIds)을 첫 적격 달과 승리 직전 달에 #G 줄에 더한다 —
// 통마다 [id, 통 종류, 채움 횟수, 목재 개월, 12년 탄닌 감점(tanninOutlook)]. 꺼 두면 출력은 바이트 동일
// XR_HOLD=1 — 「쟁였다 풀기」 갈래(PROCESS §2.1 · MGT B-1, 11차 163개월 사람 판 근거 `docs/playtest/11/mgt.md` 163개월 0절 2): 사람은 8 ~ 10년 차에 위스키를 덜 팔고
//   11년 차부터 5 ~ 9년 통을 값 높은 새 제품으로 풀었다(11 ~ 13년 차 흉내 봇 대비 +19.6억). X0는 「어린 통부터」 다 써서 120개월에 5년 넘은 통이 거의 없다 — 그래서 몫을 정해 쟁인다:
//   ① XR_HOLD_FROM(기본 60)개월부터, 목재 XR_HOLD_MIN(기본 36)개월↑ 몰트 통 가운데 XR_HOLD_SHARE(기본 0.3 — 통 id · 채운 달로 정해지는 고정 몫)를 일반 병입(3년 계열)에서 빼 둔다
//   ② XR_HOLD_RELEASE(기본 120)개월부터 쟁인 통 가운데 목재 60개월↑를 달마다 XR_HOLD_N(기본 2)통까지 「싱글 몰트 5년 · 8년 · 10년」 계열(프리미엄 병 · 46%)로 병입한다
//   (그 계열 재고가 XR_HOLD_STOCK(기본 400)병 밑일 때) ③ 그 계열 가격은 사람 판 손 가격표(XR_HOLD_PRICE=H 기본 — 5년 17만 · 8년 25만 · 10년 35만 원, A|B|D면 3정책 엔진). 게임 예비 · 보호 통과 X0-R 2차 채움 통은 쟁이지도 풀지도 않는다.
//   꺼 두면 출력은 바이트 동일. #G 줄에 `hold`(풀기 첫 달 쟁여 둔 통 수 · 병입 통 · 병 수)를 더한다
const HOLD = process.env.XR_HOLD === '1';
const HOLD_FROM = Number(process.env.XR_HOLD_FROM ?? 60), HOLD_RELEASE = Number(process.env.XR_HOLD_RELEASE ?? 120), HOLD_MIN = Number(process.env.XR_HOLD_MIN ?? 36);
const HOLD_SHARE = Number(process.env.XR_HOLD_SHARE ?? 0.3), HOLD_N = Number(process.env.XR_HOLD_N ?? 2), HOLD_STOCK = Number(process.env.XR_HOLD_STOCK ?? 400);
/** 풀기 계열 가격 — 'H'(기본) = 사람 판 손 가격표(10차 「싱글몰트 5년」 17만 · 11차 5 ~ 9년 제품 25만 ~ 35만 원)로 고정 · A | B | D = 3정책 엔진에 맡김 */
const HOLD_PRICE = (process.env.XR_HOLD_PRICE ?? 'H') as 'H' | 'A' | 'B' | 'D';
const HOLD_MODE = ({ A: 'turnover', B: 'profit', D: 'drain' } as const);
const HOLD_HAND: Record<string, number> = { '5': 170_000, '8': 250_000, '10': 350_000 };
const HOLD_LINE = (oak: number) => `싱글 몰트 ${oak >= 120 ? 10 : oak >= 96 ? 8 : 5}년`;
const isHoldLine = (name: string) => /^싱글 몰트 (5|8|10)년/.test(name);
/** 통 id · 채운 달로 정해지는 0 ~ 1 값 — 난수를 쓰지 않는다(판 난수 흐름 불변) */
const holdRank = (c: Cask) => { let h = 2166136261; for (const ch of `${c.id}:${c.contents?.id ?? ''}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
const inHoldSet = (c: Cask) => c.contents?.kind === 'malt' && holdRank(c) < HOLD_SHARE;
/** 쟁이는 통인가 — 일반 병입에서 뺀다(풀기는 beforeWhiskyBottle이 따로 한다) */
const heldCask = (s: GameState, c: Cask) => HOLD && s.month >= HOLD_FROM && inHoldSet(c) && (c.contents?.oakMonths ?? 0) >= HOLD_MIN;
// ── [결정 #463] R1 · R2 측정(stage1-backlog.md 2절 · 2026-12-07) — 규칙을 넣기 전에 봇 판에서 「열렸다면」을 흉내 낸다(게임 코드 불변 · 꺼 두면 출력 바이트 동일) ──
// XR_VIP=<달>      그 달에 VIP 라운지 잠금(`facility:visitor_vip` — 지금 단계 y10 = 108개월)을 풀고, 현금이 값 + 고정비 6개월치를 넘는 첫 달에 산다(X0는 원래 VIP를 사지 않는다)
// XR_STILL2=<달>   그 달에 단식 증류기 잠금(`facility:pot_onion_1000` — MVP 내내 잠김)을 풀고, 같은 현금 조건(증류기 + 발효조 2기 값)으로 증류기 1기를 산다.
//                  레시피는 증류기에 묶여 있다(`Recipe.stillId`) — 새 증류기가 가동되는 달에 켜진 레시피를 새 증류기 것으로 하나씩 베껴(`saveRecipe` — 사람이 레시피 화면에서 하는 일) 지시를 두 대에 나눈다
//                  XR_STILL2=win이면 달 대신 12년 승리 뒤에 연다(대안 (다) — 등급이 정해진 뒤라 S를 건드리지 않는다)
// XR_ORDERS=<달>:<몰트 배치>:<소주 배치>   그 달부터 생산 지시 합계를 바꾼다(X0 기본 = 몰트 4 · 소주 1 = 월 9회 가동 — 증류기 1대 한도 20회 · 디스틸러 1명 한도 20 + 공정/5회).
//                  증류기를 샀으면 가동되는 달부터. 지시를 바꾼 달 발효조가 모자라면(`orderPlan` 「발효조 부족」) 스테인리스 2,000L를 모자라지 않을 때까지 산다(최대 12기)
// XR_ORDERS0=<달>:<몰트>:<소주>  XR_STILL2와 함께 — 새 증류기가 오기 전, 있는 1대의 지시부터 올린다(「1대를 먼저 채우고 2기를 산다」)
// XR_RACK=<달>     그 달부터 숙성고 칸이 모자라면(빈 칸 < 20) 랙 숙성고(+100통)를 산다 — 증산 갈래가 통을 못 채워 막히지 않게
// #G `r1` = { vip · still · orders(달) · racks · ferms(산 수) · plan: [지시 가동 수, 되는 가동 수, 막힌 까닭…](지시를 바꾼 달 · 설비가 다 들어온 것으로 본 값) · planEnd(판 끝 달 실제) }
const R_VIP = process.env.XR_VIP ? Number(process.env.XR_VIP) : null;
/** XR_STILL2=win — 「12년 승리 뒤에만 연다」(mgt-r1r2.md 5절 대안 (다)): 달 대신 승리(`campaignWon`)한 다음 달부터 */
const R_STILL2_WIN = process.env.XR_STILL2 === 'win';
const R_STILL2 = process.env.XR_STILL2 ? (R_STILL2_WIN ? 0 : Number(process.env.XR_STILL2)) : null;
const R_ORDERS = process.env.XR_ORDERS ? process.env.XR_ORDERS.split(':').map(Number) as [number, number, number] : null;
const R_ORDERS0 = process.env.XR_ORDERS0 ? process.env.XR_ORDERS0.split(':').map(Number) as [number, number, number] : null;
const R_RACK = process.env.XR_RACK ? Number(process.env.XR_RACK) : null;
// XR_FACILITY=<달>[:<설비 id,…>]  [단계 T 차례 2 · BAL — 방재 설비 값(MGT-B-4)] 그 달부터 방재 설비를 산다(봇은 원래 하나도 사지 않는다 = 「없음」 갈래가 기본).
//                  id를 안 주면 이 입지에서 막을 재해가 있는 것만(`facilityRisks(s, id).some(here)` — KR 김포 = 침수 · 폭설 · 한파 · 곰팡이). 게임 잠금(사건 체계가 열리는 60개월)은 그대로 따르고,
//                  현금 조건은 XR_VIP와 같다(값 + 고정비 6개월치). 못 산 것은 다음 달에 다시 본다. #G `r1.fac` = { 설비 id: 산 달 }
const R_FAC_RAW = process.env.XR_FACILITY ? process.env.XR_FACILITY.split(':') : null;
const R_FAC = R_FAC_RAW ? Number(R_FAC_RAW[0]) : null;
const R_FAC_IDS = R_FAC_RAW?.[1] ? R_FAC_RAW[1].split(',').map((x) => x.trim()).filter(Boolean) : null;
if (R_FAC != null && !Number.isFinite(R_FAC)) throw new Error(`XR_FACILITY=${process.env.XR_FACILITY} — <달>[:<설비 id,…>]`);
/** 방재 설비 = 막는 재해(`defends`)가 있는 설비(농업경영체 등록처럼 kind만 facility인 것은 뺀다 — BAL 리뷰) */
const FACILITY_IDS = Object.values(EQUIPMENT as Record<string, { id: string; defends?: string[] }>).filter((e) => e.defends?.length).map((e) => e.id);
const R_ON = R_VIP != null || R_STILL2 != null || R_ORDERS != null || R_ORDERS0 != null || R_RACK != null || R_FAC != null;
// XR_YEARS=1 — 연차별 연말 순자산 · 제품 매출 · 병당 20만 원↑ 매출 · 관광을 #G 줄의 `years`에 더한다(쟁였다 풀기 대조용). 꺼 두면 출력은 바이트 동일
const YEARS = process.env.XR_YEARS === '1';
// XR_PROBE=1 — 사람 판을 대신하는 봇 지표(probe.ts — PROCESS §2.1 ③ · [결정 #458]): 새 결정 간격 · 쓸 곳 없는 현금 달 수 · 병목 · 이상 징후를 판마다 #G 줄의 `probe`에 더한다. 꺼 두면 출력은 바이트 동일
const PROBE_ON = process.env.XR_PROBE === '1';
const probes = new Map<object, Probe>(); // 판(Run)마다 하나
const RESERVE = process.env.XR_RESERVE === '1';
const reserveOf = (s: GameState) => [...reserveCaskIds(s)].map((id) => { const c = s.inventory.casks.find((x) => x.id === id)!; return [id, c.typeId, c.fills ?? 0, c.contents?.oakMonths ?? 0, tanninOutlook(s, c)?.penalty ?? null]; });
if (process.env.DRAIN_MAX && 'drainMax' in PRICE_POLICY) (PRICE_POLICY as unknown as Record<string, number>).drainMax = Number(process.env.DRAIN_MAX); // D 상한(MKT 물음 2026-11-28)
if (process.env.NEAR && 'profitNearShare' in PRICE_POLICY) (PRICE_POLICY as unknown as Record<string, number>).profitNearShare = Number(process.env.NEAR);
// DRAIN_MIN=<배수> ([결정 #498] 남은 원인 조사 · MKT 2026-12-09): `PRICE_POLICY.drainMin`(정책 D 바닥 · 기준가 배수 0.6)을 바꾼다 — 측정 도구, 규칙 · 수치 불변.
//   실제 바닥은 max(drainMin, 「병당 공헌 > 0」인 가장 낮은 배수)라 **올리는 쪽(0.8 · 1.0)만** 뜻이 있다(낮추면 공헌 바닥이 이겨 효과가 없을 수 있다). 없으면 지금 그대로
if (process.env.DRAIN_MIN != null) { const v = Number(process.env.DRAIN_MIN); if (!(v > 0 && v <= PRICE_POLICY.drainMax)) throw new Error(`DRAIN_MIN은 0 초과 · drainMax(${PRICE_POLICY.drainMax}) 이하 배수 — 받은 값 ${process.env.DRAIN_MIN}`); (PRICE_POLICY as unknown as Record<string, number>).drainMin = v; }
/** 판(시드)마다 제품별 지난 출고가 · 지난 방향 */
const lastPrice = new Map<number, Map<string, { price: number; dir: number }>>();
type R1 = { fac?: Record<string, number>; vip?: number; still?: number; stillId?: string; orders0?: number; orders?: number; racks?: number; ferms?: number; plan?: (number | string)[]; planEnd?: (number | string)[]; err?: string };
/** 생산 지시가 실제로 도는 가동 수 — [지시, 되는 것, 막힌 까닭…]. allReady면 주문해 둔 설비가 다 들어온 것으로 본다 */
function runPlan(s: GameState, allReady: boolean): (number | string)[] {
  const v = allReady ? { ...s, production: { ...s.production, equipment: s.production.equipment.map((e) => ({ ...e, readyMonth: Math.min(e.readyMonth, s.month) })) } } : s;
  const rows = orderPlan(v, { steady: true });
  const runs = (id: string) => s.production.recipes.find((r) => r.id === id)?.runs ?? 0;
  return [rows.reduce((a, x) => a + x.ordered * runs(x.recipeId), 0), rows.reduce((a, x) => a + x.feasible * runs(x.recipeId), 0), ...new Set(rows.flatMap((x) => (x.blocker ? [x.blocker] : [])))];
}
/** R1 · R2 흉내 — 잠금 풀기 · 사기 · 생산 지시(달마다 afterFill에서). 못 산 달은 다음 달에 다시 본다 */
function r1r2(s: GameState, m: number, run: Run): GameState {
  const rr = run as Run & { r1?: R1 };
  const r1 = (rr.r1 ??= {});
  const unlock = (key: string) => { if (s.scenario?.locked.includes(key)) s = { ...s, scenario: { ...s.scenario!, locked: s.scenario!.locked.filter((k) => k !== key) } }; };
  const buy = (id: string) => { const a = applyAction(s, { type: 'buyEquipment', catalogId: id }); if (a.error) return false; s = a.state; return true; };
  const spare = (cost: number) => s.finance.cash >= cost + 6 * monthlyFixedCost(s);
  const cost = (id: string) => (EQUIPMENT as Record<string, { cost?: number }>)[id]?.cost ?? 0;
  if (R_FAC != null && m >= R_FAC) {
    for (const id of R_FAC_IDS ?? FACILITY_IDS.filter((x) => facilityRisks(s, x).some((r) => r.here))) {
      if (r1.fac?.[id] != null || s.scenario?.locked.includes(`facility:${id}`)) continue;
      if (spare(cost(id)) && buy(id)) (r1.fac ??= {})[id] = m;
    }
  }
  if (R_VIP != null && m >= R_VIP && r1.vip == null) { unlock('facility:visitor_vip'); if (spare(cost('visitor_vip')) && buy('visitor_vip')) r1.vip = m; }
  if (R_STILL2 != null && m >= R_STILL2 && (!R_STILL2_WIN || campaignWon(s)) && r1.still == null) {
    unlock('facility:pot_onion_1000');
    const before = new Set(s.production.equipment.map((e) => e.id));
    if (spare(cost('pot_onion_1000') + 2 * cost('ferm_steel_2000')) && buy('pot_onion_1000')) { r1.still = m; r1.stillId = s.production.equipment.find((e) => !before.has(e.id))?.id; }
  }
  const setOrder = (recipeId: string, n: number) => { const a = applyAction(s, { type: 'setOrder', recipeId, batchesPerMonth: n }); if (a.error) r1.err = a.error; else s = a.state; };
  const activeRecipes = () => s.production.orders.flatMap((o) => { const r = s.production.recipes.find((x) => x.id === o.recipeId); return r && o.batchesPerMonth > 0 ? [r] : []; });
  const buyFermenters = () => { for (let k = 0; k < 12 && runPlan(s, true).includes('발효조 부족'); k++) { if (!buy('ferm_steel_2000')) break; r1.ferms = (r1.ferms ?? 0) + 1; } };
  if (R_ORDERS0 && m >= R_ORDERS0[0] && r1.orders0 == null && r1.orders == null) {
    for (const [kind, total] of [['malt', R_ORDERS0[1]], ['soju', R_ORDERS0[2]]] as const) { const r = activeRecipes().find((x) => x.kind === kind); if (r) setOrder(r.id, total); }
    buyFermenters(); r1.orders0 = m;
  }
  if (R_ORDERS && m >= R_ORDERS[0] && r1.orders == null) {
    const still2 = r1.stillId ? s.production.equipment.find((e) => e.id === r1.stillId) : undefined;
    if (R_STILL2 == null || (still2 && still2.readyMonth <= s.month)) {
      const active = activeRecipes();
      for (const [kind, total] of [['malt', R_ORDERS[1]], ['soju', R_ORDERS[2]]] as const) {
        const r = active.find((x) => x.kind === kind);
        if (!r) continue;
        if (!still2) { setOrder(r.id, total); continue; }
        const have = new Set(s.production.recipes.map((x) => x.id));
        const { id: _id, ...copy } = structuredClone(r);
        const a = applyAction(s, { type: 'saveRecipe', recipe: { ...copy, name: `${r.name} 2호`, stillId: still2.id } });
        if (a.error) { r1.err = a.error; setOrder(r.id, total); continue; }
        s = a.state;
        const twin = s.production.recipes.find((x) => !have.has(x.id))!;
        setOrder(r.id, Math.ceil(total / 2)); setOrder(twin.id, Math.floor(total / 2));
      }
      buyFermenters();
      r1.orders = m; r1.plan = runPlan(s, true);
    }
  }
  if (r1.orders != null || r1.orders0 != null) r1.planEnd = runPlan(s, false);
  if (R_RACK != null && m >= R_RACK) {
    const free = s.inventory.casks.filter((c) => !c.contents && !c.owner).length;
    const cap = warehouseCapacity(s), used = s.inventory.casks.length;
    const building = s.production.equipment.some((e) => e.catalogId === 'warehouse_rack_100' && e.readyMonth > s.month); // 짓는 중인 랙이 있으면 기다린다(납기 6개월 — 안 세면 매달 또 산다)
    if (!building && cap - used < 20 && free < 20 && spare(cost('warehouse_rack_100')) && buy('warehouse_rack_100')) r1.racks = (r1.racks ?? 0) + 1;
  }
  return s;
}
/** 풀기 계열 값 매기기 — P8이 위스키를 병입할 때마다 범주 전체에 자동 가격을 다시 걸므로(policyAfterBottle) 달마다 병입 · 통입 뒤(afterFill)에 다시 맞춘다 */
function holdPrices(s: GameState): GameState {
  for (const x of s.commerce.products.filter((y) => isHoldLine(y.name) && !y.dutyFreeOnly)) {
    if (HOLD_PRICE === 'H') { // 손 가격: 자동 가격을 끄고 표 값으로
      const want = HOLD_HAND[/(\d+)년/.exec(x.name)?.[1] ?? '5']!;
      if (x.autoPrice) { const a = applyAction(s, { type: 'setPricePolicy', productId: x.id, mode: null }); if (!a.error) s = a.state; }
      if ((s.commerce.products.find((q) => q.id === x.id)?.price ?? want) !== want) { const a = applyAction(s, { type: 'setPrice', productId: x.id, price: want }); if (!a.error) s = a.state; }
    } else if (!x.autoPrice || (x.pricePolicy?.mode ?? 'turnover') !== HOLD_MODE[HOLD_PRICE]) {
      const a = applyAction(s, { type: 'setPricePolicy', productId: x.id, mode: HOLD_MODE[HOLD_PRICE] });
      if (!a.error) s = a.state;
    }
  }
  return s;
}
/** afterFill 본체(XR · XR_STAFF) — 쟁였다 풀기 값 매기기(holdPrices)와 나눠 둔다 */
const afterFillCore = (s: GameState, p: { name: string }, m: number): GameState | undefined => {
    if (STAFF_TASK && m === 13) { const d = s.hr.staff.find((x) => x.role === 'distiller'); const a = d ? applyAction(s, { type: 'assignStaffTask', staffId: d.id, task: STAFF_TASK }) : undefined; if (a && !a.error) s = a.state; }
    if (!XR) return STAFF_TASK && m === 13 ? s : undefined;
    if (m === AT && MODE === 'refill') return prepareRefill(s, runOf(s, p, s.seed));
    if (m === PICK) return pickBySample(s, runOf(s, p, s.seed));
    // 아는 오염(샘플 · 사건으로 드러난 것 — 사람과 같은 정보)이 생긴 2차 채움 통은 예비에서 뺀다 → 승리 출시가 깨끗한 통을 먼저 고른다
    const set = refill.get(s.seed);
    const bad = set ? s.inventory.casks.filter((c) => set.has(c.id) && c.contaminationKnown && (c.contents?.tagIds ?? []).includes(FLAGSHIP_RESERVE_TAG)).map((c) => c.id) : [];
    if (!bad.length) return STAFF_TASK && m === 13 ? s : undefined; // 13개월째 맡긴 일은 돌려줘야 이어진다
    const r = applyAction(s, { type: 'tagCasks', caskIds: bad, remove: [FLAGSHIP_RESERVE_TAG] });
    const run = runOf(s, p, s.seed);
    if (run.xr) run.xr.untagged = [...(run.xr.untagged ?? []), ...bad];
    return r.error ? undefined : r.state;
};
setP8Hooks({
  ...((XR && MODE === 'buy') || (XR && XR_CASK === 'oloroso_butt') || STILL_PRESET || SHERRY_N > 0 ? {
    afterCreate: (s: GameState, p: { name: string }, seed: number) => onCreate(s, runOf(s, p, seed)),
    fillLot: (s: GameState, p: { name: string }, lot: { id: string }) => (buttFill.has(s.seed) ? fillButt(s, lot) : undefined) ?? (sherry.has(s.seed) ? fillSherry(s, lot, runOf(s, p, s.seed)) : undefined),
    beforeBottle: (s: GameState, p: { name: string }, _m: number, api: any) => {
      let t = s;
      if (buyArrive.has(t.seed)) t = fillBought(t, runOf(t, p, t.seed));
      if (sherry.has(t.seed)) t = launchSherry(t, p, runOf(t, p, t.seed), api);
      if (REBOTTLE && campaignWon(t) && !rebottled.has(t.seed)) t = rebottle(t, p, runOf(t, p, t.seed), api);
      return t === s ? undefined : t;
    },
  } : {}),
  ...(DISASTER ? {
    beforeAdvance: (s: GameState, p: { name: string }, _m: number, seed: number) => {
      const filled = s.inventory.casks.filter((c) => c.contents);
      disSnap.set(runOf(s, p, seed), { month: s.month, ids: new Set(filled.map((c) => c.id)), elig: new Set(filled.filter((c) => caskEligibility(s, c, 0).eligible).map((c) => c.id)) });
    },
  } : {}),
  afterFill: (s0: GameState, p: { name: string }, m: number) => { let h = HOLD ? holdPrices(s0) : s0;
    if (BREAKDOWN === 'off' && h.scenario && !h.scenario.locked.includes('event:still_breakdown')) h = { ...h, scenario: { ...h.scenario, locked: [...h.scenario.locked, 'event:still_breakdown'] } };
    if (BREAKDOWN === 'rush') { const ev = h.events.pending.find((e) => e.defId === 'still_breakdown'); if (ev) { const a = applyAction(h, { type: 'resolveEvent', eventId: ev.id, choice: 0 }); if (!a.error) { h = a.state; const rb = runOf(h, p, h.seed) as Run & { bd?: { n: number; rush: number; down: number } }; rb.bd ??= { n: 0, rush: 0, down: 0 }; rb.bd.rush += 1; } } } if (R_ON) h = r1r2(h, m, runOf(h, p, h.seed)); const u = afterFillCore(h, p, m); return u ?? (h !== s0 ? h : undefined); },
  // 곧바로 출시 = 첫 적격 달(결산에 적힘)의 다음 달 → DELAY개월 미룸 = 그 달 + DELAY부터(판정 달 − 첫 적격 달 − 2 = DELAY — progress.ts sDelayMonths)
  ...(DELAY > 0 || (XR && LAUNCH === 'best') ? { launchGate: (s: GameState) => launchOk(s) } : {}),
  ...(HOLD ? {
    beforeWhiskyBottle: (s0: GameState, p: { name: string }, api: any) => {
      let s = s0;
      const run = runOf(s, p, s.seed) as Run & { hold?: { heldAtRelease?: number; casks: number; bottles: number } };
      run.hold ??= { casks: 0, bottles: 0 };
      if (s.month < HOLD_RELEASE) return undefined;
      const kept: Set<string> = api.keptCasks(s, p);
      const reserve = reserveCaskIds(s);
      const xr = refill.get(s.seed);
      const pool = s.inventory.casks.filter((c) => c.contents && !c.owner && !c.contaminationKnown && inHoldSet(c) && c.contents.oakMonths >= 60
        && !kept.has(c.id) && !reserve.has(c.id) && !xr?.has(c.id))
        .sort((a, b) => b.contents!.oakMonths - a.contents!.oakMonths || a.id.localeCompare(b.id));
      if (run.hold.heldAtRelease == null) run.hold.heldAtRelease = pool.length;
      const stock = s.commerce.products.filter((x) => isHoldLine(x.name)).reduce((a, x) => a + x.stockBottles, 0);
      // 쟁인 통이 12년(144)에 닿으면 「첫 적격 통」이 되어 승리 출시가 그 통으로 나간다(4시드 시험: 품질 49로 A) — 132개월↑은 재고와 상관없이 먼저 푼다
      if (!pool.length || (stock >= HOLD_STOCK && pool[0]!.contents!.oakMonths < 132)) return undefined;
      // 같은 연수 계열끼리 묶어 한 달에 한 계열 — 가장 오래된 통의 계열부터
      const line = HOLD_LINE(pool[0]!.contents!.oakMonths);
      // 132개월↑은 한 달에 몇 통이든 다 푼다(HOLD_N으로 자르면 남은 통이 144에 닿는다 — 40시드 시험: 품질 80↑ 판 35 → 25)
      const urgent = pool.filter((c) => c.contents!.oakMonths >= 132);
      const picks = urgent.length ? urgent : pool.filter((c) => HOLD_LINE(c.contents!.oakMonths) === line).slice(0, HOLD_N);
      const comps = picks.map((c) => ({ source: 'cask' as const, id: c.id, liters: c.contents!.volumeL }));
      const beforeBottles = s.commerce.products.filter((x) => isHoldLine(x.name)).reduce((a, x) => a + x.stockBottles, 0);
      const t = api.bottleAs(s, p, comps, { name: line, targetAbv: 0.46, bottleMl: 700, chillFilter: false, packagingId: 'premium' }, 'whisky') as GameState;
      if (t === s) return undefined;
      s = t;
      run.hold.casks += picks.length;
      run.hold.bottles += s.commerce.products.filter((x) => isHoldLine(x.name)).reduce((a, x) => a + x.stockBottles, 0) - beforeBottles;
      s = holdPrices(s);
      return s;
    },
  } : {}),
  bottleSkip: (s: GameState, _p: unknown, c: Cask) => heldCask(s, c) || (XR && (!campaignWon(s) || (REBOTTLE_OAK > 0 && !rebottled.has(s.seed))) && !!refill.get(s.seed)?.has(c.id)) || (sherry.get(s.seed)?.set.has(c.id) === true && sherry.get(s.seed)!.launched == null),
  afterMonth: (s: GameState, p: { name: string }, m: number, seed: number) => {
    const r = runOf(s, p, seed);
    r.retail += s.history.reports.at(-1)?.retailDealRevenue ?? 0;
    if (BREAKDOWN) {
      const rep = s.history.reports.at(-1);
      const rb = r as Run & { bd?: { n: number; rush: number; down: number } };
      rb.bd ??= { n: 0, rush: 0, down: 0 };
      if (rep?.events.some((e) => e.startsWith('증류기 고장') && !e.includes(' → '))) rb.bd.n += 1; // 선택 이벤트는 고른 달에 「제목 → 고른 것」이 한 번 더 적힌다 — 발생만 센다
      if (rep?.notes.some((n) => n.includes('증류기가 준비되지 않아 생산 중단'))) rb.bd.down += 1;
    }
    if (DISASTER) {
      const rep = s.history.reports.at(-1); const snap = disSnap.get(r);
      const ids = (rep?.events ?? []).flatMap((e) => (DIS_BY_TITLE.has(e) ? [DIS_BY_TITLE.get(e)!] : []));
      if (rep && snap && ids.length) {
        const rd = r as Run & { dis?: Record<string, number[]> };
        const dis = (rd.dis ??= {});
        const now = new Set(s.inventory.casks.map((c) => c.id));
        const lostIds = [...snap.ids].filter((id) => !now.has(id));
        const lpa = (rep.lossEvents ?? []).filter((x) => x.kind === 'incident').reduce((a, x) => a + x.lpa, 0);
        const logs = s.events.log.filter((l) => l.month >= snap.month);
        ids.forEach((id, i) => {
          const title = EVENTS.find((e) => e.id === id)!.title;
          const mine = logs.filter((l) => l.title === title);
          const row = (dis[id] ??= [0, 0, 0, 0, 0, 0]);
          row[0] += 1;
          if (mine.some((l) => l.text.includes('덕분에 피해가 없었습니다'))) row[1] += 1;
          for (const l of mine) for (const mm of l.text.matchAll(/현금 (-[\d,]+)원/g)) row[5] += -Number(mm[1]!.replace(/,/g, ''));
          if (i === 0) { row[2] += Math.round(lpa); row[3] += lostIds.length; row[4] += lostIds.filter((x) => snap.elig.has(x)).length; }
        });
        if (ids.length > 1) dis._multi = [((dis._multi ?? [0])[0] ?? 0) + 1];
      }
    }
    if (SUP_LOG) {
      const rs = r as Run & { sup?: { end: number[]; bot: number[]; need: number[]; lpa: [number, number]; pen: [number, number][] } };
      const sup = (rs.sup ??= { end: [], bot: [], need: [], lpa: [0, 0], pen: [] });
      const key = `${r.pol}:${r.seed}`;
      const prev = supPrev.get(key) ?? { casks: new Map<string, [number, number]>(), prod: new Map<string, number>() };
      const whisky = s.commerce.products.filter((x) => isWhiskyCategory(x.category));
      sup.end.push(whisky.filter((x) => retailDrawEligible(s, x)).reduce((a, x) => a + x.stockBottles, 0));
      let bottled = 0;
      const prod = new Map<string, number>();
      for (const x of whisky) { const v = x.stockBottles + x.totalSold; prod.set(x.id, v); bottled += Math.max(0, v - (prev.prod.get(x.id) ?? 0)); }
      sup.bot.push(bottled);
      const need = s.commerce.retailContracts.filter((c) => isWhiskyCategory(c.category)).reduce((a, c) => a + c.bottlesPerMonth, 0);
      sup.need.push(need);
      const casks = new Map<string, [number, number]>();
      for (const c of s.inventory.casks) if (c.contents && !c.owner && (c.contents.kind === 'malt' || c.contents.kind === 'grain')) casks.set(c.id, [c.contents.volumeL * c.contents.abv, c.contents.oakMonths]);
      if (s.month > 12) for (const [id, [lpa0, oak0]] of prev.casks) {
        const lpa1 = casks.get(id)?.[0] ?? 0;
        if (lpa1 < lpa0 * 0.95) { const used = lpa0 - lpa1; sup.lpa[0] += used; sup.lpa[1] += used * oak0; }
      }
      const rep = s.history.reports.at(-1);
      if ((rep?.notes ?? []).some((n) => /납품 부족 \d+병/.test(n))) {
        const reached = s.inventory.casks.filter((c) => c.contents && !c.owner && c.contents.kind === 'malt' && c.contents.oakMonths >= 36 && (prev.casks.get(c.id)?.[1] ?? 99) < 36).reduce((a, c) => a + c.contents!.volumeL * c.contents!.abv, 0);
        sup.pen.push([s.month, need > 0 ? Math.round((reached / (need * 0.28)) * 100) / 100 : -1]);
      }
      supPrev.set(key, { casks, prod });
    }
    if (SOJU_LOG) {
      const rs = r as Run & { soju?: { y: Record<number, number[]>; stock: Record<number, [number, number]> } };
      const so = (rs.soju ??= { y: {}, stock: {} });
      const rep = s.history.reports.at(-1);
      const yr = Math.floor(m / 12) + 1;
      const row = (so.y[yr] ??= [0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const cat = (id: string) => s.commerce.products.find((x) => x.id === id)?.category ?? s.commerce.productArchive.find((x) => x.id === id)?.category;
      for (const x of rep?.sales ?? []) if (cat(x.productId) === 'soju_distilled') { row[0] += x.revenue; row[1] += x.bottles; row[8] += x.demandBottles; }
      const kind = (rid: string) => s.production.recipes.find((x) => x.id === rid)?.kind;
      for (const x of rep?.production ?? []) { const k = kind(x.recipeId); if (k === 'soju') row[2] += x.lpa; else if (k === 'malt') row[5] += x.lpa; }
      const tank = s.inventory.lots.filter((l) => l.kind === 'soju').reduce((t, l) => t + l.volumeL * l.abv, 0);
      const key = `${r.pol}:${r.seed}`;
      row[3] += tank - (sojuPrevTank.get(key) ?? 0); sojuPrevTank.set(key, tank);
      row[4] += b2bBuf.lpa; row[6] += b2bBuf.cost; row[7] += rep?.spotBulkRevenue ?? 0; b2bBuf.lpa = 0; b2bBuf.cost = 0;
      if ([12, 24, 36, 60].includes(m + 1)) so.stock[m + 1] = [s.commerce.products.filter((x) => x.category === 'soju_distilled').reduce((t, x) => t + x.stockBottles, 0), Math.round(tank * 10) / 10];
      for (const k of Object.keys(so.y)) so.y[Number(k)] = so.y[Number(k)].map((v) => Math.round(v * 10) / 10);
    }
    if (RD_LOG) {
      const rr = r as Run & { rd?: { offers: number; contracts: number; cMonths: number; delivered: number; short: number; penalty: number; broken: number; expired: number } };
      const rd = (rr.rd ??= { offers: 0, contracts: 0, cMonths: 0, delivered: 0, short: 0, penalty: 0, broken: 0, expired: 0 });
      const key = `${r.pol}:${r.seed}`;
      const seen = rdSeen.get(key) ?? { o: new Set<string>(), c: new Set<string>() }; rdSeen.set(key, seen);
      for (const o of s.commerce.retailOffers) seen.o.add(o.id);
      for (const c of s.commerce.retailContracts) seen.c.add(c.id);
      const rep = s.history.reports.at(-1);
      for (const e of rep?.saleEvents ?? []) if (e.channel === 'retail_deal') rd.delivered += e.bottles;
      rd.penalty += rep?.expenses.penalty ?? 0;
      for (const n of rep?.notes ?? []) {
        const m = /납품 부족 (\d+)병/.exec(n); if (m) rd.short += Number(m[1]);
        if (n.includes('납품 계약 파기')) rd.broken += 1;
        if (n.includes('납품 계약 만료')) rd.expired += 1;
      }
      rd.cMonths += s.commerce.retailContracts.length;
      rd.offers = seen.o.size; rd.contracts = seen.c.size;
    }
    if (AR_LOG) {
      const prods = s.commerce.products.filter((x) => x.autoRestock);
      if (prods.length) {
        const ra = r as Run & { ar?: { none: number; months: number; maxMonths: [number, string, number] | null; maxPace: [number, string, number] | null; over12: number; byProd: Record<string, [number, number]> } };
        const ar = (ra.ar ??= { none: 0, months: 0, maxMonths: null, maxPace: null, over12: 0, byProd: {} });
        ar.months += 1;
        let starved = false;
        for (const x of prods) {
          const row = (ar.byProd[x.id] ??= [0, 0]); row[0] += 1;
          if (autoRestockStarvedMonths(s, x) > 0) { row[1] += 1; starved = true; }
          const pace = productMonthlyPace(s, x);
          if (pace > 0) { const mp = Math.round((x.stockBottles / pace) * 10) / 10; if (!ar.maxPace || mp > ar.maxPace[0]) ar.maxPace = [mp, x.id, s.month]; }
        }
        if (starved) ar.none += 1;
        const reps = s.history.reports.slice(-3);
        let over = false;
        for (const x of prods) {
          const sold = reps.reduce((a, rp) => a + (rp.sales ?? []).filter((y) => y.productId === x.id).reduce((b, y) => b + y.bottles, 0), 0) / Math.max(1, reps.length);
          if (sold <= 0) continue;
          const mo = Math.round((x.stockBottles / sold) * 10) / 10;
          if (!ar.maxMonths || mo > ar.maxMonths[0]) ar.maxMonths = [mo, x.id, s.month];
          if (mo > 12) over = true;
        }
        if (over) ar.over12 += 1;
      }
    }
    if (CA_LOG) {
      const rc = r as Run & { ca?: { at: Record<number, [number, number, number, number]>; min24: [number, number] | null; zero14: number; cash: Record<number, number>; cashMin: [number, number] | null; loanMax: number; v?: number } };
      const ca = (rc.ca ??= { at: {}, min24: null, zero14: 0, cash: {}, cashMin: null, loanMax: 0 });
      const mo = s.month; const ages = caskAges(s);
      const vm = s.progress.verdict?.result === 'heritage' ? s.progress.verdict.month : undefined; // 승리 판정만(파산 판의 기록은 빼고)
      if (CA_MONTHS.includes(mo) || (vm != null && ca.v == null)) ca.at[mo] = ages;
      if (vm != null && ca.v == null) ca.v = mo; // 판정이 처음 적힌 결산 달(판정 달)
      if (mo >= 85 && mo <= 150 && (!ca.min24 || ages[0] < ca.min24[0])) ca.min24 = [ages[0], mo];
      if (mo >= 25 && mo <= 150 && ages[1] === 0) ca.zero14 += 1;
      if ([12, 24, 36, 60, 84].includes(mo)) ca.cash[mo] = s.finance.cash;
      if (mo >= 1 && mo <= 84) {
        if (!ca.cashMin || s.finance.cash < ca.cashMin[0]) ca.cashMin = [s.finance.cash, mo];
        ca.loanMax = Math.max(ca.loanMax, s.finance.loans.reduce((t, l) => t + l.balance, 0));
      }
    }
    { const rep = s.history.reports.at(-1); (r as Run & { bulkRev?: number; bulkRevAtWin?: number }).bulkRev = ((r as Run & { bulkRev?: number }).bulkRev ?? 0) + (rep?.bulkRevenue ?? 0); } // 원액 B2B · 스팟 매출 누계(PROD 물음 — 형태별 뉴메이크 값)
    const v = s.progress.verdict;
    if (v && !r.v && v.result === 'heritage') {
      r.v = { month: v.month, nw: v.netWorth ?? netWorth(s), q: v.flagshipQuality, aw: v.awareness, grade: v.grade ?? undefined, sTarget: v.sNetWorthTarget, fe: s.progress.firstEligibleMonth };
      r.retailAtVerdict = r.retail;
      (r as Run & { bulkRevAtWin?: number; bulkRev?: number }).bulkRevAtWin = (r as Run & { bulkRev?: number }).bulkRev ?? 0;
      r.equip = s.production.equipment.map((e) => [e.catalogId, (EQUIPMENT as Record<string, { cost?: number }>)[e.catalogId]?.cost ?? 0, boughtMonthOf(e)]); // [#1014] 산 달 — readyMonth는 수리 때 덮어쓴다
      if (r.xr && bestOpen.has(seed)) r.xr.bestOpen = bestOpen.get(seed);
      if (r.xr) r.xr.usedAtWin = r.xr.casks.filter((id) => !s.inventory.casks.find((c) => c.id === id)?.contents).length; // 승리 달까지 비워진(병입된) 2차 채움 통 수
    }
    if (r.sherry?.launch != null && !(r.sherry as Record<string, unknown>).sale) { // 셰리 15년 첫 유료 일반 판매 달: 재판정 조건 셋을 그 달 값으로 남긴다(왜 S가 아닌지)
      const sh = s.history.reports.at(-1)?.saleEvents?.find((e) => e.kind !== 'b2b' && e.bottles > 0 && e.unitPrice > 0 && e.eligibleAtSale && e.productId === s.commerce.products.find((x) => x.name === (r.sherry as Record<string, unknown>).name)?.id);
      if (sh) (r.sherry as Record<string, unknown>).sale = { month: s.month, nw: netWorth(s, s.month), target: sNetWorthTarget(s, s.month), aw: +awarenessOf(s).toFixed(3) };
    }
    const mp = s.progress.masterpiece; // [결정 #433] 「명작」 칭호(등급과 따로)
    if (mp && !(r as Run & { masterpiece?: unknown }).masterpiece) (r as Run & { masterpiece?: unknown }).masterpiece = { month: mp.month, q: mp.quality, age: mp.ageYears, aw: +mp.awareness.toFixed(3), nw: netWorth(s, s.month) };
    if (s.status !== 'running' && r.status == null) { r.status = s.status; r.endMonth = m + 1; }
    if (YEARS) { // XR_YEARS — 연차별(결산 달 기준) 연말 순자산 · 제품 매출 · 20만 원↑ 매출 · 관광
      const rep = s.history.reports.at(-1);
      if (rep) {
        const ry = r as Run & { years?: Record<number, { nw: number; rev: number; hi: number; tour: number; wBottles: number; lpa: number; filled: number; cash: number }> };
        const y = Math.floor(rep.month / 12) + 1;
        const t = ((ry.years ??= {})[y] ??= { nw: 0, rev: 0, hi: 0, tour: 0, wBottles: 0, lpa: 0, filled: 0, cash: 0 });
        t.lpa += rep.production.reduce((a, x) => a + x.lpa, 0); t.filled = s.inventory.casks.filter((c) => c.contents && !c.owner).length; t.cash = s.finance.cash;
        t.nw = netWorth(s); t.rev += rep.revenue; t.tour += rep.tourismRevenue ?? 0;
        for (const x of rep.sales) { if (x.bottles && x.revenue / x.bottles >= 200_000) t.hi += x.revenue; const c = s.commerce.products.find((q) => q.id === x.productId)?.category; if (c === 'whisky' || c === 'blended_whisky' || c === 'grain_whisky') t.wBottles += x.bottles; }
      }
    }
    if (PROBE_ON) { // XR_PROBE — 그달 결산 + 그 뒤 상태
      const pr = probes.get(r) ?? new Probe(); probes.set(r, pr);
      const rep = s.history.reports.at(-1);
      if (rep) pr.add(rep, s);
    }
    if (RESERVE) { // XR_RESERVE — 승리 전까지 달마다 덮어써 마지막(승리 직전) 구성을 남긴다 · 첫 적격 달 구성은 한 번만
      const rr = r as Run & { reserveFe?: unknown; reserveLast?: unknown };
      if (!campaignWon(s)) { rr.reserveLast = reserveOf(s); if (s.progress.firstEligibleMonth != null && rr.reserveFe == null) rr.reserveFe = rr.reserveLast; }
    }
    if (GUIDE) {
      const book = guideBook.get(seed) ?? new Map<string, { ref: number; minA: number; minG: number; months: number }>(); guideBook.set(seed, book);
      const rg = r as Run & { guide?: { pm: number; ep: number[][] } };
      rg.guide ??= { pm: 0, ep: [] };
      const close = (id: string) => { const e = book.get(id); if (!e) return; rg.guide!.ep.push([+(e.minA / e.ref - 1).toFixed(3), +(e.minG / e.ref - 1).toFixed(3), e.months]); book.delete(id); };
      const moy = calendar(s).monthOfYear;
      for (const x of s.commerce.products) {
        if (x.dutyFreeOnly || !x.autoPrice || x.pricePolicy?.mode !== 'drain') { close(x.id); continue; }
        const g = x.stockBottles > 0 && x.price > 0 ? drainTarget(s, x, moy)?.price ?? null : null;
        if (g != null) rg.guide.pm += 1;
        const e = book.get(x.id);
        if (e) {
          e.months += 1; e.minA = Math.min(e.minA, x.price); if (g != null) e.minG = Math.min(e.minG, g);
          if (g == null || g >= x.price * 0.9 || e.months >= 24) close(x.id);
        } else if (g != null && g <= x.price * 0.5) book.set(x.id, { ref: x.price, minA: x.price, minG: g, months: 0 });
      }
      if (m >= Number(process.argv[3] ?? 180) - 1) for (const id of [...book.keys()]) close(id);
    }
    if (PRICES) { // XR_PRICES — 국내 제품(면세 전용 제외) 출고가의 바뀜 · 방향 뒤집힘
      const book = lastPrice.get(seed) ?? new Map<string, { price: number; dir: number }>(); lastPrice.set(seed, book);
      const rp = r as Run & { priceChanges?: number; priceFlips?: number };
      for (const x of s.commerce.products) {
        if (x.dutyFreeOnly) continue;
        const prev = book.get(x.id);
        if (prev && x.price !== prev.price) {
          const dir = Math.sign(x.price - prev.price);
          rp.priceChanges = (rp.priceChanges ?? 0) + 1;
          if (prev.dir !== 0 && dir !== prev.dir) rp.priceFlips = (rp.priceFlips ?? 0) + 1;
          book.set(x.id, { price: x.price, dir });
        } else if (!prev) book.set(x.id, { price: x.price, dir: 0 });
      }
    }
    r.nwEnd = netWorth(s);
    r.months = m + 1;
  },
  atEnd: () => {
    if (PROBE_ON) for (const r of runs.values()) { const pr = probes.get(r); if (pr) (r as Run & { probe?: unknown }).probe = pr.result(); }
    for (const r of runs.values()) console.log('#G ' + JSON.stringify({ mode: XR ? 'x0r' : 'base', tier: process.env.TIER, xrAt: AT, xrN: N, ...(DELAY ? { delay: DELAY } : {}), ...(XR ? { xrMode: MODE, launch: LAUNCH } : {}), ...(STAFF_TASK ? { staffTask: STAFF_TASK } : {}), ...(STILL_PRESET ? { still: STILL_PRESET.id } : {}), ...(process.env.XR_SHAPE ? { shape: SHAPE_OVERRIDE } : {}), ...(SHERRY_N ? { sherryN: SHERRY_N } : {}), ...(XR_CASK !== 'ex_bourbon_barrel' ? { xrCask: XR_CASK, buttN: BUTT_N } : {}), ...r }));
  },
});
process.env.P8 = '1';
process.env.TIER ??= 'standard';
await import('./mvp-human');
