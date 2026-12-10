#!/usr/bin/env python3
"""차례 6 확인 — 안 (4)(Hard laborMul 1.0 + wageDrift 1.5)를 확인 시드 81 ~ 120에서. 읽는 법은 README에 측정 전 고정.
재현: 120시드 판의 시드 1 ~ 80 = t6-80 raw(Normal · 지금 Hard는 #498 = 안 (3) 파일 · 안 (4)).
쓰는 법: python3 t6_120.py"""
import json, os, statistics as st, math
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, 'raw'); T80 = os.path.join(H, '..', '2026-12-bal-t6-80', 'raw')
def lines(p): return [l for l in open(p, encoding='utf-8') if l.startswith('#G ')]
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in lines(p)}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
runs = {'Normal': ('x0r-X0RD-normal-standard-120.txt', 'x0r-X0RD-normal-standard-80.txt'),
        '지금 Hard (#498 = 안 (3))': ('x0r-X0RD-hard-standard-120.txt', 'x0r-X0RD-hard3-standard-80.txt'),
        '안 (4) 인건비 1.0 + 임금 ×1.5': ('x0r-X0RD-hard5-labor1.0-wage1.5-standard-120.txt', 'x0r-X0RD-hard5-labor1.0-wage1.5-standard-80.txt')}
D = {k: load(f'{R}/{f}') for k, (f, _) in runs.items()}
print('## 재현 — 120시드 판의 시드 1 ~ 80 = t6-80 raw')
proj = lambda g: (g.get('status'), g.get('endMonth'), g['nwEnd'], g.get('retail'), (g.get('v') or {}).get('nw'), (g.get('v') or {}).get('month'), (g.get('v') or {}).get('grade'))
for k, (f, old) in runs.items():
    o = load(f'{T80}/{old}'); a = D[k]
    full = all(json.dumps(a[s], sort_keys=True) == json.dumps(o[s], sort_keys=True) for s in o)
    same = all(proj(a[s]) == proj(o[s]) for s in o)
    print(f'- {k}: 결과 {"같음" if same else "**다름**"} · #G 줄 전체 {"같음" if full else "다름"} ({len(o)}시드 · `t6-80/raw/{old}`)')
print()
N = D['Normal']; HB = {s for s, x in D['지금 Hard (#498 = 안 (3))'].items() if BK(x)}
print('## X0RD 표준 — 반쪽별 · 문턱(반쪽 40판: 파산 ≤ 그 반쪽 Normal + 6 · 승리 ≥ 32 / 같은 비율)')
print('| 갈래 | 시드 | 파산 | 파산 달 범위 | 승리 도달 | S | 판정 순자산 중앙(억) | 180개월 평균(억) | N − H 짝 차(억 · t) | 지금 Hard 대비 살린 판 · 새 파산 | 문턱 |')
print('|---|---|---|---|---|---|---|---|---|---|---|')
for k, a in D.items():
    for lab, ss in (('1 ~ 40', range(1, 41)), ('41 ~ 80', range(41, 81)), ('**81 ~ 120 (판정)**', range(81, 121)), ('1 ~ 120', range(1, 121))):
        g = [a[s] for s in ss]; n = [N[s] for s in ss]
        bk = sorted(x.get('endMonth') for x in g if BK(x)); w = [x for x in g if W(x)]
        nbs = sum(map(BK, n)); gap = [(N[s]['nwEnd'] - a[s]['nwEnd']) / 1e8 for s in ss]
        cb = {s for s in ss if BK(a[s])}; hb = HB & set(ss)
        pair = '—' if k != '안 (4) 인건비 1.0 + 임금 ×1.5' else f'{len(hb - cb)} · {len(cb - hb)}'
        ok = '—'
        if k != 'Normal':
            lim = nbs + round(6 * len(g) / 40); wl = round(32 * len(g) / 40)
            ok = f"파산 {len(bk)} ≤ {lim} {'O' if len(bk) <= lim else 'X'} · 승리 {len(w)} ≥ {wl} {'O' if len(w) >= wl else 'X'}"
        md = f"{st.median(x['v']['nw'] for x in w) / 1e8:.2f}" if w else '—'
        print(f"| {k} | {lab} | {len(bk)} | {(f'{bk[0]} ~ {bk[-1]}') if bk else '—'} | {len(w)} | {sum((x['v'] or {}).get('grade') == 'S' for x in w)} | {md} | {st.mean(x['nwEnd'] for x in g) / 1e8:.2f} | {'—' if k == 'Normal' else f'{st.mean(gap):+.2f} ({t(gap):+.1f})'} | {pair} | {ok} |")
