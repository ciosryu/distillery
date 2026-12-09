#!/usr/bin/env python3
"""정책 D 바닥 drainMin 후보 측정([제안 P-MKT-73] (A) · PM 청 2026-12-09 · 측정만 · 수치 불변 · 손잡이 DRAIN_MIN).
X0RD × 표준 · 마이크로 × Easy · Normal · Hard × DRAIN_MIN 끔(0.6) · 0.7 · 0.8 × 시드 1 ~ 80. X0-R은 D를 안 쓰므로 바이트 같음 확인만.
적을 것(PM 고정): (i) Normal S 수 — 40시드(1 ~ 40 = 차례 5 시드) · 80시드, #491 띠(X0-R · X0RD 평균 10 ~ 13 / 40)에 견줌
(ii) 문턱 ㄴ — 같은 규칙 Normal 기준 80판(파산 ≤ N + 12 · 승리 ≥ 64) (iii) 방향 E ≥ N ≥ H (iv) 0.7 대 0.8 짝 살린 판 · 새 파산 (v) Normal 180개월 순자산 짝 차.
「바꿀 만하다」 = Hard 표준이 문턱 ㄴ(같은 규칙 Normal 기준 80판)을 넘고 · 방향 유지 · 새 파산 ≤ 1(끔 대비).
쓰는 법: python3 t_drain.py"""
import json, os, statistics as st, math, hashlib
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, 'raw'); B = os.path.join(H, '..')
def lines(p): return [l for l in open(p, encoding='utf-8') if l.startswith('#G ')]
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in lines(p)}
def sha(p): return hashlib.sha256(''.join(lines(p)).encode()).hexdigest()[:16]
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'; S = lambda g: W(g) and g['v'].get('grade') == 'S'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
F = {('standard', 'easy', '끔'): f'{R}/x0r-X0RD-easy-standard-80.txt',
     ('standard', 'normal', '끔'): f'{B}/2026-12-bal-t6-80/raw/x0r-X0RD-normal-standard-80.txt',
     ('standard', 'hard', '끔'): f'{B}/2026-12-bal-dearly/raw/x0r-X0RD-hard-standard-80.txt',
     ('standard', 'hard', '0.8'): f'{B}/2026-12-bal-dearly/raw/x0r-X0RD-hard-drain0.8-standard-80.txt',
     ('micro', 'easy', '끔'): f'{R}/x0r-X0RD-easy-micro-80.txt',
     ('micro', 'normal', '끔'): f'{B}/2026-12-bal-t6/raw80/x0r-X0RD-normal-micro-80.txt',
     ('micro', 'hard', '끔'): f'{R}/x0r-X0RD-hard-micro-80.txt'}
for tier in ('standard', 'micro'):
    for d in ('easy', 'normal', 'hard'):
        for v in ('0.7', '0.8'):
            p = f'{R}/x0r-X0RD-{d}-{tier}-d{v}-80.txt'
            if (tier, d, v) not in F and os.path.exists(p): F[(tier, d, v)] = p
