#!/usr/bin/env python3
"""MGT [제안 P-MGT-80] Hard 인건비 안 셋 — Hard 전체 위에 KNOB_CAND로 (2) wageDrift 2 → 1.5 · (2') 2 → 1.0(표준만 · 기울기) · (3) laborMul 1.1 → 1.05 + wageDrift 1.5 · (3') laborMul 1.05만 · (3'') laborMul 1.0만(X0RD 표준만 · PM 청) · X0-R · X0RD × 두 규모 × 40시드 (판정 아님).
(1) 지금 Hard = ../2026-12-bal-t6pre/raw · Normal = ../2026-12-bal-t5/raw(S는 새 문턱으로 다시 셈).
쓰는 법: python3 t6_labor.py"""
import json, os, statistics as st, math
H = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(H, '../2026-12-bal-t6pre'); T5 = os.path.join(H, '../2026-12-bal-t5/raw')
NEW = {'standard': 20.3e8, 'micro': 26.2e8}; OLD = {'standard': 20.0e8, 'micro': 25.5e8}
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def S(g, tier, rc): return W(g) and g['v'].get('grade') == 'S' and (not rc or g['v']['nw'] >= g['v']['sTarget'] + NEW[tier] - OLD[tier])
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
print('## Hard 인건비 안 — 지금 Hard(1) · (2) 임금 ×1.5 · (3) 인건비 1.05 + 임금 ×1.5 (나머지 Hard 손잡이 그대로)')
print('| 규모 | 봇 | 안 | 파산 | 파산 달 | 승리 도달 | S | 판정 순자산 중앙(억) | 180개월 평균(억) | N − H 짝 차(억 · t) | 지금 Hard 대비 간격 |')
print('|---|---|---|---|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for name, tag in (('X0-R', 'X0R'), ('X0RD', 'X0RD')):
        n = load(f'{T5}/x0r-{tag}-{tier}.txt'); base = None
        for lab, p, rc in (('Normal', f'{T5}/x0r-{tag}-{tier}.txt', True), ('(1) 지금 Hard', f'{P}/raw/x0r-{tag}-hard-{tier}.txt', False),
                           ('(2) 임금 ×1.5', f'{H}/raw/x0r-{tag}-hard2-wage1.5-{tier}.txt', False), ("(2') 임금 ×1.0", f'{H}/raw/x0r-{tag}-hard2-wage1.0-{tier}.txt', False), ("(3') 인건비 1.05만", f'{H}/raw/x0r-{tag}-hard4-labor1.05-{tier}.txt', False), ("(3'') 인건비 1.0만", f'{H}/raw/x0r-{tag}-hard4-labor1.0-{tier}.txt', False), ('(3) 인건비 1.05 + 임금 ×1.5', f'{H}/raw/x0r-{tag}-hard3-labor1.05-wage1.5-{tier}.txt', False)):
            if not os.path.exists(p): continue
            a = load(p); bk = sorted(g.get('endMonth') for g in a.values() if BK(g)); wins = [g for g in a.values() if W(g)]
            gap = [(n[k]['nwEnd'] - a[k]['nwEnd']) / 1e8 for k in n]
            if lab.startswith('(1)'): base = st.mean(gap)
            print(f"| {tier} | {name} | {lab} | {len(bk)} | {(f'{min(bk)} ~ {max(bk)}') if bk else '—'} | {len(wins)} | {sum(S(g, tier, rc) for g in a.values())} | "
                  f"{st.median(g['v']['nw'] for g in wins) / 1e8:.2f} | {st.mean(g['nwEnd'] for g in a.values()) / 1e8:.2f} | "
                  f"{'—' if lab == 'Normal' else f'{st.mean(gap):+.2f} ({t(gap):+.1f})'} | {'—' if lab in ('Normal', '(1) 지금 Hard') else f'{st.mean(gap) / base:.0%}'} |")
