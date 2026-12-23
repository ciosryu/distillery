#!/usr/bin/env python3
"""꼬리 위험(XR_DISASTER=1) — X0-R 방재 없음 대 4종(XR_FACILITY=60) 같은 시드 짝.
쓰는 법: python3 dis_pair.py [<이 측정 raw 폴더> <B0 b0 폴더> <e2 raw 폴더>]
`#G dis` = { 재해 id: [일어남, 막음, 잃은 LPA, 잃은 통, 그중 적격 통, 현금 손실] }"""
import json, sys, os, statistics as st
HERE = os.path.dirname(os.path.abspath(__file__))
R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'raw-dis')
B0 = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../2026-12-bal-b0/b0')
E2 = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, '../2026-12-bal-e2/raw')
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
S = lambda g: (g.get('v') or {}).get('grade') == 'S'
NAME = {'warehouse_fire': '숙성고 화재', 'flood': '침수', 'heatwave': '폭염', 'still_breakdown': '증류기 고장', 'ferment_infection': '발효 오염', 'snowstorm': '폭설', 'cold_wave': '한파', 'mold_outbreak': '곰팡이', 'typhoon': '태풍', 'earthquake': '지진'}
BIG = 5  # 「큰 피해」 = 한 판에서 재해로 잃은 통 5개 이상
print('### 0. 끄면 같은가 — `dis`를 뺀 #G 줄 대 기존 기록\n')
for tier in ('standard', 'micro'):
    for arm, ref in (('dis', f'{B0}/x0r-X0R-{tier}.txt'), ('dis-fac60', f'{E2}/x0r-X0R-fac60-{tier}.txt')):
        a = load(f'{R}/x0r-X0R-{arm}-{tier}.txt'); b = load(ref)
        same = sum({k: v for k, v in a[s].items() if k != 'dis'} == b[s] for s in a)
        print(f'- {tier} {arm}: {same}/40 판 같음 (대조 `{os.path.relpath(ref, HERE)}`)')
print('\n### 1. 재해별 합 (40판)\n')
print('| 규모 | 갈래 | 재해 | 일어남 | 막음 | 잃은 LPA | 잃은 통 | 그중 적격 | 현금 손실(억) |')
print('|---|---|---|---|---|---|---|---|---|')
data = {}
for tier in ('standard', 'micro'):
    for arm, lab in (('dis', '없음'), ('dis-fac60', '4종')):
        d = load(f'{R}/x0r-X0R-{arm}-{tier}.txt'); data[(tier, arm)] = d
        tot = {}
        for g in d.values():
            for k, row in (g.get('dis') or {}).items():
                if k == '_multi': continue
                t = tot.setdefault(k, [0] * 6)
                for i, x in enumerate(row): t[i] += x
        for k in sorted(tot, key=lambda k: -tot[k][2]):
            t = tot[k]; print(f'| {tier} | {lab} | {NAME.get(k, k)} | {t[0]} | {t[1]} | {t[2]:,} | {t[3]} | {t[4]} | {t[5] / 1e8:.2f} |')
print('\n### 2. 큰 피해 판(재해로 잃은 통 ≥ %d) · 등급\n' % BIG)
print('| 규모 | 갈래 | 큰 피해 판 | 그중 화재 때문 | 큰 피해 판 S | 큰 피해 없는 판 S | 판당 잃은 통 중앙 · 최대 |')
print('|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for arm, lab in (('dis', '없음'), ('dis-fac60', '4종')):
        d = data[(tier, arm)]
        lost = {s: sum(r[3] for k, r in (g.get('dis') or {}).items() if k != '_multi') for s, g in d.items()}
        fire = {s: ((g.get('dis') or {}).get('warehouse_fire') or [0] * 6)[3] for s, g in d.items()}
        big = [s for s in d if lost[s] >= BIG]
        print(f'| {tier} | {lab} | {len(big)} | {sum(fire[s] >= BIG for s in big)} | {sum(S(d[s]) for s in big)}/{len(big)} | {sum(S(d[s]) for s in d if s not in big)}/{40 - len(big)} | {st.median(lost.values())} · {max(lost.values())} |')
print('\n### 3. 짝 — 방재가 바꾼 판 (없음 → 4종)\n')
print('| 규모 | 막힌 피해가 있던 판 | 그 판에서 덜 잃은 통 합 | S 잃음 · 얻음(전체) | S 잃음 · 얻음(막힌 피해 판) |')
print('|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    a = data[(tier, 'dis')]; b = data[(tier, 'dis-fac60')]
    blocked = [s for s in b if any(r[1] for k, r in (b[s].get('dis') or {}).items() if k != '_multi')]
    lc = lambda g: sum(r[3] for k, r in (g.get('dis') or {}).items() if k != '_multi')
    saved = sum(lc(a[s]) - lc(b[s]) for s in blocked)
    lost = sum(S(a[s]) and not S(b[s]) for s in a); got = sum(S(b[s]) and not S(a[s]) for s in a)
    lb = sum(S(a[s]) and not S(b[s]) for s in blocked); gb = sum(S(b[s]) and not S(a[s]) for s in blocked)
    print(f'| {tier} | {len(blocked)} | {saved} | {lost} · {got} | {lb} · {gb} |')
