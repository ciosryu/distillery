#!/usr/bin/env python3
"""차례 6 본 측정 — 난이도 E · N · H + 영역 단독(5영역 × Easy · Hard) × X0-R · X0RD × 표준 · 마이크로 × 40시드 · 180개월.
판정 줄([결정 #494] (C)): ① 방향 E ≥ N ≥ H(프리셋) ② 영역 단독 방향 보존(Easy ≥ N ≥ Hard) ③ 효과 없는 영역 표시 ④ Hard 붕괴 없음 = 문턱 ㄴ([결정 #497] · 파산 ≤ Normal + 6 · 승리 도달 ≥ 32 / 40) — X0RD 표준 Hard는 [결정 #498] 예외. 크기 · 간격 · 쌓임은 보고만.
Normal = 차례 5 raw(S는 새 문턱으로 다시 셈 — 봇은 문턱을 읽지 않음).
쓰는 법: python3 t6_main.py [raw 폴더]"""
import json, os, sys, statistics as st, math
H = os.path.dirname(os.path.abspath(__file__)); R = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, 'raw')
T5 = os.path.join(H, '../2026-12-bal-t5/raw')
NEW = {'standard': 20.3e8, 'micro': 26.2e8}; OLD = {'standard': 20.0e8, 'micro': 25.5e8}
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def S(g, tier, rc): return W(g) and g['v'].get('grade') == 'S' and (not rc or g['v']['nw'] >= g['v']['sTarget'] + NEW[tier] - OLD[tier])
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
DOM = [('macro', '거시'), ('taste', '취향'), ('supply', '원자재'), ('inc', '사고'), ('fin', '금융')]
BOTS = [('X0-R', 'X0R'), ('X0RD', 'X0RD')]; TIERS = ['standard', 'micro']
TH = 0.5  # 효과 세 칸(MGT 제안): 없음 = |짝 차| < 0.5억 · |t| < 2(Easy · Hard 둘 다) / 있음 = |t| ≥ 2 하나 이상 / 판별 불가 = 그 밖(차는 크나 잡음 안)
def summ(a, tier, rc):
    w = [g for g in a.values() if W(g)]
    return dict(bk=sum(map(BK, a.values())), win=len(w), s=sum(S(g, tier, rc) for g in a.values()),
                med=st.median(g['v']['nw'] for g in w) / 1e8 if w else float('nan'), mean=st.mean(g['nwEnd'] for g in a.values()) / 1e8)
flags = []
print('## ① 프리셋 E · N · H (40시드)')
print('| 규모 | 봇 | 난이도 | 파산 | 승리 도달 | S | 판정 순자산 중앙(억) | 180개월 평균(억) | 짝 차 대 Normal(억 · t) | 문턱 ㄴ(파산 ≤ N + 6 · 승리 ≥ 32) |')
print('|---|---|---|---|---|---|---|---|---|---|')
pres = {}
for tier in TIERS:
    for name, tag in BOTS:
        N = load(f'{T5}/x0r-{tag}-{tier}.txt'); rows = {'Normal': (N, True), 'Easy': (load(f'{R}/x0r-{tag}-easy-{tier}.txt'), False), 'Hard': (load(f'{R}/x0r-{tag}-hard-{tier}.txt'), False)}
        ss = {k: summ(a, tier, rc) for k, (a, rc) in rows.items()}; pres[(tier, name)] = (rows, ss)
        for k in ('Easy', 'Normal', 'Hard'):
            a = rows[k][0]; x = ss[k]; d = [(a[s]['nwEnd'] - N[s]['nwEnd']) / 1e8 for s in N]
            th = '—'
            if k == 'Hard':
                ok = x['bk'] <= ss['Normal']['bk'] + 6 and x['win'] >= 32
                exc = tier == 'standard' and name == 'X0RD'
                th = f"{'넘음' if ok else '못 넘음'} ({x['bk']} ≤ {ss['Normal']['bk'] + 6} · {x['win']} ≥ 32){' — **예외 [결정 #498]**' if exc else ''}"
                if not ok and not exc: flags.append(f'붕괴: {tier} {name} Hard 파산 {x["bk"]} · 승리 {x["win"]}')
            print(f"| {tier} | {name} | {k} | {x['bk']} | {x['win']} | {x['s']} | {x['med']:.2f} | {x['mean']:.2f} | {'—' if k == 'Normal' else f'{st.mean(d):+.2f} ({t(d):+.1f})'} | {th} |")
        e, n, h = ss['Easy'], ss['Normal'], ss['Hard']
        for key, lab in (('med', '판정 순자산 중앙'), ('mean', '180개월 평균'), ('s', 'S')):
            if not (e[key] >= n[key] >= h[key]): flags.append(f'방향: {tier} {name} {lab} E {e[key]:.2f} · N {n[key]:.2f} · H {h[key]:.2f}')
        if not (e['bk'] <= n['bk'] <= h['bk']): flags.append(f'방향(파산): {tier} {name} E {e["bk"]} · N {n["bk"]} · H {h["bk"]}')
