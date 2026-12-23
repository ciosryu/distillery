#!/usr/bin/env python3
"""게이트 L 봇 몫(L1 · L4) 판정 — README §2 읽는 법 그대로(측정 전 고정). 실행(저장소 루트): python3 -I docs/baseline/2026-12-bal-gatel/t_gl.py"""
import re, statistics as st
R = 'docs/baseline/2026-12-bal-gatel/raw'
BASE_S = {'standard': 2_030_000_000, 'micro': 2_680_000_000}
FAM = {'L1F': '숙성고 증설', 'L2F': '숙성고 증설', 'L3F': '비지터', 'L4W': '전문가', 'L4B': '전문가', 'L5F': '증산', 'L6F': '증산',
       'L7F': '숙성 보유', 'L8F': '재무', 'L9F': '마케팅', 'L11': '납품 배분', 'L12': '납품 배분'}
REPORT_ONLY = {'L4W', 'L4B'}
ORDER = ['L1F', 'L2F', 'L3F', 'L4W', 'L4B', 'L5F', 'L6F', 'L7F', 'L8F', 'L9F', 'L11', 'L12']
GR = {'S': 5, 'A': 4, 'B': 3, 'C': 2, 'F': 1, '-': 0, '파산': -1}
num = lambda x: None if x == '—' else int(x)
med = st.median  # 판정: 표준 중앙(짝수면 가운데 둘 평균)
medU = lambda xs: sorted(xs)[len(xs) // 2]  # 도구(mvp-human.ts:884) 중앙 = 위쪽 가운데 — 대조 · 민감도용

def load(t):
    pol, tool = {}, {}
    for b in range(1, 5):
        rows = {}
        lines = open(f'{R}/gl-{t}-b{b}.txt', encoding='utf-8').read().split('\n')
        sec = None
        for l in lines:
            if l.startswith('판정 여유 차'): sec = 'm'
            elif l.startswith('| 정책 | 시드 |'): sec = 's'
            m = re.match(r'\| (L\w+) \| (\d+) \| (\S+) \| (\S+) \| (\S+) \| (\S+) \| (-?\d+) \|$', l)
            if sec == 's' and m:
                p, s, g, mo, nw, stt, n180 = m.groups()
                rows.setdefault(p, {})[int(s)] = dict(g=g, mo=num(mo), nw=num(nw), st=num(stt), n180=int(n180))
            m2 = re.match(r'\| (L\w+) [^|]*\| (\S+억) \| (-?[\d.]+)% \|', l)
            if sec == 'm' and m2: tool[m2.group(1)] = (m2.group(2), float(m2.group(3)))
        assert sorted(rows['L0F']) == list(range(1, 41)), (t, b)
        if 'L0F' in pol: assert pol['L0F'] == rows['L0F'], f'L0F 결정론 어긋남 {t} b{b}'
        pol.update(rows)
    return pol, tool

def margin(r, S): return r['nw'] - r['st'] if r['nw'] is not None else r['n180'] - S

out = []
P = out.append
verdict = {}
for t in ('standard', 'micro'):
    S = BASE_S[t]; pol, tool = load(t); base = pol['L0F']
    delayed = sum(1 for s in base.values() if s['st'] is not None and s['st'] != S)
    nogv = sum(1 for s in base.values() if s['nw'] is None)
    P(f'\n## {t} (기본 S 문턱 {S/1e8:.1f}억 · 기준판 L0F 가산 있는 시드 {delayed}/40 · 기준판 판정 없는 시드 {nogv}/40 · 네 묶음 L0F 시드별 줄 같음)\n')
    P('| 행 | 묶음 | 판정 값(여유 차 중앙 ÷ 기본 문턱) | 여유 차 중앙 | 이긴 시드(>0) | 도구식 위쪽 중앙(참고) | 도구 % 열(참고) | 도구 여유 차 중앙(자르기 전 · 대조) | 섞인 짝 | 등급 오른 · 내린 시드(S>A>B>C>F>판정 없음>파산) | 표시 |')
    P('|---|---|---|---|---|---|---|---|---|---|---|')
    res = {}
    for p in ORDER:
        rows = pol[p]; d, draw, pct_tool, mixed, up, dn = [], [], [], 0, 0, 0
        for s in range(1, 41):
            a, b = rows[s], base[s]
            x = margin(a, S) - margin(b, S); draw.append(x)
            if a['nw'] is None and b['nw'] is not None: x = min(x, 0)
            if (a['nw'] is None) != (b['nw'] is None): mixed += 1
            d.append(x)
            pct_tool.append((margin(a, S) - margin(b, S)) / (b['st'] if b['st'] is not None else S))
            ga, gb = GR[a['g']], GR[b['g']]
            up += ga > gb; dn += ga < gb
        v = med(d) / S; vt = medU(pct_tool); vu = medU(d) / S; w = sum(x > 0 for x in d)
        flags = []
        if mixed > 8: flags.append('섞인 짝 > 20%')
        if (up - dn) * med(d) < 0 and up != dn: flags.append('등급 갈림이 여유 차와 반대 방향')
        if abs(abs(v) - 0.10) <= 0.01 or abs(v - 0.05) <= 0.01: flags.append('경계(±1%p)')
        tm = tool.get(p)
        assert tm and abs(tm[1] / 100 - vt) < 0.00051, (t, p, tm, vt)  # 도구 % 열과 우리 셈(자르기 전)이 같은지
        res[p] = dict(v=v, vt=vt, vu=vu, w=w, d=d)
        P(f"| {p}{' (보고만)' if p in REPORT_ONLY else ''} | {FAM[p]} | **{v*100:+.1f}%** | {med(d)/1e8:+.2f}억 | {w}/40 | {vu*100:+.1f}% | {vt*100:+.1f}% | {tm[0]} | {mixed}/40 | +{up} · −{dn} | {' · '.join(flags) or '—'} |")
    def l1(key, fam_rule):
        cnt = [p for p in ORDER if p not in REPORT_ONLY]
        better = [p for p in cnt if res[p][key] >= 0.10]; worse = [p for p in cnt if res[p][key] <= -0.10]
        nb = len({FAM[p] for p in better}) if fam_rule else len(better)
        return nb >= 2 and len(worse) >= 1, better, worse, nb
    def l4(key):
        c = [p for p in ORDER if p not in REPORT_ONLY and res[p][key] >= 0.05 and res[p]['w'] >= 28]
        return bool(c), c
    P('\n| 셈 | L1 나은(≥ +10%) | L1 나쁜(≤ −10%) | 나은 수(묶음 규칙) | L1 | L4 후보(≥ +5% · 이긴 시드 ≥ 28) | L4 |')
    P('|---|---|---|---|---|---|---|')
    for key, nm in (('v', '**판정(기본 문턱 분모)**'), ('vu', '참고(기본 문턱 · 도구식 위쪽 중앙)'), ('vt', '참고(도구 % 열 = 기준판 그 판 문턱 분모 · 위쪽 중앙 · 자르기 전)')):
        for fr in ((True, False) if key == 'v' else (True,)):
            ok1, b_, w_, nb = l1(key, fr); ok4, c4 = l4(key)
            P(f"| {nm}{' · 묶음 규칙 없음(참고)' if not fr else ''} | {', '.join(b_) or '—'} | {', '.join(w_) or '—'} | {nb} | {'통과' if ok1 else '**불통과**'} | {', '.join(c4) or '—'} | {'통과' if ok4 else '**불통과**'} |")
            if key == 'v' and fr: verdict[t] = (ok1, ok4)
# README §4 「180개월 기준과 통과 여부가 갈리면 두 값을 함께 적는다」 — 참고 지표(판정에 쓰지 않음) · 같은 raw의 180개월 순자산 차 중앙 ÷ 기본 문턱 · 자르기 없음
v180 = {}
for t in ('standard', 'micro'):
    S = BASE_S[t]; pol, _ = load(t); base = pol['L0F']; r180 = {}
    for p in ORDER:
        d = [pol[p][s]['n180'] - base[s]['n180'] for s in range(1, 41)]
        r180[p] = dict(v=med(d) / S, w=sum(x > 0 for x in d))
    cnt = [p for p in ORDER if p not in REPORT_ONLY]
    better = [p for p in cnt if r180[p]['v'] >= 0.10]; worse = [p for p in cnt if r180[p]['v'] <= -0.10]
    nb = len({FAM[p] for p in better}); ok1 = nb >= 2 and len(worse) >= 1
    c4 = [p for p in cnt if r180[p]['v'] >= 0.05 and r180[p]['w'] >= 28]
    v180[t] = (ok1, bool(c4))
    P(f'\n## 참고 — 180개월 순자산 차 ({t} · README §4 · 판정에 쓰지 않음)\n')
    P('| 행 | 중앙 ÷ 기본 문턱 | 이긴 시드 |'); P('|---|---|---|')
    for p in ORDER: P(f"| {p}{' (보고만)' if p in REPORT_ONLY else ''} | {r180[p]['v']*100:+.1f}% | {r180[p]['w']}/40 |")
    P(f"\n- L1: 나은 {', '.join(better) or '—'}(묶음 {nb}) · 나쁜 {', '.join(worse) or '—'} → {'통과' if ok1 else '불통과'} · L4 후보 {', '.join(c4) or '—'} → {'통과' if c4 else '불통과'}")
P('\n## 묶기 (두 규모 모두 통과해야 봇 몫 통과 · README §2.4)\n')
for t, (a, b) in verdict.items(): P(f"- {t}: L1 {'통과' if a else '불통과'} · L4 {'통과' if b else '불통과'}")
allok = all(a and b for a, b in verdict.values())
P(f"- **게이트 L 봇 몫: {'통과' if allok else '불통과'}** (주 지표 = 판정 여유 · §2.1)")
for t, (a, b) in v180.items(): P(f"- 참고 180개월 순자산 차로 셈하면 {t}: L1 {'통과' if a else '불통과'} · L4 {'통과' if b else '불통과'} — 주 지표와 갈리면 README §4대로 두 값을 함께 올린다")
print('\n'.join(out))
