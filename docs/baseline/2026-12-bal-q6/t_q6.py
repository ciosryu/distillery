#!/usr/bin/env python3
"""Q6 F-SBX 판정([결정 #501] (가) 입지당 전멸 시드 0) + 전멸 시드 원인 분해. 실행: python3 t_q6.py > out.txt (이 폴더에서)"""
import gzip, json, re, statistics as S, collections, hashlib, os
B0 = '../2026-12-bal-b0/b0'
SITES = ['KR', 'KR-andong', 'KR-jeju', 'JP', 'JP-kansai', 'JP-hokkaido', 'TW', 'TW-kinmen']

print('## 1. 판정 — 입지당 전멸 시드 0 ([결정 #501] (가)) · 전략별 파산은 보고')
print('| 입지 | 전략별 파산 /40 | 전멸 | 판정 | 시가 1위 분포 | 60%↑ 1위(보고) | B0와 바이트 |')
print('|---|---|---|---|---|---|---|')
for site in SITES:
    t = open(f'raw/sbx-{site}.txt').read()
    bk = re.findall(r'^(\w+)\s+\| 파산 (\d+)/40', t, re.M)
    m = re.search(r'시드별 1위 분포\(시가 평가\): (.*)', t).group(1)
    dist = dict((k, int(v)) for k, v in re.findall(r'(\S+) (\d+)', m))
    wiped = dist.get('전멸', 0)
    top = max(((k, v) for k, v in dist.items() if k != '전멸'), key=lambda x: x[1])
    same = open(f'{B0}/sbx-{site}.txt').read() == t
    print(f"| {site} | {' · '.join(f'{k} {v}' for k, v in bk)} | {wiped} | {'**불합격**' if wiped else '합격'} | {m} | {f'{top[0]} {top[1]}/40' if top[1] > 24 else '-'} | {'같음' if same else '다름'} |")

def load(site):
    D = collections.defaultdict(dict)
    for l in gzip.open(f'raw/diag-{site}.jsonl.gz', 'rt'):
        if l.startswith('{'):
            j = json.loads(l); D[j['seed']][j['strategy']] = j
    return D

def tot(x): return (x['retail'] + x['bulk'] + x['spot'] + x['tourism'] + x['export']) / 1e6
def out(x): return sum(x['exp'].values()) / 1e6

