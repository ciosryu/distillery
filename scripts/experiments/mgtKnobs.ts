// MGT 실험 손잡이 (단계 T 측정 준비 T-0, docs/design/mgt-stage-t.md) — 환경 변수로 켠다. 아무것도 안 주면 아무 일도 하지 않는다(출력 불변).
//   LEVEL_RAISE=<비율>      레벨업 급여 인상률 (기본 0.05, M1 · #211)
//   BANK_SCREEN=and|or       은행 심사를 켠다 (게임 기본은 꺼짐, M2 · #210 — 규칙은 src/sim/loans.ts bankScreening)
//   HIRE_SALES_AT=<개월>     그 달부터(HR이 열려 있으면) 영업 직원 1명을 채용한다 — 후보 중 네트워크(b) 최고, 없으면 헤드헌팅 (M4 · #251)
//   SALARY_REVIEW=raise|freeze  연봉 협상 선택을 봇이 고른다 (기본: 고르지 않음 = 다음 달 동결, M5 · #225)
//   티어 분해(MGT-B, 요구사항 감사 Phase B) — 새 판을 만든 직후 applyTierKnobs(s)가 넣는다(mvp-human.ts):
//   TIER_OVERHEAD=<원>      월 관리비 (micro 300만 · standard 1,000만)
//   TIER_EQUITY=<원>        시작 자기자본 — 시작 현금을 그 차이만큼 바꾸고 순자산 목표의 기준도 바꾼다 (micro 5억 · standard 8억)
//   TIER_WAREHOUSE=<통>     시작 숙성고 용량 (micro 90 · standard 150)
//   GOAL_MULT=<배수>        순자산 목표 배수 (기본 3) — 목표만 바꾸고 판 진행은 같다
//   SALARY_SCALE=<배수>     시작 직원 급여 배수 (C-MGT-1 — MVP는 HR이 120개월까지 잠겨 급여를 못 줄인다. "급여 조정 허용"의 상한 효과)
//   EVENTS_EARLY=1          랜덤 이벤트를 0개월부터 연다 (MVP는 60개월에 연다 — Death Valley 구간의 사건 위험을 보는 민감도)
//   DIFF=easy|normal|hard|custom:<6자리>  난이도 시작 스냅샷(F6c, [결정 #313·#314] — architecture §10.10). custom 자리 순서 = macro·competition·taste·supply·incidents·finance, 값 1·2·3.
//                           mvp-human.ts는 사업 계획서(`BusinessPlan.difficulty`)로, balance-sim.ts(샌드박스)는 새 판에 넣는다. 없으면 = 지금 기준선(Normal과 같은 출력)
//   WAGE_DRIFT=<연 배수> · LABOR_MUL=<배수>  F7-0 임금 판(결정 #327·#330): 실험 안에서만 KNOBS 'finance.wageDrift'·'finance.laborMul'의 Hard 값을 덮어쓰고
//                           금융 영역만 어려움(3)인 난이도(`custom:222223`)로 돈다 — 다른 금융 손잡이는 모두 1이라 이 둘만 움직인다. DIFF를 함께 주면 그 금융 자리가 3이어야 한다.
//                           WAGE_DRIFT는 **실효 연 배수**(1.02 = 매년 +2%)로 받는다 — #330 뒤 손잡이는 기본 상승률(v16 캠페인 0.01)의 배수라 k = (w − 1) / 0.01로 바꿔 넣는다.
//                           그래서 #330 전에 잰 F7-0 원자료(docs/baseline/2026-11-16-f7-0)와 같은 env 값이 같은 판을 만든다(v16 캠페인 판 한정 — 옛 판·샌드박스는 기본 0이라 효과 없음)
//   INCIDENT_CHANCE=<배수>  [단계 T 차례 2] 재난 · 사고 이벤트 월 확률 배수(`incidents.eventChance`) — 사고 영역만 어려움(3) · 다른 incidents 손잡이는 1(`custom:222232`).
//                           mgt-x0r · mvp-human · balance-sim이 같이 듣는다. 1이면 Normal과 같은 판(아래 확인). KNOB_CAND와 함께 쓰지 않는다
//   KNOB_CAND=<json 파일,…>  F7-B(P-MGT-55): 실험 안에서만 KNOBS[id].easy·hard를 후보 값으로 덮어쓴다. 파일 형식 = { "<손잡이 id>": { "easy": x, "hard": y, "why"?: …, "felt"?: … } }
//                           (각 파트의 docs/baseline/f7b/candidates-<파트>.json). Normal은 늘 1(F6a)이라 DIFF로 Easy·Hard 칸을 골라야 판이 바뀐다. 없는 id·음수·비숫자는 예외.
//                           finance.wageDrift는 #330 뜻(기본 상승률 1%의 배수 k) 그대로 받는다. WAGE_DRIFT·LABOR_MUL과 함께 쓰면 예외(같은 칸을 두 번 덮지 않게)
// balance-sim.ts·mvp-survival.ts가 맨 앞에서 applyMgtKnobs()를 부르고, 매달 행동 끝에 mgtPolicy(s)를 부른다
import { applyAction, isLocked, salaryFor, type Candidate, type GameState } from '../../src/sim';
import { DIFFICULTY_DOMAINS, KNOBS, normalizeDifficulty } from '../../src/sim/content/difficulty';
import { laborMul, staffLaborCost } from '../../src/sim/mgtKnobs';
import { BASE_WAGE_DRIFT_V16 } from '../../src/sim/rules';
import type { DifficultyConfig, DifficultyDomain, DifficultyLevel } from '../../src/sim/types';
import { HR_TUNING } from '../../src/sim/hr';
import { BANK_SCREENING } from '../../src/sim/content/finance';
import { readFileSync } from 'node:fs';

