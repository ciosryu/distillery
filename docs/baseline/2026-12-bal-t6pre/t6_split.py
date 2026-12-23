#!/usr/bin/env python3
"""차례 6 분해 — X0RD 표준 Hard 파산 21 / 40을 영역 하나씩 Hard(custom:)로 나눔 · 40시드 (판정 아님).
영역 단독 = 이 폴더 split/ · Hard 전체 = raw/x0r-X0RD-hard-standard.txt · Normal = ../2026-12-bal-t5/raw/x0r-X0RD-standard.txt.
X0-R 비교(새 잡 없음): Hard 전체 = raw/x0r-X0R-hard-standard.txt · 영역별은 「발생 확률만」 Hard인 ../2026-12-bal-ev2 · ../2026-12-bal-e2 raw.
쓰는 법: python3 t6_split.py"""
import json, os, statistics as st, math
H = os.path.dirname(os.path.abspath(__file__))
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(os.path.join(H, p), encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'
def t(xs): sd = st.stdev(xs); return st.mean(xs) / (sd / math.sqrt(len(xs))) if sd else float('nan')
N = load('../2026-12-bal-t5/raw/x0r-X0RD-standard.txt'); HF = load('raw/x0r-X0RD-hard-standard.txt')
DOM = [('macro', 'custom:322222'), ('taste', 'custom:223222'), ('supply', 'custom:222322'), ('incidents', 'custom:222232'), ('finance', 'custom:222223')]
print('## X0RD 표준 — Hard를 영역 하나씩 (나머지 Normal) · 40시드 · 180개월')
print('| 갈래 | DIFF | 파산 | 승리 도달 | 파산 달(정렬) | 180개월 순자산 평균(억) | Normal 대비 짝 차(억 · t) | Hard 전체 파산 판과 겹침 |')
print('|---|---|---|---|---|---|---|---|')
hb = {k for k, g in HF.items() if BK(g)}
rows = [('Normal', '—', N)] + [(d, c, load(f'split/x0r-X0RD-h{d}-standard.txt')) for d, c in DOM] + [('Hard 전체', 'hard', HF)]
sums = 0; union = set()
for name, c, a in rows:
    bk = sorted(g.get('endMonth') for g in a.values() if BK(g)); bks = {k for k, g in a.items() if BK(g)}
    dd = [(a[k]['nwEnd'] - N[k]['nwEnd']) / 1e8 for k in N]
    if name not in ('Normal', 'Hard 전체'): sums += len(bk) - sum(map(BK, N.values())); union |= bks
    print(f"| {name} | `{c}` | {len(bk)} | {sum(map(W, a.values()))} | {bk if bk else '—'} | {st.mean(g['nwEnd'] for g in a.values()) / 1e8:.2f} | "
          f"{'—' if name == 'Normal' else f'{st.mean(dd):+.2f} ({t(dd):+.1f})'} | {'—' if name in ('Normal', 'Hard 전체') else f'{len(bks & hb)} / {len(bks)}'} |")
nb = sum(map(BK, N.values()))
print(f'- 상호작용: 영역 단독 파산 증가분의 합(Normal {nb} 기준) = {sums:+d} · 영역 단독 파산 판의 합집합 = {len(union)}판 · Hard 전체 = {len(hb)}판(증가 {len(hb) - nb:+d}) → 차이 {len(hb) - nb - sums:+d}')
print()
print('## X0-R 표준 비교 (새 잡 없음 · 기존 raw)')
print('| 갈래 | 파산 | 승리 도달 | 출처 |')
print('|---|---|---|---|')
for name, p, src in [('Normal', '../2026-12-bal-t5/raw/x0r-X0R-standard.txt', '차례 5 raw'), ('Hard 전체', 'raw/x0r-X0R-hard-standard.txt', '이 폴더'),
                     ('거시 발생 확률만 ×1.4', '../2026-12-bal-ev2/raw/x0r-X0R-macro1.4-standard.txt', 'ev2(크기 · 기간 · 워크는 Normal)'),
                     ('취향 발생 확률만 ×1.3', '../2026-12-bal-ev2/raw/x0r-X0R-taste1.3-standard.txt', 'ev2'),
                     ('공급 발생 확률만 ×1.5', '../2026-12-bal-ev2/raw/x0r-X0R-supply1.5-standard.txt', 'ev2'),
                     ('금융 발생 확률만 ×1.5', '../2026-12-bal-ev2/raw/x0r-X0R-finance1.5-standard.txt', 'ev2(대출 · 임금 손잡이는 Normal)'),
                     ('사고 발생 확률만 ×1.25', '../2026-12-bal-e2/raw/x0r-X0R-ic1.25-standard.txt', 'e2(INCIDENT_CHANCE)')]:
    a = load(p); bk = sorted(g.get('endMonth') for g in a.values() if BK(g))
    print(f"| {name} | {len(bk)}{(' ' + str(bk)) if bk else ''} | {sum(map(W, a.values()))} | {src} |")
