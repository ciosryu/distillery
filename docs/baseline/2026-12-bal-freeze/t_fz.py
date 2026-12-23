#!/usr/bin/env python3
"""BAL 수치 동결 기준선 요약 (동결 커밋 raw — README §3). 판정이 아니라 기록 · 재현 검사용.
실행(저장소 루트): python3 -I docs/baseline/2026-12-bal-freeze/t_fz.py"""
import json, re, statistics as st, gzip
B = 'docs/baseline'; R = f'{B}/2026-12-bal-freeze/raw'
def load(p): return {json.loads(l[3:])['seed']: json.loads(l[3:]) for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def lines(p): return {json.loads(l[3:])['seed']: l.strip() for l in open(p, encoding='utf-8') if l.startswith('#G ')}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'; S = lambda g: bool(g.get('v')) and g['v'].get('grade') == 'S'
TIERS = ('standard', 'micro'); DIFFS = ('easy', 'normal', 'hard')

print('## 0. 재현 — 시드 1 ~ 40 #G가 앞 기록(2026-12-bal-s160 · main a5ab0a4 + README)과 같은가\n')
print('(그 사이 캠페인 출력에 닿는 변경은 [결정 #517] 마이크로 S 문턱 하나 — 표준은 줄 전체, 마이크로는 `v.sTarget` · `v.grade`를 뺀 나머지가 같아야 한다)\n')
S160 = f'{B}/2026-12-bal-s160/raw'
def strip(l):
    g = json.loads(l[3:]); v = g.get('v')
    if v: v.pop('sTarget', None); v.pop('grade', None)
    return json.dumps(g, sort_keys=True)
for b, f in (('X0-R', 'X0R'), ('X0RD', 'X0RD')):
    for t in TIERS:
        for d in DIFFS:
            a = lines(f'{R}/x0r-{f}-{d}-{t}.txt'); o = lines(f'{S160}/x0r-{f}-{d}-{t}-160.txt')
            assert sorted(a) == list(range(1, 41)), (b, t, d)
            same = sum(a[s] == o[s] for s in a); same2 = sum(strip(a[s]) == strip(o[s]) for s in a)
            print(f'- {b} {t} {d}: 줄 전체 {same}/40 같음 · sTarget · grade 뺀 나머지 {same2}/40 같음')

print('\n## 1. F-MVP 판정 봇(mgt-x0r · 40시드 · 180개월)\n')
print('| 봇 | 규모 | 난이도 | 승리 | 파산 | S | 판정 달 중앙 | 판정 순자산 중앙(억) |'); print('|---|---|---|---|---|---|---|---|')
X = {}
for b, f in (('X0-R', 'X0R'), ('X0RD', 'X0RD')):
    for t in TIERS:
        for d in DIFFS:
            g = load(f'{R}/x0r-{f}-{d}-{t}.txt'); X[(b, t, d)] = g; vs = [x['v'] for x in g.values() if W(x)]
            print(f"| {b} | {t} | {d} | {sum(map(W, g.values()))}/40 | {sum(map(BK, g.values()))}/40 | {sum(map(S, g.values()))}/40 | {st.median(v['month'] for v in vs) if vs else '—'} | {st.median(v['nw'] for v in vs) / 1e8:.2f} |")
for f, nm in (('R1', 'R1 X0(XR=0)'), ('R3', 'R3 X0-R + 주문 · 랙')):
    for t in TIERS:
        g = load(f'{R}/x0r-{f}-{t}.txt'); vs = [x['v'] for x in g.values() if W(x)]
        print(f"| {nm} | {t} | normal | {sum(map(W, g.values()))}/40 | {sum(map(BK, g.values()))}/40 | {sum(map(S, g.values()))}/40 | {st.median(v['month'] for v in vs) if vs else '—'} | {st.median(v['nw'] for v in vs) / 1e8:.2f} |")

print('\n## 2. 방향 E ≥ N ≥ H · 붕괴 문턱 ㄴ(40판: Hard 파산 ≤ Normal + 6 · 승리 ≥ 32)\n')
print('| 봇 | 규모 | 파산 E · N · H | S E · N · H | 방향 | Hard 파산 · 승리 | ㄴ |'); print('|---|---|---|---|---|---|---|')
for b in ('X0-R', 'X0RD'):
    for t in TIERS:
        bk = [sum(map(BK, X[(b, t, d)].values())) for d in DIFFS]; s = [sum(map(S, X[(b, t, d)].values())) for d in DIFFS]
        hw = sum(map(W, X[(b, t, 'hard')].values()))
        dirok = bk[0] <= bk[1] <= bk[2] and s[0] >= s[1] >= s[2]
        ok = bk[2] <= bk[1] + 6 and hw >= 32
        print(f"| {b} | {t} | {' · '.join(map(str, bk))} | {' · '.join(map(str, s))} | {'지킴' if dirok else '**어김**'} | {bk[2]} · {hw} | {'안' if ok else '**밖**'} |")

print('\n## 3. F-MVP 보조 — P8 F판 · mvp-survival (출력 표에서 옮김 · 원문은 raw)\n')
def tables(p):
    out, cur = [], None
    for l in open(p, encoding='utf-8'):
        if l.startswith('| 정책 '): cur = {'h': [c.strip() for c in l.strip().strip('|').split('|')], 'r': {}}; out.append(cur)
        elif cur and re.match(r'\| [A-Z]+\d+F ', l):
            c = [x.strip() for x in l.strip().strip('|').split('|')]; cur['r'][c[0].split()[0]] = dict(zip(cur['h'], c))
        elif not l.startswith('|'): cur = None
    return out
print('| 규모 | 정책 | 파산 | 승리 (95% CI) | 15년 순자산 평균(생존 판) | 순자산 목표 달성 |'); print('|---|---|---|---|---|---|')
for t in TIERS:
    for f in ('p8-X', 'p8-D'):
        T = tables(f'{R}/{f}-{t}.txt'); t1 = T[0]['r']; tw = next(x['r'] for x in T if '승리 (95% CI)' in x['h'])
        for k in t1:
            print(f"| {t} | {t1[k]['정책']} | {t1[k]['파산 (게임 규칙, 중앙 월)']} | {tw[k]['승리 (95% CI)']} | {t1[k]['15년 순자산 평균(생존 판)']} | {t1[k]['순자산 목표 달성']} |")
print()
for t in TIERS:
    sm = [l.strip() for l in open(f'{R}/surv-{t}.txt', encoding='utf-8') if l.startswith('SUMMARY')]
    print(f'- {t} mvp-survival: `{sm[0] if sm else "—"}`')
print('\n## 4. F-SBX — balance-sim 8입지 × 40시드 × 120개월(시작 현금 7억 = 기본값)\n')
print('(최다 1위 몫 60% 문턱은 F-SBX 우위 지표 — 우위 판정과 조정은 [결정 #520]으로 얼리 액세스 뒤로 미뤘다. 여기서는 기록만 하고 판정하지 않는다)\n')
print('| 입지 | 전멸 시드 | 전략 파산 | 시가 1위 분포 | 최다 1위 몫 | 60% 이하(기록) |'); print('|---|---|---|---|---|---|')
for site in ('KR', 'KR-andong', 'KR-jeju', 'JP', 'JP-kansai', 'JP-hokkaido', 'TW', 'TW-kinmen'):
    txt = open(f'{R}/sbx-{site}.txt', encoding='utf-8').read()
    m = re.search(r'시드별 1위 분포\(시가 평가\): (.*)', txt).group(1)
    dist = dict((k, int(v)) for k, v in re.findall(r'(\w+|전멸) (\d+)', m))
    wipe = dist.pop('전멸', 0)
    g = {}
    for l in gzip.open(f'{R}/sbx-{site}.diag.jsonl.gz', 'rt'):
        if l.startswith('{'): o = json.loads(l); g.setdefault(o['seed'], {})[o['strategy']] = o['bankrupt']
    assert sorted(g) == list(range(1, 41)) and sum(all(v.values()) for v in g.values()) == wipe, site
    bk = ' · '.join(f"{k} {sum(g[s][k] for s in g)}" for k in g[1])
    top = max(dist.values())
    print(f"| {site} | {wipe} | {bk} | {' · '.join(f'{k} {v}' for k, v in dist.items())} | {top}/40 | {'예' if top <= 24 else '**아니오**'} |")
