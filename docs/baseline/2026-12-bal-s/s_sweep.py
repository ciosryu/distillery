#!/usr/bin/env python3
"""S 문턱 정적 재평가 — mgt-x0r #G 줄(판정 달 v.nw · v.q · v.aw · v.sTarget)로, 봇 행동은 그대로 둔 채 문턱만 바꿔 S 판 수를 다시 센다.
쓰는 법: python3 s_sweep.py [<B0 b0 폴더> <이 폴더 raw>] (인자 없으면 저장소 경로)
v.sTarget = base + k × 미룬 개월 → 미룬 개월 = (sTarget − base) / k. 새 문턱 = base' + k' × 미룬 개월."""
import json, sys, glob, os, statistics as st
HERE = os.path.dirname(os.path.abspath(__file__))
B0 = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "../2026-12-bal-b0/b0")
BS = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "raw")
BASE = {'standard': 2.0e9, 'micro': 2.55e9}; K = {'standard': 2.5e7, 'micro': 3.2e7}
def load(path):
    out = {}
    for l in open(path, encoding='utf-8'):
        if not l.startswith('#G '): continue
        g = json.loads(l[3:]); out.setdefault(g['pol'], []).append(g)
    return out
bots = {}  # (name, tier) -> list of g
for tier in ('standard', 'micro'):
    for tag, name in (('X0', 'X0'), ('X0R', 'X0-R'), ('X0Rup', '증산 X0-R'), ('X0RD', 'X0RD')):
        d = load(f'{B0}/x0r-{tag}-{tier}.txt'); bots[(name, tier)] = sum(d.values(), [])
    for pol, gs in load(f'{BS}/g-X-{tier}.txt').items(): bots[(pol, tier)] = gs
def S(gs, tier, base=None, k=None, q=80, aw=0.2):
    n = 0
    for g in gs:
        v = g.get('v')
        if not v or v.get('nw') is None: continue
        dm = round((v['sTarget'] - BASE[tier]) / K[tier])
        t = (base if base is not None else BASE[tier]) + (k if k is not None else K[tier]) * dm
        if v['nw'] >= t and (v.get('q') or 0) >= q and v['aw'] >= aw: n += 1
    return n
ORDER = ['X0', 'X0-R', '증산 X0-R', 'X0RD', 'X12F', 'X13F', 'X22F', 'X7F']
def row(tier, **kw): return [S(bots[(b, tier)], tier, **kw) if (b, tier) in bots else None for b in ORDER]
if __name__ == '__main__':
    print('봇 판 수:', {f'{b}/{t}': len(v) for (b, t), v in bots.items()})
    for tier in ('standard', 'micro'):
        print(f'\n## {tier} — 지금 규칙 재현:', row(tier))
        # 판정 정보: 미룬 개월 · q · aw 분포
        for b in ORDER:
            gs = [g for g in bots.get((b, tier), []) if g.get('v')]
            if not gs: continue
            dm = [round((g['v']['sTarget'] - BASE[tier]) / K[tier]) for g in gs]
            r = [g['v']['nw'] / g['v']['sTarget'] for g in gs]
            q = [g['v'].get('q') or 0 for g in gs]; a = [g['v']['aw'] for g in gs]
            print(f'  {b}: 승리 {len(gs)} · 미룸 중앙 {st.median(dm)} (>0 {sum(x>0 for x in dm)}) · ÷문턱 중앙 {st.median(r):.2f} · q 최소/중앙 {min(q):.1f}/{st.median(q):.1f} · q≥85 {sum(x>=85 for x in q)} · q≥88 {sum(x>=88 for x in q)} · aw 최소 {min(a):.2f}')
        print('  문턱(억) | ' + ' | '.join(ORDER))
        rng = range(14, 31) if tier == 'standard' else range(18, 37)
        for b in rng: print(f'  {b:>4} | ' + ' | '.join(str(x) for x in row(tier, base=b * 1e8)))
        for q in (80, 85, 88, 89, 90):
            print(f'  품질 ≥ {q} (문턱 그대로) |', ' | '.join(str(x) for x in row(tier, q=q)))
        for kk in (0, 0.5, 2):
            print(f'  k × {kk} |', ' | '.join(str(x) for x in row(tier, k=K[tier] * kk)))
