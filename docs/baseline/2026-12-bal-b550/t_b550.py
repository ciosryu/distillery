#!/usr/bin/env python3
"""BAL 새 기준선 B([결정 #550] 뒤 · s543 §5 계획 · PM 2026-12-17 b550 폴더) 요약과 동결 대비 차. 판정이 아니라 기록 · 재현 검사용.
실행(저장소 루트): python3 -I docs/baseline/2026-12-bal-b550/t_b550.py"""
import json, re, statistics as st, gzip, filecmp
B = 'docs/baseline'; R = f'{B}/2026-12-bal-b550/raw'; FZ = f'{B}/2026-12-bal-freeze/raw'; SN = f'{B}/2026-12-bal-s543n/raw'
def lines(p): return {json.loads(l[3:])['seed']: l.strip() for l in open(p, encoding='utf-8') if l.startswith('#G ')}
def load(p): return {k: json.loads(v[3:]) for k, v in lines(p).items()}
W = lambda g: bool(g.get('v')); BK = lambda g: g.get('status') == 'bankrupt'; S = lambda g: bool(g.get('v')) and g['v'].get('grade') == 'S'
TIERS = ('standard', 'micro'); DIFFS = ('easy', 'normal', 'hard'); BOTS = (('X0-R', 'X0R'), ('X0RD', 'X0RD'))
def strip(l, keys=('ca',), vkeys=()):
    g = json.loads(l[3:]); [g.pop(k, None) for k in keys]; v = g.get('v')
    if v: [v.pop(k, None) for k in vkeys]
    return json.dumps(g, sort_keys=True)

print('## 0. 검산 · 동결 대비\n')
print('### 0.1 판정 봇 12칸 시드 1 ~ 40 = s543n raw(main b860d6a1 · 마이크로 문턱 26.8)\n')
print('(그 사이 캠페인 출력에 닿는 변경은 [결정 #550] 마이크로 S 문턱 하나 — 표준은 줄 전체, 마이크로는 `v.sTarget` · `v.grade`를 뺀 나머지가 같아야 한다)\n')
for b, f in BOTS:
    for t in TIERS:
        for d in DIFFS:
            a = lines(f'{R}/x0r-{f}-{d}-{t}.txt'); o = lines(f'{SN}/x0r-{f}-{d}-{t}-{400 if d == "normal" else 160}.txt')
            assert sorted(a) == list(range(1, 41)), (b, t, d)
            same = sum(a[s] == o[s] for s in a); same2 = sum(strip(a[s], (), ('sTarget', 'grade')) == strip(o[s], (), ('sTarget', 'grade')) for s in a)
            ds = {round((json.loads(a[s][3:])['v']['sTarget'] - json.loads(o[s][3:])['v']['sTarget']) / 1e8, 3) for s in a if json.loads(a[s][3:]).get('v')}
            print(f'- {b} {t} {d}: 줄 전체 {same}/40 · sTarget · grade 뺀 나머지 {same2}/40 · sTarget 차(억) {sorted(ds)}')
print('\n### 0.2 동결(ecb6623d) raw와 맞대기 — mgt-x0r는 `ca`를 빼고, 나머지는 파일 바이트로\n')
print('(mgt-x0r · mvp-human · mvp-survival은 `newScenarioGame`(v16)으로 시작해 [결정 #540] ~ #544 · #547이 닿으므로 다른 것이 예상값이다. balance-sim은 `newGame`이라 닿지 않아 같아야 한다)\n')
for b, f in BOTS:
    for t in TIERS:
        for d in DIFFS:
            a = lines(f'{R}/x0r-{f}-{d}-{t}.txt'); o = lines(f'{FZ}/x0r-{f}-{d}-{t}.txt')
            print(f'- x0r {b} {t} {d}: `ca` 뺀 #G {sum(strip(a[s]) == strip(o[s]) for s in a)}/40 같음')
for f in ('R1', 'R3'):
    for t in TIERS:
        a = lines(f'{R}/x0r-{f}-{t}.txt'); o = lines(f'{FZ}/x0r-{f}-{t}.txt')
        print(f'- x0r {f} {t}: `ca` 뺀 #G {sum(strip(a[s]) == strip(o[s]) for s in a)}/40 같음')
