#!/usr/bin/env python3
"""[결정 #509] 샌드박스 시작 현금 5 · 6 · 7 · 8억 × 8입지 표 (BAL · 읽는 법 = README §2).
출처: 5억 = 2026-12-bal-q6/raw/sbx-*.txt(+ KR · 안동 diag) · 8억 KR · 안동 = 2026-12-bal-p15/raw/cash8-off-* · 나머지 = 이 폴더 raw/.
실행: python3 docs/baseline/2026-12-bal-cash67/t_cash.py (저장소 루트에서)"""
import gzip, json, os, re
B = 'docs/baseline'; H = f'{B}/2026-12-bal-cash67/raw'; Q6 = f'{B}/2026-12-bal-q6/raw'; P15 = f'{B}/2026-12-bal-p15/raw'
SITES = ['KR', 'KR-andong', 'KR-jeju', 'JP', 'JP-kansai', 'JP-hokkaido', 'TW', 'TW-kinmen']
CASH = [5, 6, 7, 8]

def src(c, site):
    if c == 5: return f'{Q6}/sbx-{site}.txt', (f'{Q6}/diag-{site}.jsonl.gz' if os.path.exists(f'{Q6}/diag-{site}.jsonl.gz') else (f'{H}/diag-cash5-{site}.jsonl.gz' if os.path.exists(f'{H}/diag-cash5-{site}.jsonl.gz') else None))
    if c == 8 and site in ('KR', 'KR-andong'): return f'{P15}/cash8-off-{site}.txt', f'{P15}/diag-cash8-off-{site}.jsonl.gz'
    return f'{H}/cash{c}-{site}.txt', f'{H}/diag-cash{c}-{site}.jsonl.gz'

def parse(txt):
    rows, first, tie = {}, {}, {}
    for l in open(txt, encoding='utf-8'):
        m = re.match(r'^(\w+)\s*\| 파산 (\d+)/(\d+) \| 순자산\(120m\) 평균 (-?[\d.]+)억', l)
        if m: rows[m.group(1)] = (int(m.group(2)), float(m.group(4)))
        if '시드별 1위 분포(시가 평가)' in l: first = {k: int(v) for k, v in re.findall(r'(\S+) (\d+)(?: ·|$)', l.split(': ', 1)[1].strip())}
        if '공동 1위 집계' in l: tie = {k: float(v) for k, v in re.findall(r'(\S+) ([\d.]+)(?: ·|$)', l.split(': ', 1)[1].strip())}
    return rows, first, tie

def diag(p):
    if not p: return None
    bk = {}
    for l in gzip.open(p, 'rt', encoding='utf-8'):
        if not l.startswith('{'): continue
        g = json.loads(l); bk.setdefault(g['seed'], {})[g['strategy']] = g['bankrupt']
    return bk

D, T = {}, {}
for site in SITES:
    for c in CASH:
        t, d = src(c, site)
        if os.path.exists(t): T[(site, c)] = parse(t); D[(site, c)] = diag(d)

print('## ① 전멸 시드 · ② 전략별 파산 · ③ 시가 1위 몫 (n / 40)\n')
print('| 입지 | 시작 현금 | 전멸(시드) | 파산 site · brand · hybrid · expand · grain | 시가 1위 분포 | 공동 1위(#91) | 지배(≥ 36) |'); print('|---|---|---|---|---|---|---|')
for site in SITES:
    for c in CASH:
        if (site, c) not in T: continue
        rows, first, tie = T[(site, c)]; d = D[(site, c)]
        wipe = first.get('전멸', 0)
        seeds = sorted(s for s, v in d.items() if all(v.values())) if d else None
        if seeds is not None: assert len(seeds) == wipe, (site, c, seeds, wipe)
        bk = ' · '.join(str(rows[k][0]) if k in rows else '—' for k in ('site', 'brand', 'hybrid', 'expand', 'grain'))
        top = max(((k, v) for k, v in first.items() if k != '전멸'), key=lambda x: x[1])
        dist = ' · '.join(f'{k} {v}' for k, v in first.items() if v)
        tdist = ' · '.join(f'{k} {v:g}' for k, v in tie.items() if v)
        print(f"| {site} | {c}억 | {wipe}{'' if seeds is None else ' (' + ', '.join(map(str, seeds)) + ')' if wipe else ''} | {bk} | {dist} | {tdist} | {top[0] + ' ' + str(top[1]) if top[1] >= 36 else '—'} |")

print('\n## F-SBX 통과 = 8입지 모두 전멸 0 — 입지별 전멸 0이 되는 가장 낮은 시작 현금\n')
for site in SITES:
    ok = [c for c in CASH if (site, c) in T and T[(site, c)][1].get('전멸', 0) == 0]
    print(f'- {site}: ' + (f'{ok[0]}억' if ok else '8억까지 없음') + ' · 전멸 수 ' + ' / '.join(f"{c}억 {T[(site, c)][1].get('전멸', 0)}" for c in CASH if (site, c) in T))
allok = {c: all(T[(s, c)][1].get('전멸', 0) == 0 for s in SITES if (s, c) in T) and all((s, c) in T for s in SITES) for c in CASH}
print('- 8입지 모두 전멸 0: ' + ' · '.join(f"{c}억 {'예' if v else '아니오'}" for c, v in allok.items()))

print('\n## 같은 시드 짝 — 이웃 시작 현금 사이 「구한 판 · 새로 죽은 판」(전략 × 시드 판 단위, diag 있는 칸만)\n')
print('| 입지 | 짝 | 구한 판 | 새로 죽은 판 | 전멸 시드 변화 |'); print('|---|---|---|---|---|')
for site in SITES:
    for a, b in zip(CASH, CASH[1:]):
        da, db = D.get((site, a)), D.get((site, b))
        if not (da and db): continue
        saved = sum(1 for s in da for k in da[s] if da[s][k] and not db[s][k]); new = sum(1 for s in da for k in da[s] if not da[s][k] and db[s][k])
        wa = {s for s, v in da.items() if all(v.values())}; wb = {s for s, v in db.items() if all(v.values())}
        print(f"| {site} | {a} → {b}억 | {saved} | {new} | {sorted(wa)} → {sorted(wb)} |")

print('\n## ④ 전략별 120개월 순자산 평균(억, 참고)\n')
print('| 입지 | 시작 현금 | site · brand · hybrid · expand · grain |'); print('|---|---|---|')
for site in SITES:
    for c in CASH:
        if (site, c) not in T: continue
        rows = T[(site, c)][0]
        print(f"| {site} | {c}억 | {' · '.join(f'{rows[k][1]:.2f}' if k in rows else '—' for k in ('site', 'brand', 'hybrid', 'expand', 'grain'))} |")
