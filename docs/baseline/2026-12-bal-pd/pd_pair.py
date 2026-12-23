#!/usr/bin/env python3
"""정책 D 다시 재기 — X0 · X0-R 같은 시드 짝(기준 = 같은 커밋 · 정책 없음).
갈래: none(기준) · D(네 범주 모두 D) · Dnofl(플래그십만 빼고 D — MGT #1304 (나)).
S 막힌 까닭: 품질(q < 80) · 순자산(nw < sTarget) · 둘 다. 인지도 문턱은 따로 셈.
쓰는 법: python3 pd_pair.py [<raw 폴더>]"""
import json, sys, os, statistics as st, math
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v'))
S = lambda g: W(g) and g['v'].get('grade') == 'S'
BK = lambda g: g.get('status') == 'bankrupt'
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
def row(lab, a, b):
    both = [k for k in a if k in b and W(a[k]) and W(b[k])]
    dv = [(a[k]['v']['nw'] - b[k]['v']['nw']) / 1e8 for k in both]
    de = [(a[k]['nwEnd'] - b[k]['nwEnd']) / 1e8 for k in a if k in b]
    dm = [a[k]['v']['month'] - b[k]['v']['month'] for k in both]
    q = [a[k]['v']['q'] for k in a if W(a[k]) and a[k]['v'].get('q') is not None]
    flip = sum(S(a[k]) != S(b[k]) for k in a if k in b)
    print(f'| {lab} | {sum(map(W, a.values()))} | {sum(map(S, a.values()))} | {flip} | {sum(map(BK, a.values()))} | {f(dv)} | {f(de)} | {st.mean(dm) if dm else 0:+.1f} | {st.median(q) if q else "—"} | {why(a)} |')
for tier in ('standard', 'micro'):
    for bot in ('X0', 'X0R'):
        p0 = f'{R}/x0r-{bot}-none-{tier}.txt'
        if not os.path.exists(p0): continue
        base = load(p0)
        print(f'\n#### {bot} · {tier}\n')
        print('| 갈래 | 승리 판 | S | S 바뀐 판 | 파산 | 판정 순자산 짝 차(억 · t) | 180개월 짝 차(억 · t) | 판정 달 짝 차 | 승리 품질 중앙 | S 못 받은 까닭: 품질만 / 순자산만 / 둘 다 / 그 밖(인지도) |')
        print('|' + '---|' * 10)
        row('정책 없음(기준)', base, base)
        for arm, lab in (('D', 'D 네 범주'), ('Dnofl', 'D 플래그십 뺌')):
            p = f'{R}/x0r-{bot}-{arm}-{tier}.txt'
            if os.path.exists(p): row(lab, load(p), base)

# 문턱 옮기기(되셈 — 수치를 바꾸지 않고 #G v로 다시 센다): S = q ≥ 80 ∧ nw ≥ sTarget + Δ ∧ 인지도 ≥ 0.2. Δ = 0이 실제 S와 같은지도 적는다
def scount(a, d):
    return sum(1 for g in a.values() if W(g) and (g['v'].get('q') or 0) >= 80 and g['v'].get('sTarget') is not None and g['v']['nw'] >= g['v']['sTarget'] + d * 1e8 and g['v'].get('aw', 0) >= 0.2)
DS = (0, 0.5, 1, 1.5, 2, 3, 4, 5)
print('\n### S 문턱 옮기기 되셈 (Δ억 — 표준 20억 · 마이크로 25.5억 + 미룸 몫 위에 더함)\n')
print('| 봇 · 규모 · 갈래 | ' + ' | '.join(f'Δ {d:+g}' for d in DS) + ' | 실제 S(Δ 0과 같아야) |')
print('|' + '---|' * (len(DS) + 2))
for bot in ('X0R', 'X0'):
    for tier in ('standard', 'micro'):
        for arm in ('none', 'D', 'Dnofl'):
            p = f'{R}/x0r-{bot}-{arm}-{tier}.txt'
            if not os.path.exists(p): continue
            a = load(p)
            print(f'| {bot} · {tier} · {arm} | ' + ' | '.join(str(scount(a, d)) for d in DS) + f' | {sum(map(S, a.values()))} |')