const env = process.env;
export const MGT_KNOBS = {
  hireSalesAt: env.HIRE_SALES_AT != null ? Number(env.HIRE_SALES_AT) : null,
  salaryReview: (env.SALARY_REVIEW === 'raise' || env.SALARY_REVIEW === 'freeze' ? env.SALARY_REVIEW : null) as 'raise' | 'freeze' | null,
};

/** 환경 변수를 게임 손잡이에 넣는다. 켠 것이 있으면 한 줄 설명(stderr)을 남긴다 */
export function applyMgtKnobs(): string {
  const on: string[] = [];
  if (env.LEVEL_RAISE != null) { HR_TUNING.levelRaise = Number(env.LEVEL_RAISE); on.push(`levelRaise=${HR_TUNING.levelRaise}`); }
  if (env.BANK_SCREEN === 'and' || env.BANK_SCREEN === 'or') { BANK_SCREENING.enabled = true; BANK_SCREENING.mode = env.BANK_SCREEN; on.push(`bankScreen=${env.BANK_SCREEN}`); }
  if (MGT_KNOBS.hireSalesAt != null) on.push(`hireSalesAt=${MGT_KNOBS.hireSalesAt}`);
  if (MGT_KNOBS.salaryReview) on.push(`salaryReview=${MGT_KNOBS.salaryReview}`);
  for (const k of ['TIER_OVERHEAD', 'TIER_EQUITY', 'TIER_WAREHOUSE', 'GOAL_MULT', 'SALARY_SCALE', 'EVENTS_EARLY']) if (env[k] != null && env[k] !== '') on.push(`${k}=${env[k]}`);
  if (DIFF) on.push(`DIFF=${DIFF.preset}(${DIFFICULTY_DOMAINS.map((d) => DIFF!.levels[d]).join('')})`);
  if (incOn) on.push(`incidents.eventChance=×${INCIDENT_CHANCE}`);
  if (wageOn) on.push(`wageDrift=${WAGE_TEST.wageDrift ?? 1} laborMul=${WAGE_TEST.laborMul ?? 1}`);
  if (KNOB_CAND) on.push(`KNOB_CAND=${KNOB_CAND.rows}행(${KNOB_CAND.files.map((f) => f.split('/').at(-1)).join(',')})`);
  const label = on.join(' ');
  if (label) console.error(`MGT 손잡이: ${label}`);
  return label;
}

/** 티어 손잡이를 새 판에 넣는다(MGT-B). 아무것도 없으면 s를 그대로 돌려준다 */
export function applyTierKnobs(s: GameState): GameState {
  const n = (k: string) => (env[k] != null && env[k] !== '' ? Number(env[k]) : null);
  const overhead = n('TIER_OVERHEAD'), equity = n('TIER_EQUITY'), warehouse = n('TIER_WAREHOUSE'), mult = n('GOAL_MULT'), salary = n('SALARY_SCALE');
  const early = env.EVENTS_EARLY === '1';
  if (overhead == null && equity == null && warehouse == null && mult == null && salary == null && !early) return s;
  if (!s.scenario) throw new Error('티어 손잡이는 시나리오 판에서만 쓴다');
  const sc = { ...s.scenario, economy: { ...s.scenario.economy }, goal: { ...s.scenario.goal } };
  let cash = s.finance.cash;
  if (overhead != null) sc.economy.overheadPerMonth = overhead;
  if (equity != null) { cash += equity - sc.equity; sc.equity = equity; }
  if (mult != null) sc.goal.netWorthMultiple = mult;
  if (early) sc.locked = sc.locked.filter((k) => k !== 'system:events');
  const hr = salary != null ? { ...s.hr, staff: s.hr.staff.map((x) => ({ ...x, salary: Math.round((x.salary * salary) / 10_000) * 10_000 })) } : s.hr;
  return { ...s, scenario: sc, hr, finance: { ...s.finance, cash }, inventory: warehouse != null ? { ...s.inventory, warehouseBase: warehouse } : s.inventory };
}