for t in TIERS:
    for f in ('p8-X', 'p8-D', 'surv'):
        print(f'- {f}-{t}: stdout 바이트 {"같음" if filecmp.cmp(f"{R}/{f}-{t}.txt", f"{FZ}/{f}-{t}.txt", shallow=False) else "**다름**"}')
SITES = ('KR', 'KR-andong', 'KR-jeju', 'JP', 'JP-kansai', 'JP-hokkaido', 'TW', 'TW-kinmen')
for site in SITES:
    so = filecmp.cmp(f'{R}/sbx-{site}.txt', f'{FZ}/sbx-{site}.txt', shallow=False)
    dg = gzip.open(f'{R}/sbx-{site}.diag.jsonl.gz').read() == gzip.open(f'{FZ}/sbx-{site}.diag.jsonl.gz').read()
    print(f'- sbx-{site}: stdout {"같음" if so else "**다름**"} · 진단 {"같음" if dg else "**다름**"}')

print('\n### 0.3 예비 통 · 문턱 assert\n')
CUR = {'standard': 2_030_000_000, 'micro': 2_640_000_000}
for b, f in BOTS:
    for t in TIERS:
        for d in DIFFS:
            g = load(f'{R}/x0r-{f}-{d}-{t}.txt')
            n6 = sum(len(x.get('xr', {}).get('casks', [])) == 6 for x in g.values()); sh = sum('short' in x.get('xr', {}) for x in g.values())
            for x in g.values():
                if x.get('v'): assert x['v']['sTarget'] >= CUR[t], (f, d, t, x['seed'])
            print(f'- {b} {t} {d}: 6통 {n6}/40 · short {sh}')
print('- assert 최소 sTarget ≥ 지금 값(20.3 · 26.4억): 통과')

def row(nm, t, d, g):
    vs = [x['v'] for x in g.values() if W(x)]
    return f"| {nm} | {t} | {d} | {sum(map(W, g.values()))}/40 | {sum(map(BK, g.values()))}/40 | {sum(map(S, g.values()))}/40 | {st.median(v['month'] for v in vs) if vs else '—'} | {st.median(v['nw'] for v in vs) / 1e8:.2f} |"
print('\n## 1. F-MVP 판정 봇(mgt-x0r · 40시드 · 180개월) — 괄호는 동결(괄호 없는 칸은 동결과 같은 값)\n')
print('| 봇 | 규모 | 난이도 | 승리 | 파산 | S | 판정 달 중앙 | 판정 순자산 중앙(억) |'); print('|---|---|---|---|---|---|---|---|')
X = {}
def rowc(nm, t, d, g, o):
    a = row(nm, t, d, g).strip('|').split('|'); z = row(nm, t, d, o).strip('|').split('|')
    return '|' + '|'.join(x if i < 3 or x == y else f'{x.strip()} ({y.strip()}) ' for i, (x, y) in enumerate(zip(a, z))) + '|'
for b, f in BOTS:
    for t in TIERS:
        for d in DIFFS:
            g = load(f'{R}/x0r-{f}-{d}-{t}.txt'); X[(b, t, d)] = g
            print(rowc(b, t, d, g, load(f'{FZ}/x0r-{f}-{d}-{t}.txt')))
for f, nm in (('R1', 'R1 X0(XR=0)'), ('R3', 'R3 X0-R + 주문 · 랙')):
    for t in TIERS:
        print(rowc(nm, t, 'normal', load(f'{R}/x0r-{f}-{t}.txt'), load(f'{FZ}/x0r-{f}-{t}.txt')))
print('\n두 봇 평균 S(Normal · /40): ' + ' · '.join(f"{t} {(sum(map(S, X[('X0-R', t, 'normal')].values())) + sum(map(S, X[('X0RD', t, 'normal')].values()))) / 2:.1f}" for t in TIERS) + ' — 40판이라 띠 판정은 하지 않는다(문턱은 s543n 400판으로 정함)')

