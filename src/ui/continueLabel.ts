import { lateGoalEarliest, lateGoalReachable, lateGoalsOf, monthLabel, type GameState } from '../sim';

/**
 * 결과 화면 [계속 운영] 버튼 글.
 * 다음 목표 — 아직 결과가 없고, 앞 목표를 기다리지 않으며(18년은 15년 뒤), 기한이 남은 후반 목표 가운데 [결정 #480] ② **닿는 것** 두 개까지(제목 앞부분).
 * 닿는 목표가 없으면 가장 빨리 닿는 달만 알린다 · 그것도 없으면 「목표 없이」
 */
export function continueLabel(s: GameState): string {
  const doneIds = new Set((s.progress.lateGoals ?? []).map((g) => g.id));
  const candidates = lateGoalsOf(s).filter((g) => !doneIds.has(g.id) && (g.opens === 'win' || 'month' in g.opens) && (g.byMonth == null || s.month + 1 <= g.byMonth));
  // [결정 #480] ② 닿는 목표만 「다음 목표」로 — 15년 측정 창 안에 닿지 않는 목표(11차: 승리 뒤 「15년 첫 출하」가 333개월)는 내밀지 않는다. 하나도 없으면 가장 빨리 닿는 달만 알린다(새 목표 · 보상 없음 — MGT 동의 P-ARCH-104)
  const short = (g: { title: string }) => g.title.split(' — ')[0]!;
  const nextGoals = candidates.filter((g) => lateGoalReachable(s, g)).slice(0, 2).map(short);
  const far = nextGoals.length ? null : candidates.map((g) => ({ g, e: lateGoalEarliest(s, g.id) })).find((x) => x.e) ?? null;
  const farText = far ? `${short(far.g)}: 빨라야 ${monthLabel(s.startYear, far.e!.month)}${far.e!.afterWindow ? '(15년 측정 창 뒤)' : ''}` : null;
  return nextGoals.length ? `계속 운영 — 다음 목표: ${nextGoals.join(' · ')}` : farText ? `계속 운영 — ${farText}` : '계속 운영 (목표 없이)';
}