/** 그 달부터(HR이 열려 있으면) 영업 직원 1명 채용 — 후보 중 네트워크(b) 최고, 없으면 헤드헌팅. 이미 그 뒤에 뽑았으면 그대로 */
export function hireSales(s: GameState, from: number): GameState {
  if (s.month < from || isLocked(s, 'system:hr') || s.hr.staff.some((x) => x.role === 'sales' && x.hiredMonth >= from)) return s;
  let c: Candidate | undefined = s.hr.candidates.filter((x) => x.role === 'sales').sort((a, b) => b.stats.b - a.stats.b)[0];
  if (!c) {
    const r = applyAction(s, { type: 'headhunt', role: 'sales' });
    if (!r.error) { s = r.state; c = s.hr.candidates.filter((x) => x.role === 'sales').at(-1); }
  }
  return c ? applyAction(s, { type: 'hire', candidateId: c.id }).state : s;
}

/** 매달 봇 행동 끝 — 영업 채용·연봉 협상 선택. 손잡이가 꺼져 있으면 s를 그대로 돌려준다 */
export function mgtPolicy(s: GameState): GameState {
  const k = MGT_KNOBS;
  if (k.hireSalesAt != null) s = hireSales(s, k.hireSalesAt);
  if (k.salaryReview) {
    const p = s.events.pending.find((e) => e.defId === 'salary_review');
    if (p) s = applyAction(s, { type: 'resolveEvent', eventId: p.id, choice: k.salaryReview === 'raise' ? 0 : 1 }).state;
  }
  return s;
}

/**
 * `DIFF=` 환경 변수 → 난이도 스냅샷(F6c, MGT). `easy|normal|hard` 또는 `custom:<6자리>`(자리 순서 = `DIFFICULTY_DOMAINS`, 값 1·2·3).
 * 없으면 undefined — 판을 지금처럼 만든다(기존 기준선 그대로). 잘못된 값은 예외(조용히 Normal로 돌지 않게)
 */
export function difficultyFromEnv(v: string | undefined = env.DIFF): DifficultyConfig | undefined {
  if (v == null || v === '') return undefined;
  if (v === 'easy' || v === 'normal' || v === 'hard') return normalizeDifficulty(v);
  const m = /^custom:([123]{6})$/.exec(v);
  if (!m) throw new Error(`DIFF=${v} — easy|normal|hard|custom:<6자리 1~3, 순서 ${DIFFICULTY_DOMAINS.join('·')}>`);
  const levels = Object.fromEntries(DIFFICULTY_DOMAINS.map((d, i) => [d, Number(m[1]![i]) as DifficultyLevel])) as Record<DifficultyDomain, DifficultyLevel>;
  return normalizeDifficulty({ preset: 'custom', levels });
}
/** F7-0(결정 #327): 임금 손잡이 후보 값 — 실험 안에서만 KNOBS Hard 값을 덮어쓴다 */
const numEnv = (k: string) => (env[k] != null && env[k] !== '' ? Number(env[k]) : null);
export const WAGE_TEST = { wageDrift: numEnv('WAGE_DRIFT'), laborMul: numEnv('LABOR_MUL') };
if (WAGE_TEST.wageDrift != null || WAGE_TEST.laborMul != null) {
  for (const v of [WAGE_TEST.wageDrift, WAGE_TEST.laborMul]) if (v != null && !(Number.isFinite(v) && v > 0)) throw new Error(`WAGE_DRIFT·LABOR_MUL은 양수 배수다(받은 값 ${v})`);
  if (WAGE_TEST.wageDrift != null && WAGE_TEST.wageDrift < 1) throw new Error(`WAGE_DRIFT는 1 이상(실효 연 배수, 받은 값 ${WAGE_TEST.wageDrift})`);
  KNOBS['finance.wageDrift'] = { ...KNOBS['finance.wageDrift']!, hard: WAGE_TEST.wageDrift == null ? 1 : Math.round(((WAGE_TEST.wageDrift - 1) / BASE_WAGE_DRIFT_V16) * 1e9) / 1e9 }; // [결정 #330] 실효 연 배수 → 기본 상승률의 배수
  KNOBS['finance.laborMul'] = { ...KNOBS['finance.laborMul']!, hard: WAGE_TEST.laborMul ?? 1 };
}
const wageOn = WAGE_TEST.wageDrift != null || WAGE_TEST.laborMul != null;
/** [단계 T 차례 2 · BAL] 재난 · 사고 이벤트 빈도 — 실험 안에서만 `incidents.eventChance`의 Hard 값을 이 배수로, 다른 `incidents.*` 손잡이의 Hard는 1로 두고
 *  사고 영역만 어려움(3)인 난이도로 돈다 → 이벤트 확률만 움직인다(피해 크기 · 기간 · 증류기 정지 개월은 Normal 그대로). WAGE_DRIFT와 같은 꼴 */
