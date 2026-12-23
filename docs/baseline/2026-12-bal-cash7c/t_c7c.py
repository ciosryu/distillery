# BAL [결정 #519] ② 7억 확인 셈 — raw/diag-c<억>-<입지>.jsonl.gz(시드별 · 전략별 bankrupt)로 전멸 시드 · 전략 파산 · 5→7억 짝을 센다.
# 실행: python3 -I t_c7c.py raw   (stdout과 맞대는 assert 포함)
import gzip, json, os, re, sys
R = sys.argv[1] if len(sys.argv) > 1 else 'raw'
SITES = ['KR', 'KR-andong', 'KR-jeju', 'JP', 'JP-kansai', 'JP-hokkaido', 'TW', 'TW-kinmen']
def load(c, site):
    g = {}
    for l in gzip.open(os.path.join(R, f'diag-c{c}-{site}.jsonl.gz'), 'rt'):
        if not l.startswith('{'): continue
        o = json.loads(l); g.setdefault(o['seed'], {})[o['strategy']] = o['bankrupt']
    return g
def stdout_wipe(c, site):
    t = open(os.path.join(R, f'c{c}-{site}.txt')).read()
    m = re.search(r'시드별 1위 분포\(시가 평가\):.*전멸 (\d+)', t); return int(m.group(1))
print('| 입지 | 7억 전멸 시드 | 5억 전멸 시드(참고) | 7억 전략 파산 | 5억 전략 파산 | 5→7억 구한 판 · 새로 죽은 판 |')
print('|---|---|---|---|---|---|')
tot7 = 0
for site in SITES:
    g7, g5 = load(7, site), load(5, site)
    assert sorted(g7) == list(range(41, 81)) and sorted(g5) == list(range(41, 81)), site
    w7 = [s for s in g7 if all(g7[s].values())]; w5 = [s for s in g5 if all(g5[s].values())]
    assert len(w7) == stdout_wipe(7, site) and len(w5) == stdout_wipe(5, site), site
    tot7 += len(w7)
    strats = list(g7[41])
    b7 = ' · '.join(f'{k} {sum(g7[s][k] for s in g7)}' for k in strats)
    b5 = ' · '.join(f'{k} {sum(g5[s][k] for s in g5)}' for k in strats)
    saved = sum(1 for s in g7 for k in strats if g5[s][k] and not g7[s][k])
    died = sum(1 for s in g7 for k in strats if g7[s][k] and not g5[s][k])
    f = lambda w: f"{len(w)}" + (f" ({', '.join(map(str, sorted(w)))})" if w else '')
    print(f'| {site} | {f(w7)} | {f(w5)} | {b7} | {b5} | {saved} · {died} |')
print(f'\n7억 · 시드 41 ~ 80 · 8입지 전멸 시드 합계 = {tot7} → {"확인 통과" if tot7 == 0 else "확인 불통과"}')
