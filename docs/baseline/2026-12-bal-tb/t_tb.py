#!/usr/bin/env python3
"""[결정 #512] ① T-b 정의 A 대 C 셈 (BAL · 읽는 법 = README §2). 실행: 저장소 루트에서 python3 docs/baseline/2026-12-bal-tb/t_tb.py"""
import json, math, statistics as st
R = 'docs/baseline/2026-12-bal-tb/raw'
allmis = 0
for tier in ('standard', 'micro'):
    G = [json.loads(l[3:]) for l in open(f'{R}/{tier}.txt', encoding='utf-8') if l.startswith('#G ')]
    assert len(G) == 40 and sorted(g['seed'] for g in G) == list(range(1, 41))
    V = [(g['seed'], g['v']) for g in G if g.get('v')]
    d = [v['qC'] - v['qA'] for _, v in V]
    n = len(d); m = st.mean(d); sd = st.stdev(d); t = m / (sd / math.sqrt(n))
    mis = [(s, v['grade'], v['gC'], v['qA'], v['qC'], v['nw'] >= v['st'], v['aw']) for s, v in V if v['grade'] != v['gC']]
    allmis += len(mis)
    # 불일치가 품질 조건에서만 나는지: A · C 정의가 다른 것은 품질뿐 — 나머지 조건(순자산 · 인지도)은 같아야 한다
    for s, ga, gc, qa, qc, nwok, aw in mis:
        assert (qa >= 80) != (qc >= 80), f'품질 밖 불일치 seed {s}'
    print(f'## {tier}\n')
    print(f'- ① 승리 판: {n} / 40')
    print(f'- ② d = qC − qA: 평균 {m:+.2f} · 중앙 {st.median(d):+.2f} · sd {sd:.2f} · t {t:+.2f} · 범위 {min(d):+.1f} ~ {max(d):+.1f} · C > A {sum(x > 0 for x in d)}판 · C < A {sum(x < 0 for x in d)}판')
    print(f"- ③ 품질 80 닿음: A {sum(v['qA'] >= 80 for _, v in V)} · C {sum(v['qC'] >= 80 for _, v in V)}")
    print(f"- ④ S 수: A {sum(v['grade'] == 'S' for _, v in V)} · C {sum(v['gC'] == 'S' for _, v in V)} · 등급 분포 A {dict(sorted(__import__('collections').Counter(v['grade'] for _, v in V).items()))} · C {dict(sorted(__import__('collections').Counter(v['gC'] for _, v in V).items()))}")
    print(f'- ⑤ 등급 불일치: {len(mis)}판' + ('' if not mis else ' — ' + ' · '.join(f'시드 {s} {ga}→{gc} (qA {qa} · qC {qc})' for s, ga, gc, qa, qc, _, _ in mis)))
    qa = [v['qA'] for _, v in V]; qc = [v['qC'] for _, v in V]
    print(f'- 참고: qA 중앙 {st.median(qa):.1f} · qC 중앙 {st.median(qc):.1f} · |d| 평균 {st.mean(abs(x) for x in d):.2f} · |d| ≥ 10 {sum(abs(x) >= 10 for x in d)}판\n')
print(f'두 규모 합 등급 불일치 {allmis}판 → 「정의가 등급을 바꾼다」 = {"예" if allmis >= 1 else "아니오"} (불일치는 모두 품질 80 조건에서 남 — assert 통과)')
