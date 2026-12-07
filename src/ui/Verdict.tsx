import { useState } from 'react';
import { bestVerdict, GRADE, lateGoalsOf, monthLabel, rulesVersionOf, timelineOf, type GameState, type GoalCheck } from '../sim';
import { GRADE_NOTE } from './gradeHints'; // 결정 #339 결과 화면 문구(MGT)
import { winLabel } from './winLabel'; // F5c-2 승리 채널 문구
import { MILESTONES } from '../sim/content/milestones';
import { useGame } from '../store/game';
import { won } from './format';
import { Badge, Button, Card } from './kit';

// 결과 화면 — 옛 판(legacy-v15)은 15년 목표 판정(MVP §3, skeleton S-9), 새 캠페인(v16)은 캠페인 승리 달의 성과 판정([결정 #308·#324] — heritage/failed만, 승리 뒤에도 계속 운영).
// 확인하면 목표 없이 계속 운영(샌드박스)

// 등급제 (#263 ①안): 버티고 순자산을 채우면 플래그십 없이도 "달성"(B) — 플래그십까지면 헤리티지(A·S)
const TITLE = { heritage: '헤리티지 달성', achieved: '목표 달성 — 플래그십 없이', missed: '목표 일부 미달', failed: '실패' } as const;
const CHECK_LABEL: Record<GoalCheck['id'], string> = { survive: '파산하지 않는다', flagship: '12년 숙성 플래그십을 병입해 판다', netWorth: '순자산 목표' };
/** 새 캠페인(v16): 순자산은 승리 조건이 아니라 등급 기준(#308·#324) — 칸 머리글·줄 이름을 바꿔 승패처럼 읽히지 않게(플레이테스트 준비 점검 §7.23 #3) */
const CHECK_LABEL_V16: Record<GoalCheck['id'], string> = { survive: '파산하지 않았다', flagship: '12년 싱글 몰트를 유상 출하했다(승리)', netWorth: '순자산 — 등급 기준(승리 조건 아님)' };

/**
 * 새 캠페인(v16) S 등급 조건 세 줄 (6차 판 뒤 PM 배정 — 옛 칸은 "순자산 / 등급 기준 24억 (S는 ×1.5)" 한 줄이라 S에 실제로 필요한 36억과 품질·인지도 조건이 작은 글씨에만 있었다. S = 셋 모두, `judgeWin`).
 * 판정 결과(verdict)에 남은 값만 읽는다
 */
/** [결정 #407] 결과 화면 풀이 — 「S 순자산 기준 = 기본 b + 12년 적격 뒤 n개월 미룸 × k」. 미룬 몫이 없거나 옛 판정이면 null */
/**
 * [결정 #433] 「명작」 한 줄 — 「「제품」(표기 n년) 첫 출하 · 2041년 3월」. 칭호가 없으면 null.
 * MGT `progress.ts judgeMasterpiece`가 쓴 `progress.masterpiece`만 읽는다(등급과 따로 — 등급은 승리 달 첫 판정 하나)
 */
export function masterpieceLine(s: GameState): string | null {
  const m = s.progress.masterpiece;
  if (!m) return null;
  const name = s.commerce.products.find((p) => p.id === m.productId)?.name ?? m.productId;
  return `「${name}」(표기 ${m.ageYears}년) 첫 출하 · ${monthLabel(s.startYear, m.month - 1)}`;
}

/** [결정 #433] 명작 조건 두 줄 — 받은 달의 값(품질 · 인지도). 순자산은 보지 않는다 */
export function masterpieceRows(s: GameState): { id: string; label: string; ok: boolean; text: string }[] {
  const m = s.progress.masterpiece;
  if (!m) return [];
  return [
    { id: 'm-quality', label: `표기 ${m.ageYears}년 제품 품질`, ok: m.quality >= GRADE.sFlagshipQuality, text: `${m.quality.toFixed(1)} / 조건 ${GRADE.sFlagshipQuality}` },
    { id: 'm-awareness', label: '브랜드 인지도', ok: m.awareness >= GRADE.sAwareness, text: `${(m.awareness * 100).toFixed(1)}% / 조건 ${GRADE.sAwareness * 100}%` },
  ];
}

