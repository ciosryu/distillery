#!/usr/bin/env python3
"""Q7 미룸 시계 몫(bal-plan · [결정 #500] 순서 ② · 측정만). XR_LAUNCH=best(승리 출시를 아는 품질이 가장 좋은 예비 통이 적격일 때로)로 「좋은 통을 기다리는 판」을 근사.
셀 것: ① 첫 적격 달(fe) < best 문 달(xr.bestOpen)인 판 ② 그 판의 S 문턱 차 = k × (미룬 개월(fe부터) − 미룬 개월(best 문부터)) · 유예 2 · 0 아래는 0
③ 시계를 best 문부터 켰다면 A → S로 바뀌는 판(판정 순자산 · 품질 ≥ 80 · 인지도 ≥ 0.2 그대로). 읽기(PM 고정): ③ ≥ 1 / 40이면 (나) · (다)를 문턱 2 물음으로, 0이면 (가) 그대로.
쓰는 법: python3 t_q7.py"""
import json, os, statistics as st, collections, hashlib
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, 'raw')
K = {'standard': 25_000_000, 'micro': 32_000_000}; G = 2
print('| 봇 | 규모 | 승리 · 파산 | 지금 S | fe < best 문 | best 문 − fe(개월: 판 수) | 문턱 차 평균 · 최대(억) | ③ A → S | #G sha256 |'); print('|---|---|---|---|---|---|---|---|---|')
for bot, tag in (('X0-R', 'X0R'), ('X0RD', 'X0RD')):
    for tier in ('standard', 'micro'):
        p = f'{R}/x0r-{tag}-best-{tier}.txt'; L = [l for l in open(p, encoding='utf-8') if l.startswith('#G ')]; rows = [json.loads(l[3:]) for l in L]
        w = [r for r in rows if r.get('v')]; bk = sum(r.get('status') == 'bankrupt' for r in rows)
        early = 0; diffs = []; flip = []; gap = collections.Counter()
        for r in w:
            v = r['v']; fe = v.get('fe'); bo = (r.get('xr') or {}).get('bestOpen')
            if fe is None or bo is None: continue
            gap[bo - fe] += 1
            if bo > fe:
                early += 1; dd = K[tier] * (max(0, v['month'] - fe - G) - max(0, v['month'] - bo - G)); diffs.append(dd)
                if v['grade'] != 'S' and v['nw'] >= v['sTarget'] - dd and v['q'] >= 80 and v['aw'] >= 0.2: flip.append(r['seed'])
        print(f"| {bot} | {tier} | {len(w)} · {bk} | {sum(r['v']['grade'] == 'S' for r in w)} | {early} | {' · '.join(f'{k}: {n}' for k, n in sorted(gap.items()))} | {st.mean(diffs) / 1e8:.2f} · {max(diffs) / 1e8:.2f} | {len(flip)}{(' (시드 ' + ', '.join(map(str, flip)) + ')') if flip else ''} | `{hashlib.sha256(''.join(L).encode()).hexdigest()[:16]}` |")
