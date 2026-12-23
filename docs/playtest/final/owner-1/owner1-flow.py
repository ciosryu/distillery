# 오너 1판 — 연차별 생산(지시 LPA)과 자동 납품 사용(결산 메모 「자동 납품 「제품」 +n병」 × 병 LPA) 집계 (MKT 대조 · mkt.md §1 ②). 손 병입은 빠진다
# 실행: python3 -I docs/playtest/final/owner-1/owner1-flow.py docs/playtest/final/owner-1/distillery-mvp-standard-y8m2-202612140225.json
import json, re, sys, collections
s = json.load(open(sys.argv[1]))['save']
prods = {p['name']: p for p in s['commerce']['products'] + s['commerce'].get('productArchive', [])}
kind = {r['id']: r['kind'] for r in s['production']['recipes']}
cat = {'whisky': 'malt', 'grain_whisky': 'grain', 'blended_whisky': 'blend', 'soju_distilled': 'soju'}
made = collections.defaultdict(float); took = collections.defaultdict(float); starved = collections.Counter()
for r in s['history']['reports']:
    y = r['month'] // 12 + 1
    for x in r['production']: made[(y, kind.get(x['recipeId'], '?'))] += x['lpa']
    for n in r['notes']:
        m = re.match(r'자동 납품 「(.+?)」 \+([\d,]+)병', n)
        if m and m.group(1) in prods:
            p = prods[m.group(1)]
            k = cat.get(p['category']) or ('nm-grain' if '그레인' in p['name'] else 'nm-malt')
            took[(y, k)] += int(m.group(2).replace(',', '')) * p['bottleMl'] / 1000 * p['abv']
        elif n.startswith('자동 납품') and '못 채웠다' in n: starved[y] += 1
print('연차 | 생산 몰트 · 그레인 · 소주 | 자동 납품 몰트 · 그레인 · 블렌디드 · 뉴본(몰트 · 그레인) · 소주 | 못 채움 메모')
for y in range(1, 9):
    print(y, '| %.0f · %.0f · %.0f | %.0f · %.0f · %.0f · %.0f · %.0f · %.0f | %d' % (made[(y, 'malt')], made[(y, 'grain')], made[(y, 'soju')], took[(y, 'malt')], took[(y, 'grain')], took[(y, 'blend')], took[(y, 'nm-malt')], took[(y, 'nm-grain')], took[(y, 'soju')], starved[y]))
