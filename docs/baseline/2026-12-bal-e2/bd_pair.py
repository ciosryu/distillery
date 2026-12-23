#!/usr/bin/env python3
"""차례 2 예비 — 증류기 고장 갈래 짝 비교. log(B0) 대 off · rush, 같은 시드.
쓰는 법: python3 bd_pair.py [<B0 b0 폴더> <이 폴더 raw>] (인자 없으면 저장소 경로)"""
import json, sys, statistics as st, math
import os
HERE = os.path.dirname(os.path.abspath(__file__))
B0 = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "../2026-12-bal-b0/b0")
B2 = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "raw")
def load(p):
    d = {}
    for l in open(p, encoding='utf-8'):
        if l.startswith('#G '): g = json.loads(l[3:]); d[g['seed']] = g
    return d
def S(g): return (g.get('v') or {}).get('grade') == 'S'
def vnw(g): v = g.get('v'); return v['nw'] / 1e8 if v else None
def t(xs):
    if len(xs) < 2: return float('nan')
    sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('inf')
print('| 봇 · 규모 | 갈래 | 고장 횟수 중앙(범위) | 생산 선 달 중앙(범위) | 긴급 수리 | S | 잃음 · 얻음 | 판정 순자산 짝 차(평균 억 · t) | 180개월 순자산 짝 차(평균 억 · %) | 파산 |')
print('|---|---|---|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for tag, name in (('X0', 'X0'), ('X0R', 'X0-R'), ('X0Rup', '증산 X0-R')):
        base = load(f'{B0}/x0r-{tag}-{tier}.txt')
        for arm in ('log', 'off', 'rush'):
            d = base if arm == 'log' else load(f'{B2}/x0r-{tag}-{arm}-{tier}.txt')
            n = [g['bd']['n'] for g in d.values()]; dn = [g['bd']['down'] for g in d.values()]; ru = sum(g['bd']['rush'] for g in d.values())
            s = sum(S(g) for g in d.values()); bk = sum(g.get('status') == 'bankrupt' for g in d.values())
            if arm == 'log':
                print(f'| {name} {tier} | log(B0) | {st.median(n)} ({min(n)}~{max(n)}) | {st.median(dn)} ({min(dn)}~{max(dn)}) | {ru} | {s} | — | — | — | {bk} |'); continue
            lost = sum(S(base[k]) and not S(d[k]) for k in d); got = sum(S(d[k]) and not S(base[k]) for k in d)
            dv = [vnw(d[k]) - vnw(base[k]) for k in d if vnw(d[k]) is not None and vnw(base[k]) is not None]
            de = [(d[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in d]
            me = st.mean(base[k]['nwEnd'] for k in d) / 1e8
            print(f'| {name} {tier} | {arm} | {st.median(n)} ({min(n)}~{max(n)}) | {st.median(dn)} ({min(dn)}~{max(dn)}) | {ru} | {s} | {lost} · {got} | {st.mean(dv):+.2f} ({t(dv):+.1f}) | {st.mean(de):+.2f} ({st.mean(de)/me*100:+.1f}%) | {bk} |')
# ── 빠듯한 F-봇(X7F · D2F) — 기준 log도 이 폴더 raw/에서(B0의 P8 출력에는 #G가 없다) ──
import glob as _g
if _g.glob(os.path.join(B2, 'x0r-X7F-log-*.txt')):
    print('\n| 봇 · 규모 | 갈래 | 고장 횟수 중앙(범위) | 생산 선 달 중앙(범위) | 긴급 수리 | S | 잃음 · 얻음 | 판정 순자산 짝 차(평균 억 · t · 낮아진 판) | 180개월 순자산 짝 차(평균 억 · 낮아진 판) | 파산 | 파산 달 중앙 |')
    print('|---|---|---|---|---|---|---|---|---|---|---|')
    for tier in ('standard', 'micro'):
        for name in ('X7F', 'D2F'):
            base = load(f'{B2}/x0r-{name}-log-{tier}.txt')
            for arm in ('log', 'off', 'rush'):
                d = load(f'{B2}/x0r-{name}-{arm}-{tier}.txt')
                n = [g['bd']['n'] for g in d.values()]; dn = [g['bd']['down'] for g in d.values()]; ru = sum(g['bd']['rush'] for g in d.values())
                s = sum(S(g) for g in d.values()); bkl = [g for g in d.values() if g.get('status') == 'bankrupt']
                bm = st.median([g['endMonth'] for g in bkl]) if bkl else '—'
                head = f'| {name} {tier} | {arm} | {st.median(n)} ({min(n)}~{max(n)}) | {st.median(dn)} ({min(dn)}~{max(dn)}) | {ru} | {s} |'
                if arm == 'log': print(f'{head} — | — | — | {len(bkl)} | {bm} |'); continue
                lost = sum(S(base[k]) and not S(d[k]) for k in d); got = sum(S(d[k]) and not S(base[k]) for k in d)
                dv = [vnw(d[k]) - vnw(base[k]) for k in d if vnw(d[k]) is not None and vnw(base[k]) is not None]
                de = [(d[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in d]
                dvs = f'{st.mean(dv):+.2f} ({t(dv):+.1f} · {sum(x < 0 for x in dv)}/{len(dv)})' if dv else '—'
                print(f'{head} {lost} · {got} | {dvs} | {st.mean(de):+.2f} ({sum(x < 0 for x in de)}/40) | {len(bkl)} | {bm} |')
