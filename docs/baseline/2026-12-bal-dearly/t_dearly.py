#!/usr/bin/env python3
"""D 초반 손잡이 조사([결정 #498] X0RD 표준 Hard 예외의 남은 원인 · 측정만 · 수치 불변).
X0RD 표준 × 새 Hard(#498 값) × 시드 1 ~ 80 — 손잡이 끔(지금 Hard) · P8_POLICY_FROM 24 · 36 · 48(그 달 전에는 정책 A) · DRAIN_MIN 0.8 · 1.0(정책 D 바닥 배수, 지금 0.6).
판정: 붕괴 문턱 ㄴ 80판 꼴(파산 ≤ Normal + 12 · 승리 ≥ 64) + 지금 Hard 대비 짝 「살린 판 · 새 파산」 + 반쪽(1 ~ 40 · 41 ~ 80)별.
Normal 80 = ../2026-12-bal-t6-80/raw(재사용). 손잡이 끔 판은 t6-80 hard3(= #498 값) 80판과 #G 줄이 같아야 한다.
쓰는 법: python3 t_dearly.py"""
import json, os, statistics as st, math, hashlib
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, 'raw'); T80 = os.path.join(H, '..', '2026-12-bal-t6-80', 'raw')
def lines(p): return [l for l in open(p, encoding='utf-8') if l.startswith('#G ')]
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in lines(p)}
def sha(p): return hashlib.sha256(''.join(lines(p)).encode()).hexdigest()[:16]
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
runs = {'Normal': f'{T80}/x0r-X0RD-normal-standard-80.txt', '지금 Hard(손잡이 끔)': f'{R}/x0r-X0RD-hard-standard-80.txt'}
for k, f in (('FROM 24', 'from24'), ('FROM 36', 'from36'), ('FROM 48', 'from48'), ('DRAIN 0.8', 'drain0.8'), ('DRAIN 1.0', 'drain1.0')):
    p = f'{R}/x0r-X0RD-hard-{f}-standard-80.txt'
    if os.path.exists(p): runs[k] = p
print('## 재현 · 해시(#G 줄 sha256 앞 16자)')
ref = f'{T80}/x0r-X0RD-hard3-standard-80.txt'
print(f"- 손잡이 끔 = t6-80 hard3(#498 값): {'같음' if sha(runs['지금 Hard(손잡이 끔)']) == sha(ref) else '다름'} (`{sha(ref)}`)")
for k, p in runs.items(): print(f'- {k}: `{sha(p)}`')
print()
D = {k: load(p) for k, p in runs.items()}; N = D['Normal']; HB = {s for s, x in D['지금 Hard(손잡이 끔)'].items() if BK(x)}
print('## 80시드 — X0RD 표준 · 새 Hard')
print('| 갈래 | 시드 | 파산 | 파산 달 범위 | 승리 도달 | S | 판정 순자산 중앙(억) | 180개월 평균(억) | 지금 Hard 대비 짝 차(억 · t) | 살린 판 · 새 파산(짝) | 문턱 ㄴ(파산 ≤ Normal + 6/40 꼴 · 승리 ≥ 32/40 꼴) |')
print('|---|---|---|---|---|---|---|---|---|---|---|')
HA = D['지금 Hard(손잡이 끔)']; verdict = []
for k, a in D.items():
    for lab, ss in (('1 ~ 40', range(1, 41)), ('41 ~ 80', range(41, 81)), ('1 ~ 80', range(1, 81))):
        g = [a[s] for s in ss]; bk = sorted(x.get('endMonth') for x in g if BK(x)); w = [x for x in g if W(x)]
        nbs = sum(BK(N[s]) for s in ss); cb = {s for s in ss if BK(a[s])}; hb = HB & set(ss)
        base = k in ('Normal', '지금 Hard(손잡이 끔)')
        d = [(a[s]['nwEnd'] - HA[s]['nwEnd']) / 1e8 for s in ss]
        pair = '—' if base else f'{len(hb - cb)} · {len(cb - hb)}'
        ok = '—'
        if k != 'Normal':
            lim = nbs + round(6 * len(g) / 40); wl = round(32 * len(g) / 40); p = len(bk) <= lim and len(w) >= wl
            ok = f"파산 {len(bk)} ≤ {lim} {'O' if len(bk) <= lim else 'X'} · 승리 {len(w)} ≥ {wl} {'O' if len(w) >= wl else 'X'}"
            if lab == '1 ~ 80': verdict.append(f"{k}: 문턱 ㄴ {'넘음' if p else '못 넘음'} ({ok}) · 살린 판 · 새 파산 {pair}")
        print(f"| {k} | {lab} | {len(bk)} | {(f'{bk[0]} ~ {bk[-1]}') if bk else '—'} | {len(w)} | {sum(x['v'].get('grade') == 'S' for x in w)} | "
              f"{st.median(x['v']['nw'] for x in w) / 1e8:.2f} | {st.mean(x['nwEnd'] for x in g) / 1e8:.2f} | {'—' if base else f'{st.mean(d):+.2f} ({t(d):+.1f})'} | {pair} | {ok} |")
print()
print('- ' + '\n- '.join(verdict))
