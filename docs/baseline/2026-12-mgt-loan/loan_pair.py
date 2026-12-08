#!/usr/bin/env python3
"""시작 대출(LOAN=) 갈래 대 B0(시작 대출 0) — X0 · X0-R 같은 시드 짝.
쓰는 법: python3 loan_pair.py [<B0 b0 폴더> <이 폴더 raw>] (인자 없으면 저장소 경로)"""
import json, sys, os, math, statistics as st
HERE = os.path.dirname(os.path.abspath(__file__))
B0 = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../2026-12-bal-b0/b0')
R = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'raw')
def load(p): return {g['seed']: g for g in (json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ') and '"mode"' in l)}
def stat(d): return sum(1 for g in d.values() if (g.get('v') or {}).get('grade') == 'S'), sum(1 for g in d.values() if g.get('status') == 'bankrupt')
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
print('| 봇 · 규모 | 기준 S · 파산 | 3억 S · 파산 | 3억 판정 순자산 짝 차(억 · t) | 3억 180개월 짝 차(억 · t) | 5억 S · 파산 | 5억 판정 순자산 짝 차 | 5억 180개월 짝 차 |')
print('|---|---|---|---|---|---|---|---|')
for tag, name in (('X0', 'X0'), ('X0R', 'X0-R')):
    for tier, lab in (('standard', '표준'), ('micro', '마이크로')):
        b = load(f'{B0}/x0r-{tag}-{tier}.txt'); row = [f'{name} {lab}', '%d · %d' % stat(b)]
        for amt in (3, 5):
            y = load(f'{R}/x0r-{tag}-loan{amt}-{tier}.txt')
            dv = [(y[s]['v']['nw'] - b[s]['v']['nw']) / 1e8 for s in b if b[s].get('v') and y[s].get('v')]
            de = [(y[s]['nwEnd'] - b[s]['nwEnd']) / 1e8 for s in b]
            row += ['%d · %d' % stat(y), f'{st.mean(dv):+.2f} ({t(dv):+.1f})', f'{st.mean(de):+.2f} ({t(de):+.1f})']
        print('| ' + ' | '.join(row) + ' |')