function delayLine(s: GameState, v: NonNullable<GameState['progress']['verdict']>): string | null {
  const sc = s.scenario;
  if (!sc || v.sNetWorthTarget == null) return null;
  const base = GRADE.sNetWorthV16[sc.tierId];
  const k = GRADE.sDelayPerMonthV16[sc.tierId];
  if (base == null || !k || v.sNetWorthTarget <= base) return null;
  const n = Math.round((v.sNetWorthTarget - base) / k);
  return `S 순자산 기준 ${won(v.sNetWorthTarget)} = 기본 ${won(base)} + 12년 원액을 출하할 수 있게 된 뒤 ${n}개월 미뤄 ${n} × ${won(k)} — 미룬 만큼 기준이 오른다`;
}

export function sGradeRows(v: NonNullable<GameState['progress']['verdict']>): { id: string; label: string; ok: boolean; text: string }[] {
  const nwTarget = v.sNetWorthTarget ?? (v.checks.find((c) => c.id === 'netWorth')?.target ?? 0) * GRADE.sNetWorthRatio; // [결정 #393] v16은 판정이 적은 규모별 S 문턱
  const q = v.flagshipQuality ?? v.checks.find((c) => c.id === 'flagship')?.value;
  const aw = v.awareness ?? 0;
  return [
    { id: 's-networth', label: '순자산', ok: (v.netWorth ?? 0) >= nwTarget, text: `${won(v.netWorth ?? 0)} / S 조건 ${won(nwTarget)}` },
    { id: 's-quality', label: '12년 싱글 몰트 품질', ok: (q ?? 0) >= GRADE.sFlagshipQuality, text: `${q != null ? q.toFixed(1) : '—'} / S 조건 ${GRADE.sFlagshipQuality}` },
    { id: 's-awareness', label: '브랜드 인지도', ok: aw >= GRADE.sAwareness, text: `${(aw * 100).toFixed(1)}% / S 조건 ${GRADE.sAwareness * 100}%` },
  ];
}

function checkText(c: GoalCheck, legacy = true): string {
  if (c.id === 'netWorth') return legacy ? `${won(c.value ?? 0)} / 목표 ${won(c.target ?? 0)}` : `${won(c.value ?? 0)} / 성과 기준 ${won(c.target ?? 0)} (S 조건은 아래 줄)`;
  if (c.id === 'flagship') return c.ok ? `품질 ${c.value ?? '—'}` : '아직 없음';
  return c.ok ? '버텼다' : '게임이 끝났다';
}

/**
 * [P-ARCH-94 (나)] 결과 카드를 전체로 보일 달인가 — 닫지 않은 판정의 판정 달, 또는 닫지 않은 명작을 받은 달. 그 뒤로는 한 줄 띠로 접는다.
 * 달로만 정한다(세이브 필드 없음). `verdict.month` · `masterpiece.month`는 그 달 결산이 적은 경과 개월(= 그 달 동안의 s.month)
 */
export function verdictFresh(s: GameState): boolean {
  const v = bestVerdict(s);
  const m = s.progress.masterpiece;
  return (!!v && !v.acknowledged && v.month >= s.month) || (!!m && !m.acknowledged && m.month >= s.month);
}