print('\n## 2. 방향 E ≥ N ≥ H · 붕괴 문턱 ㄴ(40판: Hard 파산 ≤ Normal + 6 · 승리 ≥ 32)\n')
print('| 봇 | 규모 | 파산 E · N · H | S E · N · H | 방향 | Hard 파산 · 승리 | ㄴ |'); print('|---|---|---|---|---|---|---|')
for b, _ in BOTS:
    for t in TIERS:
        bk = [sum(map(BK, X[(b, t, d)].values())) for d in DIFFS]; s = [sum(map(S, X[(b, t, d)].values())) for d in DIFFS]
        hw = sum(map(W, X[(b, t, 'hard')].values()))
        dirok = bk[0] <= bk[1] <= bk[2] and s[0] >= s[1] >= s[2]; ok = bk[2] <= bk[1] + 6 and hw >= 32
        print(f"| {b} | {t} | {' · '.join(map(str, bk))} | {' · '.join(map(str, s))} | {'지킴' if dirok else '**어김**'} | {bk[2]} · {hw} | {'안' if ok else '**밖**'} |")

print('\n## 3. 참고 — 사람 설정 (b) Normal(XR_HUMANSET=85 · 3개월분 자동 납품 · XR_AR=1)\n')
print('| 봇 | 규모 | 난이도 | 승리 | 파산 | S | 판정 달 중앙 | 판정 순자산 중앙(억) | 예비 통 6 |'); print('|---|---|---|---|---|---|---|---|---|')
for b, f in BOTS:
    for t in TIERS:
        g = load(f'{R}/hb-{f}-{t}.txt')
        print(row(b, t, 'normal', g) + f" {sum(len(x.get('xr', {}).get('casks', [])) == 6 for x in g.values())}/40 |")

print('\n## 4. F-MVP 보조 · F-SBX — 동결과 바이트가 같은 파일은 동결 `out.txt` 값 그대로다. 다른 파일만 아래에 주요 칸을 새 값 (동결)로 적는다\n')
def tbl(p, head):
    out, on = {}, False
    for l in open(p, encoding='utf-8'):
        if l.startswith('| 정책 |'): on = l.startswith(head); continue
        if on and l.startswith('| ') and not l.startswith('|---'):
            c = [x.strip() for x in l.strip().strip('|').split('|')]; out.setdefault(c[0].split()[0], c)
        elif not l.startswith('|'): on = False
    return out
print('| 묶음 | 정책 | 파산 | 15년 순자산 평균 | 순자산 목표 달성 | 승리 (95% CI) |'); print('|---|---|---|---|---|---|')
for t in TIERS:
    for f in ('p8-X', 'p8-D'):
        a, o = f'{R}/{f}-{t}.txt', f'{FZ}/{f}-{t}.txt'
        if filecmp.cmp(a, o, shallow=False): continue
        A1, O1, A2, O2 = tbl(a, '| 정책 | 파산'), tbl(o, '| 정책 | 파산'), tbl(a, '| 정책 | 승리'), tbl(o, '| 정책 | 승리')
        for k in A1:
            c = lambda x, y: x if x == y else f'{x} ({y})'
            print(f"| {f}-{t} | {k} | {c(A1[k][1], O1[k][1])} | {c(A1[k][6], O1[k][6])} | {c(A1[k][7], O1[k][7])} | {c(A2[k][1], O2[k][1])} |")
for t in TIERS:
    a, o = f'{R}/surv-{t}.txt', f'{FZ}/surv-{t}.txt'
    if not filecmp.cmp(a, o, shallow=False):
        m = lambda p: [l.strip() for l in open(p, encoding='utf-8') if l.startswith('SUMMARY')]
        for x, y in zip(m(a), m(o)): print(f'\n- surv-{t} 새: `{x}`\n  - 동결: `{y}`')
for site in SITES:
    if not filecmp.cmp(f'{R}/sbx-{site}.txt', f'{FZ}/sbx-{site}.txt', shallow=False):
        txt = open(f'{R}/sbx-{site}.txt', encoding='utf-8').read(); o = open(f'{FZ}/sbx-{site}.txt', encoding='utf-8').read()
        m = lambda x: re.search(r'시드별 1위 분포\(시가 평가\): (.*)', x).group(1)
        print(f'- sbx-{site}: 1위 분포 {m(txt)} (동결 {m(o)})')
print('- (위에 줄이 없으면 모두 동결과 같다)')
