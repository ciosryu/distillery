// [결정 #444 ④ · P-ARCH-97] 바닥 의뢰 측정 (PROD) — P8(mvp-human.ts) 끼움 자리 afterMonth만 쓴다. 규칙 · 봇 행동은 바꾸지 않는다.
//   ONLY=X0 TIER=standard npx tsx scripts/experiments/prod-commission-floor.ts 40 180   (RULES=legacy 옛 판)
// 판마다 `#CF {…}` 한 줄: 108개월 전에 받은 의뢰 달(확률) · 바닥 의뢰 달(QF) · 의뢰 목표 결과. 끝에 요약 한 줄.
// X0 봇은 의뢰를 채우지 않는다 → 목표 결과는 늘 missed. 이 측정이 보이는 것은 「의뢰가 오는가」(기회)이지 「이루는가」가 아니다
import { setP8Hooks } from './p8Hooks';
import type { GameState } from '../../src/sim';

interface Rec { seed: number; prob: number[]; floor?: number; goal?: string }
const recs = new Map<string, Rec>();
const key = (p: { name: string }, seed: number) => `${p.name}:${seed}`;

setP8Hooks({
  afterMonth: (s: GameState, p: { name: string }, _m: number, seed: number) => {
    const k = key(p, seed);
    const r = recs.get(k) ?? { seed, prob: [] };
    recs.set(k, r);
    const month = s.month - 1; // afterMonth: 결산이 끝나 s.month가 하나 올라간 뒤
    if (month >= 108) return;
    for (const c of s.commerce.commissions) {
      if (c.id.startsWith('QF')) r.floor ??= month;
      else if (!r.prob.includes(c.expiresMonth - 6)) r.prob.push(c.expiresMonth - 6);
    }
    const g = (s.progress.midGoals ?? []).find((x) => x.id === 'commission_done');
    if (g) r.goal = `${g.result}@${g.month}`;
    if (month === 107) console.log(`#CF ${JSON.stringify({ policy: p.name, seed, prob: r.prob, floor: r.floor ?? null, goal: r.goal ?? null })}`);
  },
});

await import('./mvp-human');

const all = [...recs.values()];
const none = all.filter((r) => !r.prob.length);
const floor = all.filter((r) => r.floor != null);
console.log(`#CF-SUM 판 ${all.length} · 108 전 확률 의뢰 0건 ${none.length} · 바닥 의뢰 ${floor.length}(달 ${floor.map((r) => r.floor).join(' · ') || '—'}) · 0건 판 중 바닥이 온 판 ${none.filter((r) => r.floor != null).length}/${none.length}`);