export function Verdict({ s, onNewGame }: { s: GameState; onNewGame: () => void }) {
  const dispatch = useGame((g) => g.dispatch);
  const [open, setOpen] = useState(false); // [P-ARCH-94] 접힌 띠에서 「결과 보기」로 펼침(훅은 조기 반환 앞)
  // [결정 #433] 등급은 승리 달 첫 판정 하나(bestVerdict = verdict). 「명작」을 받고 아직 닫지 않았으면 맨 위에 칭호 칸을 보인다
  const v = bestVerdict(s);
  if (!v) return null;
  const mp = s.progress.masterpiece && !s.progress.masterpiece.acknowledged ? masterpieceLine(s) : null;
  // [결정 #435] 15년 이상 제품으로 이긴 판은 승리 달에 명작도 받는다 — 두 화면을 따로 띄우지 않고 한 화면에 함께(명작 칸 위 · 승리 판정 아래), 버튼 하나로 둘 다 닫는다(acknowledgeVerdict)
  const withWin = !!mp && !v.acknowledged;
  const sameLot = !!mp && s.progress.masterpiece!.lotId === s.progress.win?.lotId;
  const ending = s.progress.ending;
  const legacy = rulesVersionOf(s) === 'legacy-v15';
  // 다음 목표 — 아직 결과가 없고, 앞 목표를 기다리지 않으며(18년은 15년 뒤), 기한이 남은 후반 목표 두 개까지(제목 앞부분)
  const doneIds = new Set((s.progress.lateGoals ?? []).map((g) => g.id));
  const nextGoals = lateGoalsOf(s).filter((g) => !doneIds.has(g.id) && (g.opens === 'win' || 'month' in g.opens) && (g.byMonth == null || s.month + 1 <= g.byMonth)).slice(0, 2).map((g) => g.title.split(' — ')[0]!);
  const title = `${s.distilleryName} — ${mp ? (withWin ? `${TITLE[v.result]} · 「명작」 칭호` : '「명작」 칭호') : TITLE[v.result]}`;
  const goOn = s.status === 'running' && <Button variant="primary" onClick={() => dispatch({ type: 'acknowledgeVerdict' })}>{nextGoals.length ? `계속 운영 — 다음 목표: ${nextGoals.join(' · ')}` : '계속 운영 (목표 없이)'}</Button>;
  // [P-ARCH-94 (나) · 오너 2026-11-29] 전체 카드는 판정 달(명작은 받은 달)에만 — 다음 달부터는 닫지 않았어도 한 줄 띠로 접는다(10차: 승리 뒤 3개월 동안 620px 카드가 모든 탭 위에 남았다).
  // 접힘은 달로만 정한다(세이브 필드 없음 — `verdict.month` · `masterpiece.month`는 그 달 결산이 적은 「다음 경과 개월」이라 그 달 동안 s.month와 같다). [결과 보기]로 그 자리에서 펼친다
  const fresh = verdictFresh(s);
  if (!fresh && !open) {
    return (
      <section aria-label="결과" className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm dark:border-amber-700 dark:bg-amber-950/40">
        <span className="font-semibold">{mp ? '🏅 ' : ''}{title}</span>
        <span className="text-stone-600 dark:text-stone-300">등급 <b>{v.grade ?? '—'}</b></span>
        <Button small variant="ghost" onClick={() => setOpen(true)}>결과 보기 ▾</Button>
        {goOn}
      </section>
    );
  }
  return (
    // [P-ARCH-94 (가)] 닫는 버튼을 카드 머리에도 — 맨 아래까지 내리지 않아도 닫힌다
    <Card title={title} actions={<div className="flex flex-wrap items-center gap-2">{open && !fresh && <Button small variant="ghost" onClick={() => setOpen(false)}>접기 ▴</Button>}{goOn}</div>}>
      {mp && (
        <section className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-700 dark:bg-amber-950" aria-label="명작">
          <div className="font-semibold text-amber-900 dark:text-amber-200">🏅 명작 — {mp}</div>
          <p className="text-xs text-stone-600 dark:text-stone-300">{sameLot ? '표기 15년 이상 원액으로 승리해 함께 받는 칭호다.' : '승리 뒤 표기 15년 이상 원액을 처음 팔아 받는 칭호다.'} 등급(아래 {v.grade ?? '—'})과 따로 — 등급은 승리한 달에 한 번 매긴다.</p>
          <ul className="mt-1 space-y-0.5">
            {masterpieceRows(s).map((r) => (
              <li key={r.id} className="flex items-baseline justify-between gap-3"><span><span aria-hidden>{r.ok ? '✅' : '◇'}</span> {r.label}</span><span className="tabular-nums text-stone-600 dark:text-stone-300">{r.text}</span></li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-[auto_1fr_1fr]">
        <div className="flex flex-col items-center justify-center rounded-lg border border-stone-200 px-6 py-3 dark:border-stone-700">
          <div className="text-xs text-stone-500">등급</div>
          <div className="text-4xl font-bold tabular-nums">{v.grade ?? '—'}</div>
          <div className="text-xs text-stone-500">{monthLabel(s.startYear, v.month - 1)} {s.progress.win ? winLabel(s.progress.win) : '판정'}</div>
        </div>
        <section>
          <h3 className="mb-1 text-sm font-semibold">{legacy ? '목표' : '승리'}</h3>
          <ul className="space-y-1 text-sm">
            {v.checks.filter((c) => legacy || c.id !== 'netWorth').map((c) => (
              <li key={c.id} className="flex items-baseline justify-between gap-3">
                <span><span aria-hidden>{c.ok ? '✅' : '❌'}</span> {(legacy ? CHECK_LABEL : CHECK_LABEL_V16)[c.id]}</span>
                <span className="tabular-nums text-stone-600 dark:text-stone-300">{checkText(c, legacy)}</span>
              </li>
            ))}
          </ul>
          {!legacy && (
            <>
              {/* 6차 판 뒤(PM 배정): 순자산 칸을 "등급 S 조건"으로 — 세 조건을 모두 채우면 S, 하나라도 모자라면 A(승리 조건은 위 한 줄뿐) */}
              <h3 className="mb-1 mt-3 text-sm font-semibold">등급 S 조건 <span className="font-normal text-stone-500">— 셋 다 채우면 S, 아니면 A</span></h3>
              <p className="mb-1 text-xs text-stone-500">{GRADE_NOTE.meaning}</p>
              <ul className="space-y-1 text-sm">
                {sGradeRows(v).map((r) => (
                  <li key={r.id} className="flex items-baseline justify-between gap-3">
                    <span><span aria-hidden>{r.ok ? '✅' : '◇'}</span> {r.label}</span>
                    <span className="tabular-nums text-stone-600 dark:text-stone-300">{r.text}</span>
                  </li>
                ))}
              </ul>
              {/* 결정 #339 — 등급은 승리 순간의 성적표 · 성과 기준은 15년 기준이라는 맥락(값·판정식은 단계 T) — 순자산 미달일 때만 */}
              {!sGradeRows(v).find((r) => r.id === 's-networth')!.ok && <p className="mt-1 text-xs text-stone-500">{GRADE_NOTE.netWorthShort}</p>}
              {/* [결정 #407] 승리를 미룬 만큼 오른 문턱 — 판정에 적힌 문턱에서 기본값을 빼 미룬 개월을 거꾸로 센다(MGT: (문턱 − 기준) ÷ k) */}
              {delayLine(s, v) && <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">⏳ {delayLine(s, v)}</p>}
            </>
          )}
          <p className="mt-2 text-xs text-stone-500">
            순자산 = 지금 정리하면 받는 돈(현금 − 대출 + 매출채권 + 원액 현물가 + 재고 원가).{!legacy && <> {GRADE_NOTE.once}</>}{legacy && <> 브랜드 인지도 {(v.awareness * 100).toFixed(1)}%.
            S등급: 목표 달성 + 순자산 목표의 {GRADE.sNetWorthRatio}배 + 플래그십 품질 {GRADE.sFlagshipQuality}↑ + 인지도 {GRADE.sAwareness * 100}%↑</>}
          </p>
          {v.result === 'achieved' && <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">순자산 목표를 채웠다. 12년 플래그십까지 냈다면 헤리티지(A·S) — 다음 판에는 가장 오래된 통을 "플래그십 예비"로 남겨 두라.</p>}
          {ending && <p className="mt-1 text-sm text-rose-700 dark:text-rose-400">끝난 이유: {ending.reason === 'bankrupt' ? '파산' : ending.reason === 'licenseRevoked' ? '면허 취소' : '해임'} ({monthLabel(s.startYear, ending.month)})</p>}
        </section>
        <section>
          <h3 className="mb-1 text-sm font-semibold">연표</h3>
          <ol className="space-y-0.5 text-sm">
            {timelineOf(s).map((m) => (
              <li key={m.id} className="flex justify-between gap-3">
                <span>{MILESTONES[m.id].nameKo}{m.value != null ? ` (품질 ${m.value})` : ''}</span>
                <span className="tabular-nums text-stone-500">{monthLabel(s.startYear, m.month)}</span>
              </li>
            ))}
            {!timelineOf(s).length && <li className="text-stone-500">기록 없음</li>}
          </ol>
        </section>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {/* [#388 ① G3 · #389] 12년 출하는 "장의 끝" — 후반 목표가 있으면 다음 목표를 버튼에 잇는다(MGT 확인). 없으면(옛 판) 그대로 */}
        {goOn}
        <Button onClick={onNewGame}>새 게임</Button>
        {v.result === 'heritage' && <Badge tone="good">내가 이 위스키를 키웠다</Badge>}
      </div>
    </Card>
  );
}