for site in ['KR', 'KR-andong']:
    D = load(site)
    wiped = sorted(s for s, v in D.items() if all(x['bankrupt'] for x in v.values()))
    print(f'\n## 2. {site} — 전멸 시드 {wiped}')
    print('| 시드 | 전략 | 파산 달 | 현금 첫 음수 달 | 시설 대출(잔액 백만 · 시작 달) |')
    print('|---|---|---|---|---|')
    for s in wiped:
        for st, j in D[s].items():
            fac = [(l['bal'], l['start']) for l in j['loans'] if l['id'] == 'facility']
            print(f"| {s} | {st} | {j['endMonth']} | {j['firstNeg']} | {fac} |")
    strats = list(D[1].keys())
    # 대본 공유: brand와 다른 전략의 현금 열이 처음 갈리는 달
    print('\n대본 공유 — brand와 현금 열이 처음 갈리는 달(시드 1 ~ 40 중앙값):', end=' ')
    for st in strats:
        if st == 'brand': continue
        d = []
        for s in D:
            a, b = D[s]['brand']['cash'], D[s][st]['cash']
            d.append(next((i for i in range(min(len(a), len(b))) if a[i] != b[i]), min(len(a), len(b))))
        print(f'{st} {S.median(d)}', end=' · ')
    print()
    for st in [x for x in strats if x != 'grain'][:1] + ['grain']:
        bk = [s for s in D if D[s][st]['bankrupt']]
        fac500 = [s for s in bk if any(l['id'] == 'facility' and l['bal'] >= 450 for l in D[s][st]['loans'])]
        sv = [s for s in D if not D[s][st]['bankrupt']]
        print(f"\n{st}: 파산 {len(bk)} 판 — 그중 시설 대출 상한(잔액 ≥ 4.5억)을 진 판 {len(fac500)} · 생존 {len(sv)} 판 중 같은 판 {sum(1 for s in sv if any(l['id']=='facility' and l['bal']>=450 for l in D[s][st]['loans']))}")
        grp = {'전멸 시드': wiped, '그 밖의 파산': [s for s in bk if s not in wiped], '생존': sv}
        print('| 묶음 | 판 | 1 ~ 3년 차 들어옴 · 나감(백만, 평균) | 4 ~ 5년 차 들어옴 · 나감 |')
        print('|---|---|---|---|')
        for g, ss in grp.items():
            ss = [s for s in ss if s in D]
            if not ss: continue
            print(f"| {g} | {len(ss)} | {S.mean(tot(D[s][st]['y1_3']) for s in ss):.0f} · {S.mean(out(D[s][st]['y1_3']) for s in ss):.0f} | {S.mean(tot(D[s][st]['y4_5']) for s in ss):.0f} · {S.mean(out(D[s][st]['y4_5']) for s in ss):.0f} |")
    sv = [s for s in D if not D[s]['brand']['bankrupt']]
    print('\nbrand 월 매출 합(백만) — 전멸 시드 대 생존 판:')
    print('| 구간 | ' + ' | '.join(f'시드 {s}' for s in wiped) + ' | 생존 평균 | 생존 하위 10% |')
    print('|---|' + '---|' * len(wiped) + '---|---|')
    for lo, hi in [(0, 12), (12, 24), (24, 36), (36, 48)]:
        v = sorted(sum(D[s]['brand']['rev'][lo:hi]) for s in sv)
        print(f"| {lo} ~ {hi}개월 | " + ' | '.join(str(sum(D[s]['brand']['rev'][lo:hi])) for s in wiped) + f" | {S.mean(v):.0f} | {v[len(v)//10]} |")
    r = sorted(D, key=lambda s: D[s]['brand']['y1_3']['retail'])
    print('1 ~ 3년 차 병입 매출이 낮은 시드 순(brand):', r[:8])
    bad = ['발효 오염', '증류기 고장', '곰팡이', '화재', '침수', '세무조사', '흉작', '품귀']
    nb = {s: sum(1 for e in D[s]['brand']['events'] if int(e.split(':')[0]) < 48 and any(b in e for b in bad) and '예보' not in e and '→' not in e) for s in D}
    print(f"0 ~ 47개월 악재 수(오염 · 고장 · 곰팡이 · 화재 · 침수 · 세무조사 · 흉작 · 품귀): 전멸 {[nb[s] for s in wiped]} · 생존 평균 {S.mean(nb[s] for s in sv):.1f} · 생존 최대 {max(nb[s] for s in sv)}")
    for s in wiped:
        print(f"사건 열 시드 {s}(brand, 0 ~ 58개월):", ' / '.join(e for e in D[s]['brand']['events'] if int(e.split(':')[0]) <= 58 and '예보' not in e))

print('\n## 3. 같은 시드 — 캠페인 봇(F-MVP KR · Normal · 180개월, 기존 원자료 다시 읽음)')
fs = {'X0-R 표준': '../2026-12-bal-t6/raw80/x0r-X0R-normal-standard-80.txt', 'X0-R 마이크로': '../2026-12-bal-t6/raw80/x0r-X0R-normal-micro-80.txt',
      'X0RD 표준': '../2026-12-bal-t6-80/raw/x0r-X0RD-normal-standard-80.txt', 'X0RD 마이크로': '../2026-12-bal-t6/raw80/x0r-X0RD-normal-micro-80.txt'}
print('| 봇 · 규모 | 시드 5 | 시드 37 | 80시드 파산 | #G sha256(16) |')
print('|---|---|---|---|---|')
for k, f in fs.items():
    G = {}; h = hashlib.sha256()
    for l in open(f):
        if l.startswith('#G'):
            h.update(l.encode()); j = json.loads(l[3:]); G[j['seed']] = j
    cell = lambda s: f"{G[s].get('status') or '생존'} · 판정({G[s]['v']['month']}개월) {G[s]['v']['grade']} · {G[s]['nwEnd']/1e8:.1f}억"
    print(f"| {k} | {cell(5)} | {cell(37)} | {sum(1 for j in G.values() if j.get('status') == 'bankrupt')}/{len(G)} | {h.hexdigest()[:16]} |")
print('\n주의: 캠페인 봇은 시작 상태가 다르다 — `newScenarioGame(mvp_kr, standard, loanAmount 0)` 시작 현금 8억 · 사건(system:events) 등 잠금으로 시작 / 샌드박스 `newGame(KR)` 시작 현금 5억 · 잠금 없음. 같은 시드 번호여도 같은 판이 아니다.')