print()
print('## ② · ③ 영역 단독 — 180개월 순자산 짝 차(대 Normal · 억 · t) · 파산')
print('| 규모 | 봇 | 영역 | Easy 짝 차 | Hard 짝 차 | Hard − Easy 짝 차(보고) | 파산 E · N · H | 방향 Easy ≥ N ≥ Hard | 효과(세 칸 · MGT 제안) |')
print('|---|---|---|---|---|---|---|---|---|')
for tier in TIERS:
    for name, tag in BOTS:
        N = load(f'{T5}/x0r-{tag}-{tier}.txt'); nb = sum(map(BK, N.values())); dsum = 0
        for dk, dl in DOM:
            E = load(f'{R}/x0r-{tag}-{dk}E-{tier}.txt'); Hd = load(f'{R}/x0r-{tag}-{dk}H-{tier}.txt')
            de = [(E[s]['nwEnd'] - N[s]['nwEnd']) / 1e8 for s in N]; dh = [(Hd[s]['nwEnd'] - N[s]['nwEnd']) / 1e8 for s in N]
            me, mh = st.mean(de), st.mean(dh); te, tt = t(de), t(dh); dsum += mh
            # 방향: 뜻 있는 차가 거꾸로면 결함(|t| ≥ 2) — 작은 거꾸로는 잡음
            bad = (me < 0 and abs(te) >= 2) or (mh > 0 and abs(tt) >= 2)
            dhe = [(Hd[s]['nwEnd'] - E[s]['nwEnd']) / 1e8 for s in N]
            none = abs(me) < TH and abs(mh) < TH and abs(te) < 2 and abs(tt) < 2
            eff = '**효과 없음**' if none else ('있음' if (abs(te) >= 2 or abs(tt) >= 2) else '판별 불가')
            if bad: flags.append(f'영역 방향 거꾸로: {tier} {name} {dl} Easy {me:+.2f}({te:+.1f}) · Hard {mh:+.2f}({tt:+.1f})')
            print(f"| {tier} | {name} | {dl} | {me:+.2f} ({te:+.1f}) | {mh:+.2f} ({tt:+.1f}) | {st.mean(dhe):+.2f} ({t(dhe):+.1f}) | {sum(map(BK, E.values()))} · {nb} · {sum(map(BK, Hd.values()))} | {'**거꾸로**' if bad else ('지킴' if me >= 0 >= mh else '지킴(잡음 안 거꾸로)')} | {eff} |")
        rows, ss = pres[(tier, name)]; Hp = rows['Hard'][0]; dp = st.mean((Hp[s]['nwEnd'] - N[s]['nwEnd']) / 1e8 for s in N)
        print(f"| {tier} | {name} | (쌓임 · 보고만) | — | 영역 Hard 합 {dsum:+.2f} 대 프리셋 Hard {dp:+.2f} | — | — | — | {('쌓임 비 ' + format(dp / dsum, '.2f')) if dsum else '—'} |")
print()
print('## 보고만 — 간격 (E − N) ÷ (N − H) (180개월 짝 평균)')
for tier in TIERS:
    for name, tag in BOTS:
        rows, ss = pres[(tier, name)]; N = rows['Normal'][0]; E = rows['Easy'][0]; Hd = rows['Hard'][0]
        en = st.mean((E[s]['nwEnd'] - N[s]['nwEnd']) / 1e8 for s in N); nh = st.mean((N[s]['nwEnd'] - Hd[s]['nwEnd']) / 1e8 for s in N)
        print(f'- {tier} {name}: E − N {en:+.2f} · N − H {nh:+.2f} · 비 {en / nh:.2f}')
print()
print('## 알릴 것')
print('\n'.join(f'- {f}' for f in flags) if flags else '- 없음(① ~ ④ 모두 지킴 · X0RD 표준 Hard 예외 제외)')