export const INCIDENT_CHANCE = numEnv('INCIDENT_CHANCE');
const incOn = INCIDENT_CHANCE != null;
if (incOn) {
  if (!(Number.isFinite(INCIDENT_CHANCE) && INCIDENT_CHANCE! >= 0)) throw new Error(`INCIDENT_CHANCE는 0 이상 배수다(받은 값 ${env.INCIDENT_CHANCE})`);
  for (const id of Object.keys(KNOBS)) if (id.startsWith('incidents.')) KNOBS[id as keyof typeof KNOBS] = { ...KNOBS[id as keyof typeof KNOBS]!, hard: id === 'incidents.eventChance' ? INCIDENT_CHANCE! : 1 };
}
/** F7-B(P-MGT-55): 후보 값 파일들을 읽어 KNOBS를 덮어쓴 행 수 · 파일 목록 — 없으면 null */
export const KNOB_CAND = loadKnobCandidates(env.KNOB_CAND);
export function loadKnobCandidates(list: string | undefined, knobs: typeof KNOBS = KNOBS, read: (f: string) => string = (f) => readFileSync(f, 'utf8')): { rows: number; files: string[] } | null {
  if (list == null || list === '') return null;
  if (wageOn && knobs === KNOBS) throw new Error('KNOB_CAND와 WAGE_DRIFT·LABOR_MUL은 함께 쓰지 않는다 — 임금 후보는 KNOB_CAND 파일에 넣는다');
  if (incOn && knobs === KNOBS) throw new Error('KNOB_CAND와 INCIDENT_CHANCE는 함께 쓰지 않는다 — 사고 영역 후보는 KNOB_CAND 파일에 넣는다');
  const files = list.split(',').map((f) => f.trim()).filter(Boolean);
  const seen = new Map<string, string>();
  for (const f of files) {
    const j = JSON.parse(read(f)) as Record<string, { easy?: unknown; hard?: unknown }>;
    for (const [id, v] of Object.entries(j)) {
      if (!(id in knobs)) throw new Error(`KNOB_CAND ${f}: 손잡이 ${id}가 KNOBS에 없다`);
      if (seen.has(id)) throw new Error(`KNOB_CAND: ${id}가 ${seen.get(id)}와 ${f}에 두 번 있다`);
      for (const k of ['easy', 'hard'] as const) if (typeof v[k] !== 'number' || !Number.isFinite(v[k] as number) || (v[k] as number) < 0) throw new Error(`KNOB_CAND ${f}: ${id}.${k}는 0 이상의 수(받은 값 ${String(v[k])})`);
      knobs[id] = { ...knobs[id]!, easy: v.easy as number, hard: v.hard as number };
      seen.set(id, f);
    }
  }
  return { rows: seen.size, files };
}
/** 이 실행의 실험 난이도(없으면 undefined). 임금 판이면 금융만 어려움(3) */
export const DIFF = difficultyFromEnv() ?? (wageOn || incOn ? difficultyFromEnv(`custom:2222${incOn ? 3 : 2}${wageOn ? 3 : 2}`) : undefined);
if (incOn && DIFF && DIFF.levels.incidents !== 3) throw new Error('INCIDENT_CHANCE는 사고 영역이 어려움(3)일 때만 먹는다 — DIFF의 다섯째 자리를 3으로');
if (wageOn && DIFF && DIFF.levels.finance !== 3) throw new Error('WAGE_DRIFT·LABOR_MUL은 금융 영역이 어려움(3)일 때만 먹는다 — DIFF의 마지막 자리를 3으로');

/**
 * 샌드박스 판(`newGame` — 난이도 그릇이 없다, #314는 캠페인 설정)에 실험 난이도를 넣는다. 시작 직원 급여는 인건비 배수로 다시 정한다
 * (`newScenario`와 같은 규칙 — 배수 1이면 건너뛴다). DIFF가 없으면 s를 그대로 돌려준다
 */
export function applyDifficulty(s: GameState, d: DifficultyConfig | undefined = DIFF): GameState {
  if (!d) return s;
  s.difficulty = d;
  if (laborMul(s) !== 1) for (const x of s.hr.staff) x.salary = salaryFor(x.role, x.stats, x.level, staffLaborCost(s));
  return s;
}
