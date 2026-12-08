#!/usr/bin/env python3
"""T-MKT-7 비지터 센터 — 판정 봇 X0-R 같은 시드 짝(기준 = 같은 커밋 · VISITOR_AT 없음 = 0월에 지음). MGT VISITOR_AT(#1656).
쓰는 법: python3 va_pair.py [<raw 폴더>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def table(p):  # stdout 첫 표의 X0 줄: 파산 · 최저 현금 중앙값(그 달) · 최대 대출 평균 · 첫 위스키
    for l in open(p, encoding='utf-8'):
        if l.startswith('| X0'): c = [x.strip() for x in l.split('|')]; return c[3], c[4]
    return ('—',) * 2
W = lambda g: bool(g.get('v')); S = lambda g: W(g) and g['v'].get('grade') == 'S'; BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
f = lambda xs: f'{st.mean(xs):+.2f} ({t(xs):+.1f})' if len(xs) > 1 else '—'
def why(a):
    qo = no = both = aw = 0
    for g in a.values():
        if not W(g) or S(g): continue
        v = g['v']; qok = (v.get('q') or 0) >= 80; nok = v.get('sTarget') is not None and v['nw'] >= v['sTarget']
        if qok and nok: aw += 1
        elif not qok and not nok: both += 1
        elif not qok: qo += 1
        else: no += 1
    return f'{qo} / {no} / {both} / {aw}'
print('| 규모 | 비지터 센터 | 승리 판 | S | 파산 | 판정 순자산 짝 차(억 · t) | 180개월 짝 차(억 · t) | 180개월 순자산 평균 | 판정 달 짝 차 | 최저 현금 중앙값(그 달) | 최대 대출 평균 | S 못 받은 까닭: 품질만 / 순자산만 / 둘 다 / 인지도 |')
print('|' + '---|' * 12)
for tier in ('standard', 'micro'):
    base = load(f'{R}/x0r-X0R-va-none-{tier}.txt')
    for arm, lab in (('va-none', '0월(기본)'), ('va24', '24월'), ('va48', '48월'), ('va-1', '안 지음')):
        p = f'{R}/x0r-X0R-{arm}-{tier}.txt'
        if not os.path.exists(p): continue
        a = load(p); b = arm == 'va-none'
        both = [k for k in a if W(a[k]) and W(base[k])]
        dv = [(a[k]['v']['nw'] - base[k]['v']['nw']) / 1e8 for k in both]; de = [(a[k]['nwEnd'] - base[k]['nwEnd']) / 1e8 for k in a]
        dm = [a[k]['v']['month'] - base[k]['v']['month'] for k in both]
        mc, ml = table(p)
        print(f"| {tier} | {lab} | {sum(map(W, a.values()))} | {sum(map(S, a.values()))} | {sum(map(BK, a.values()))} | {'—' if b else f(dv)} | {'—' if b else f(de)} | {st.mean(g['nwEnd'] for g in a.values()) / 1e8:.2f}억 | {'—' if b or not dm else f'{st.mean(dm):+.1f}'} | {mc} | {ml} | {why(a)} |")