F = {k: p for k, p in F.items() if os.path.exists(p)}; D = {k: load(p) for k, p in F.items()}
SS = {'1 ~ 40': range(1, 41), '41 ~ 80': range(41, 81), '1 ~ 80': range(1, 81)}
VS = ('끔', '0.7', '0.8'); DS = ('easy', 'normal', 'hard'); DN = {'easy': 'Easy', 'normal': 'Normal', 'hard': 'Hard'}
print('## 재현 · 해시(#G 줄 sha256 앞 16자)')
x = f'{R}/x0r-X0R-normal-standard-d0.8-80.txt'; xo = f'{B}/2026-12-bal-t6/raw80/x0r-X0R-normal-standard-80.txt'
if os.path.exists(x): print(f"- X0-R 표준 Normal DRAIN_MIN 0.8 = 끔(raw80): {'같음' if sha(x) == sha(xo) else '**다름**'} (`{sha(x)}`)")
for k, p in sorted(F.items()): print(f'- {k[0]} {DN[k[1]]} {k[2]}: `{sha(p)}`')
print()
print('## (i) Normal S 수 — X0RD (X0-R은 D를 안 써 그대로: 표준 7 · 마이크로 6 / 40)')
X0R_S40 = {'standard': 7, 'micro': 6}
print('| 규모 | DRAIN_MIN | S 1 ~ 40 | #491 띠 평균(X0-R · X0RD) / 40 | S 41 ~ 80 | S 1 ~ 80 |'); print('|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for v in VS:
        a = D.get((tier, 'normal', v))
        if not a: continue
        s = {k: sum(S(a[i]) for i in ss) for k, ss in SS.items()}
        print(f"| {tier} | {v} | {s['1 ~ 40']} | {(s['1 ~ 40'] + X0R_S40[tier]) / 2:.1f} {'(띠 10 ~ 13 안)' if 10 <= (s['1 ~ 40'] + X0R_S40[tier]) / 2 <= 13 else '(띠 밖)'} | {s['41 ~ 80']} | {s['1 ~ 80']} |")
print()
print('## (ii) · (iii) 프리셋 E · N · H × DRAIN_MIN (80시드 · 같은 규칙 Normal 기준)')
print('| 규모 | DRAIN_MIN | 난이도 | 파산 | 승리 | S | 판정 순자산 중앙(억) | 180개월 평균(억) | 끔 대비 짝 차(억 · t) | 끔 대비 살린 판 · 새 파산 | 문턱 ㄴ(같은 규칙 N + 12 · ≥ 64) |'); print('|---|---|---|---|---|---|---|---|---|---|---|')
dirs = []; worth = {}
for tier in ('standard', 'micro'):
    for v in VS:
        N = D.get((tier, 'normal', v)); stats = {}
        for d in DS:
            a = D.get((tier, d, v)); o = D.get((tier, d, '끔'))
            if not a: continue
            ss = SS['1 ~ 80']; g = [a[i] for i in ss]; w = [x for x in g if W(x)]
            bk = sum(map(BK, g)); med = st.median(x['v']['nw'] for x in w) / 1e8; mean = st.mean(x['nwEnd'] for x in g) / 1e8; sc = sum(map(S, g))
            stats[d] = (bk, len(w), sc, med, mean)
            pair = dif = '—'
            if v != '끔' and o:
                ob = {i for i in ss if BK(o[i])}; cb = {i for i in ss if BK(a[i])}; pair = f'{len(ob - cb)} · {len(cb - ob)}'
                dd = [(a[i]['nwEnd'] - o[i]['nwEnd']) / 1e8 for i in ss]; dif = f'{st.mean(dd):+.2f} ({t(dd):+.1f})'
            ok = '—'
            if d == 'hard' and N:
                lim = sum(BK(N[i]) for i in ss) + 12; p = bk <= lim and len(w) >= 64
                ok = f"파산 {bk} ≤ {lim} {'O' if bk <= lim else 'X'} · 승리 {len(w)} ≥ 64 {'O' if len(w) >= 64 else 'X'}"
                worth[(tier, v)] = {'ㄴ': p, 'new': (len(cb - ob) if v != '끔' and o else 0)}
            print(f'| {tier} | {v} | {DN[d]} | {bk} | {len(w)} | {sc} | {med:.2f} | {mean:.2f} | {dif} | {pair} | {ok} |')
        if len(stats) == 3:
            e, n, h = stats['easy'], stats['normal'], stats['hard']
            keep = e[3] >= n[3] >= h[3] and e[4] >= n[4] >= h[4] and e[2] >= n[2] >= h[2] and e[0] <= n[0] <= h[0]
            dirs.append((tier, v, keep, f'중앙 {e[3]:.2f} ≥ {n[3]:.2f} ≥ {h[3]:.2f} · 평균 {e[4]:.2f} ≥ {n[4]:.2f} ≥ {h[4]:.2f} · S {e[2]} ≥ {n[2]} ≥ {h[2]} · 파산 {e[0]} ≤ {n[0]} ≤ {h[0]}'))
            if (tier, v) in worth: worth[(tier, v)]['dir'] = keep
print()
print('## (iii) 방향 E ≥ N ≥ H (80시드 · 판정 순자산 중앙 · 180개월 평균 · S · 파산)')
for tier, v, keep, txt in dirs: print(f"- {tier} {v}: {'지킴' if keep else '**어김**'} — {txt}")
print()
print('## (iv) 0.7 대 0.8 — 짝(0.7 기준 · 0.8이 살린 판 · 새 파산) · 반쪽별')
print('| 규모 | 난이도 | 시드 | 0.7 파산 | 0.8 파산 | 0.8이 살린 판 · 새 파산 | 0.8 − 0.7 짝 차(억 · t) |'); print('|---|---|---|---|---|---|---|')
for tier in ('standard', 'micro'):
    for d in DS:
        a7 = D.get((tier, d, '0.7')); a8 = D.get((tier, d, '0.8'))
        if not (a7 and a8): continue
        for lab, ss in SS.items():
            b7 = {i for i in ss if BK(a7[i])}; b8 = {i for i in ss if BK(a8[i])}; dd = [(a8[i]['nwEnd'] - a7[i]['nwEnd']) / 1e8 for i in ss]
            print(f'| {tier} | {DN[d]} | {lab} | {len(b7)} | {len(b8)} | {len(b7 - b8)} · {len(b8 - b7)} | {st.mean(dd):+.2f} ({t(dd):+.1f}) |')
print()
print('## (v) Normal 180개월 순자산 짝 차(끔 대비 · 억 · t)')
for tier in ('standard', 'micro'):
    o = D.get((tier, 'normal', '끔'))
    for v in ('0.7', '0.8'):
        a = D.get((tier, 'normal', v))
        if not (a and o): continue
        out = []
        for lab, ss in SS.items():
            dd = [(a[i]['nwEnd'] - o[i]['nwEnd']) / 1e8 for i in ss]; out.append(f'{lab} {st.mean(dd):+.2f} ({t(dd):+.1f})')
        print(f'- {tier} {v}: ' + ' · '.join(out))
print()
print('## 판정(PM 고정: Hard 표준 문턱 ㄴ · 방향 유지 · 새 파산 ≤ 1)')
for v in ('0.7', '0.8'):
    w = worth.get(('standard', v))
    if not w or 'dir' not in w: continue
    ok = w['ㄴ'] and w['dir'] and w['new'] <= 1
    print(f"- DRAIN_MIN {v}: 문턱 ㄴ {'O' if w['ㄴ'] else 'X'} · 방향 {'O' if w['dir'] else 'X'} · 새 파산 {w['new']} ≤ 1 {'O' if w['new'] <= 1 else 'X'} → **{'바꿀 만하다' if ok else '바꿀 만하지 않다'}**")
