#!/usr/bin/env python3
"""[결정 #497] (가) 80시드 확인 — X0RD 표준 × Normal · 지금 Hard · 안 (3)(laborMul 1.05 · wageDrift 1.5) × 시드 1 ~ 80 + PM 청 (3'') laborMul 1.0만 · (4) laborMul 1.0 + wageDrift 1.5 (판정: 붕괴 문턱 ㄴ을 80시드 같은 비율로 · 1 ~ 40 = 고른 반쪽 · 41 ~ 80 = 확인 반쪽).
앞 40시드는 기존 40시드 raw(차례 5 · t6pre · t6fin)와 #G 줄이 같아야 한다(재현 확인).
쓰는 법: python3 t6_80.py"""
import json, os, statistics as st, math
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, 'raw'); B = os.path.join(H, '..')
def lines(p): return [l for l in open(p, encoding='utf-8') if l.startswith('#G ')]
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in lines(p)}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
runs = {'Normal': ('x0r-X0RD-normal-standard-80.txt', '2026-12-bal-t5/raw/x0r-X0RD-standard.txt'),
        '지금 Hard': ('x0r-X0RD-hard-standard-80.txt', '2026-12-bal-t6pre/raw/x0r-X0RD-hard-standard.txt'),
        '안 (3)': ('x0r-X0RD-hard3-standard-80.txt', '2026-12-bal-t6fin/raw/x0r-X0RD-hard3-labor1.05-wage1.5-standard.txt'),
        "안 (3'') 인건비 1.0만": ('x0r-X0RD-hard4-labor1.0-standard-80.txt', '2026-12-bal-t6fin/raw/x0r-X0RD-hard4-labor1.0-standard.txt'),
        '안 (4) 인건비 1.0 + 임금 ×1.5': ('x0r-X0RD-hard5-labor1.0-wage1.5-standard-80.txt', None)}
runs = {k: v for k, v in runs.items() if os.path.exists(f'{R}/{v[0]}')}
print('## 재현 — 80시드 판의 시드 1 ~ 40 #G 줄 = 기존 40시드 raw')
for k, (f, old) in runs.items():
    if old is None: print(f'- {k}: 앞 40시드 raw 없음(새 후보)'); continue
    a = load(f'{R}/{f}'); o = load(f'{B}/{old}')
    full = all(json.dumps(a[s], sort_keys=True) == json.dumps(o[s], sort_keys=True) for s in o)
    proj = lambda g: (g.get('status'), g.get('endMonth'), g['nwEnd'], g.get('retail'), (g.get('v') or {}).get('nw'), (g.get('v') or {}).get('month'))
    same = all(proj(a[s]) == proj(o[s]) for s in o)
    print(f'- {k}: 결과(파산 · 끝 달 · 끝 순자산 · 소매 · 판정 달 · 판정 순자산) {"같음" if same else "다름"} · #G 줄 전체 {"같음" if full else "다름(S 문턱 바뀌기 전 raw면 sTarget · grade만 다름)"} ({len(o)}시드 · `{old}`)')
print()
D = {k: load(f'{R}/{f}') for k, (f, _) in runs.items()}; N = D['Normal']; nb = sum(map(BK, N.values()))
print('## 80시드 — X0RD 표준')
print('| 갈래 | 시드 | 파산 | 파산 달 범위 | 승리 도달 | S | 판정 순자산 중앙(억) | 180개월 평균(억) | N − H 짝 차(억 · t) | 지금 Hard 대비 살린 판 · 새 파산(짝) | 문턱 ㄴ(80시드: 파산 ≤ Normal + 12 · 승리 ≥ 64) |')
print('|---|---|---|---|---|---|---|---|---|---|---|')
HB = {s for s, x in D['지금 Hard'].items() if BK(x)}
for k, a in D.items():
    for lab, ss in (('1 ~ 40', range(1, 41)), ('41 ~ 80', range(41, 81)), ('1 ~ 80', range(1, 81))):
        g = [a[s] for s in ss]; n = [N[s] for s in ss]
        bk = sorted(x.get('endMonth') for x in g if BK(x)); w = [x for x in g if W(x)]
        nbs = sum(map(BK, n)); gap = [(N[s]['nwEnd'] - a[s]['nwEnd']) / 1e8 for s in ss]
        ok = ''; cb = {s for s in ss if BK(a[s])}; hb = HB & set(ss)
        pair = '—' if k in ('Normal', '지금 Hard') else f'{len(hb - cb)} · {len(cb - hb)}'
        if k != 'Normal':
            lim = nbs + round(6 * len(g) / 40); wl = round(32 * len(g) / 40)
            ok = f"파산 {len(bk)} ≤ {lim} {'O' if len(bk) <= lim else 'X'} · 승리 {len(w)} ≥ {wl} {'O' if len(w) >= wl else 'X'}"
        print(f"| {k} | {lab} | {len(bk)} | {(f'{bk[0]} ~ {bk[-1]}') if bk else '—'} | {len(w)} | {sum(x['v'].get('grade') == 'S' for x in w)} | "
              f"{st.median(x['v']['nw'] for x in w) / 1e8:.2f} | {st.mean(x['nwEnd'] for x in g) / 1e8:.2f} | {'—' if k == 'Normal' else f'{st.mean(gap):+.2f} ({t(gap):+.1f})'} | {pair} | {ok or '—'} |")
