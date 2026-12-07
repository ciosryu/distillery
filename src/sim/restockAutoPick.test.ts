// [결정 #437 ①] 재고 보충 「자동으로 골라 담기」 — 10차 70개월 세이브 시나리오 (봇이 쓰지 않는 화면 기능)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrateSave } from './migrate';
import { applyAction } from './actions';
import { agePolicyFilter } from './ageBand';
import { caskFamily } from './agedCombos';
import { knownReads } from './blendTable';
import { reserveCaskIds } from './tags';
import { productFamilyShares, RESTOCK_FAMILY_NOTE_SHARE, restockFamilyNote, restockAutoPick, restockAutoPickSupported, restockBottleOptions, restockLabelMonths, restockPickDefaultBottles, restockPickFamilies, stretchPlan, type RestockPickCond } from './restockAutoPick';
import type { GameState, Product } from './types';

const load = (): GameState => migrateSave(JSON.parse(readFileSync('docs/playtest/10/distillery-mvp-standard-y6m11-202611261003.json', 'utf8')).save)!;
const prod = (s: GameState, name: string): Product => s.commerce.products.find((p) => p.name === name)!;
const keep = (s: GameState, p: Product, over: Partial<RestockPickCond> = {}): RestockPickCond => ({ minMonths: restockLabelMonths(s, p), flavor: { kind: 'keep' }, bottles: restockPickDefaultBottles(s, p), ...over });
const bottle = (s: GameState, p: Product, comps: { caskId: string; liters: number }[]) =>
  applyAction(s, { type: 'bottle', components: comps.map((x) => ({ source: 'cask' as const, id: x.caskId, liters: x.liters })), options: restockBottleOptions(p) });

describe('[결정 #437 ①] 자동으로 골라 담기', () => {
  it('더 퍼스트(1년 표기) — 지금 맛 유지: 블렌더 계획 · 원한 병 수 · 담은 그대로 병입하면 그 제품 재고에 더한다(새 제품 없음)', () => {
    const s = load();
    const p = prod(s, '김포 더 퍼스트');
    const cond = keep(s, p, { bottles: 210 });
    const r = restockAutoPick(s, p, cond);
    expect(r.error).toBeUndefined();
    expect(r.method).toBe('flavor');
    expect(r.bottles).toBeGreaterThanOrEqual(205);
    expect(r.bottles).toBeLessThanOrEqual(210);
    const n = s.commerce.products.length;
    const before = p.stockBottles;
    const res = bottle(s, p, r.components);
    expect(res.state.commerce.products.length).toBe(n);
    const after = res.state.commerce.products.find((x) => x.id === p.id)!.stockBottles;
    expect(Math.abs(after - before - r.bottles)).toBeLessThanOrEqual(2);
  });
  it('플래그십 예비(12년 후보) · 띠 정책이 빼는 통은 어떤 위스키 제품 · 어떤 조건에도 담지 않는다', () => {
    const s = load();
    const reserve = reserveCaskIds(s);
    expect(reserve.size).toBeGreaterThan(0);
    for (const p of s.commerce.products.filter((x) => restockAutoPickSupported(s, x))) {
      for (const cond of [keep(s, p), keep(s, p, { minMonths: 0 }), keep(s, p, { minMonths: 0, bottles: 5000 })]) {
        const r = restockAutoPick(s, p, cond);
        for (const x of r.components) expect(reserve.has(x.caskId)).toBe(false);
        // 담은 통은 띠 정책이 허락한 통이다(자동 납품과 같은 함수)
        const casks = r.components.map((x) => s.inventory.casks.find((c) => c.id === x.caskId)!) as Parameters<typeof agePolicyFilter>[1][number][];
        if (casks.length) expect(agePolicyFilter(s, casks).allowed.length).toBe(casks.length);
      }
    }
  });
  it('싱글몰트 5년 — 5년 넘은 통은 예비 · 띠 정책이 지켜 담지 않고 왜 비었는지 센다', () => {
    const s = load();
    const r = restockAutoPick(s, prod(s, '김포 싱글몰트 5년'), keep(s, prod(s, '김포 싱글몰트 5년')));
    expect(r.components).toEqual([]);
    expect(r.error).toBeTruthy();
    // [결정 #446] (P-ARCH-96) 10차 70개월의 5년 통은 첫 채움(12년 탄닌 감점 큼)이라 이제 자동 예비가 아니다 — 예비는 감점 작은 리필 통으로 갔다. 이 통들은 띠 정책이 지킨다
    expect(r.held.reserve).toBe(0);
    expect(r.held.policy).toBeGreaterThan(0);
  });
  it('(A) 통 계열 — 고른 계열 통만 · 품질 하한 — 아는 품질이 하한 이상인 통만 · 숙성 범위', () => {
    const s = load();
    const p = prod(s, '김포 더 퍼스트');
    const fams = restockPickFamilies(s, p, { minMonths: 12 });
    expect(fams.map((f) => f.family).sort()).toEqual(['bourbon', 'sherry', 'wine']);
    for (const f of fams) {
      const r = restockAutoPick(s, p, keep(s, p, { flavor: { kind: 'family', family: f.family } }));
      for (const x of r.components) expect(caskFamily(s.inventory.casks.find((c) => c.id === x.caskId)!)).toBe(f.family);
    }
    const reads = knownReads(s);
    const q = restockAutoPick(s, p, keep(s, p, { minKnownQuality: 70 }));
    for (const x of q.components) expect(reads.get(x.caskId)!.estQuality).toBeGreaterThanOrEqual(70);
    expect(restockAutoPick(s, p, keep(s, p, { minKnownQuality: 101 })).components).toEqual([]);
    const band = restockAutoPick(s, p, keep(s, p, { minMonths: 24, maxMonths: 48 }));
    for (const x of band.components) { const m = s.inventory.casks.find((c) => c.id === x.caskId)!.contents!.oakMonths; expect(m).toBeGreaterThanOrEqual(24); expect(m).toBeLessThanOrEqual(48); }
    expect(restockAutoPick(s, p, keep(s, p, { minMonths: 48, maxMonths: 24 })).error).toMatch(/거꾸로/);
  });
  it('I2 — 통 원액 실제 맛 · 제품 참 품질 · 참 향미를 바꿔도 고른 통 · L이 같다 · 상태를 바꾸지 않는다', () => {
    const s = load();
    const p = prod(s, '김포 더 퍼스트');
    const before = JSON.stringify(s);
    const a = restockAutoPick(s, p, keep(s, p));
    expect(JSON.stringify(s)).toBe(before);
    for (const c of s.inventory.casks) if (c.contents) c.contents = { ...c.contents, flavor: { musty: 30, oak_tannin: 99 } };
    p.quality = 99;
    p.flavor = { musty: 50 } as Product['flavor'];
    expect(restockAutoPick(s, p, keep(s, p))).toEqual(a);
  });
  it('블렌디드 — 첫 병입 레시피 비율대로 · 소주 · 뉴본은 대상이 아니다', () => {
    const s = load();
    const b = prod(s, '김포 블렌디드');
    const r = restockAutoPick(s, b, keep(s, b));
    expect(r.method).toBe('mix');
    expect(r.components.length).toBeGreaterThan(0);
    expect(restockAutoPickSupported(s, prod(s, '김포 소주'))).toBe(false);
    expect(restockAutoPickSupported(s, prod(s, '김포 뉴본 그레인'))).toBe(false);
  });
  it('[P-PROD-78] 계열 다름 알림 — 통 구성 기록(공개)의 20% 미만 계열만 알린다 · 이름이 아니라 기록 기준', () => {
    const s = load();
    const wine = prod(s, '김포 와인 바리끄'); // 이름과 달리 기록은 올로로소 98%(셰리 계열)
    const sh = productFamilyShares(wine)!;
    expect(sh.get('sherry')!).toBeGreaterThan(0.9);
    expect([...sh.values()].reduce((t, x) => t + x, 0)).toBeCloseTo(1, 6);
    expect(restockFamilyNote(wine, 'sherry')).toBeNull();
    const nb = restockFamilyNote(wine, 'bourbon')!;
    expect(nb.share).toBeLessThan(RESTOCK_FAMILY_NOTE_SHARE);
    expect(nb.top.family).toBe('sherry');
    expect(restockFamilyNote(wine, 'wine')!.share).toBe(0);
    const virgin = prod(s, '김포 버진오크'); // 버번 77 · 셰리 21 · 버진 2 → 버번 · 새 통 계열 약 79%
    expect(restockFamilyNote(virgin, 'bourbon')).toBeNull();
    expect(restockFamilyNote(virgin, 'sherry')).toBeNull(); // 21% — 20% 이상이라 알리지 않는다
    expect(restockFamilyNote(virgin, 'wine')).not.toBeNull();
    expect(restockFamilyNote({ caskMix: undefined }, 'bourbon')).toBeNull(); // 기록 없으면 알리지 않는다
  });
});

describe('[결정 #437 ①] 블렌더 계획을 부탁한 양까지 늘린다 — `stretchPlan`', () => {
  type PoolCask = Parameters<typeof stretchPlan>[0][number];
  const cask = (id: string, volumeL: number, abv = 0.6) => ({ id, contents: { volumeL, abv } }) as unknown as PoolCask;
  const lpa = (pool: PoolCask[], cs: { caskId: string; liters: number }[]) => cs.reduce((t, x) => t + x.liters * pool.find((c) => c.id === x.caskId)!.contents.abv, 0);

  it('작은 통 하나에 묶여 줄어든 계획 — 그 통은 다 쓰고 남은 몫은 나머지 통에 계획의 비율대로', () => {
    const pool = [cask('A', 10), cask('B', 200), cask('C', 200)];
    // delegatePlan이 A(10L)에 맞춰 줄인 꼴: A 50% · B 30% · C 20% → 10L · 6L · 4L (필요 60 LPA 가운데 12 LPA만)
    const r = stretchPlan(pool, [{ caskId: 'A', liters: 10 }, { caskId: 'B', liters: 6 }, { caskId: 'C', liters: 4 }], 60);
    const got = new Map(r.components.map((x) => [x.caskId, x.liters]));
    expect(got.get('A')).toBe(10);
    expect(got.get('B')! / got.get('C')!).toBeCloseTo(1.5, 1); // B : C = 30 : 20 그대로
    expect(lpa(pool, r.components)).toBeGreaterThan(59.8);
    expect(r.shortLPA).toBeLessThan(0.2);
  });

  it('이미 넉넉한 계획은 그대로 · 후보를 다 써도 모자라면 모자란 양을 돌려준다', () => {
    const pool = [cask('A', 100), cask('B', 100)];
    expect(stretchPlan(pool, [{ caskId: 'A', liters: 30 }, { caskId: 'B', liters: 20 }], 30).components).toEqual([{ caskId: 'A', liters: 30 }, { caskId: 'B', liters: 20 }]);
    const short = stretchPlan(pool, [{ caskId: 'A', liters: 30 }, { caskId: 'B', liters: 20 }], 200);
    expect(short.components).toEqual([{ caskId: 'A', liters: 100 }, { caskId: 'B', liters: 100 }]);
    expect(short.shortLPA).toBeCloseTo(200 - 120, 5);
  });

  const loadAt = (path: string): GameState => migrateSave(JSON.parse(readFileSync(path, 'utf8')).save)!;
  const fits = (s: GameState, p: Product, r: ReturnType<typeof restockAutoPick>, asked: number) => {
    expect(r.error).toBeUndefined();
    expect(r.method).toBe('flavor');
    expect(r.bottles).toBeGreaterThanOrEqual(Math.floor(asked * 0.98));
    expect(r.bottles).toBeLessThanOrEqual(asked);
    for (const x of r.components) expect(x.liters).toBeLessThanOrEqual(s.inventory.casks.find((c) => c.id === x.caskId)!.contents!.volumeL + 1e-9);
    expect(new Set(r.components.map((x) => x.caskId)).size).toBe(r.components.length);
    expect(bottle(s, p, r.components).error).toBeUndefined();
  };

  it('9차 133개월 「김포 퍼스트 배치」 — 기본 병 수 1,610병을 채운다(고치기 전: 746병 — 통 하나가 바닥나며 계획 전체가 줄었다) · 담은 그대로 병입된다', () => {
    const s = loadAt('docs/playtest/9/distillery-mvp-standard-y12m2-202611241000.json');
    const p = prod(s, '김포 퍼스트 배치');
    const cond = keep(s, p);
    expect(cond.bottles).toBe(1610);
    fits(s, p, restockAutoPick(s, p, cond), cond.bottles);
  });

  it('11차 163개월 「김포 스위트」 300병 — 블렌더 계획이 한 통(14L)에만 몫을 주면 모자란 만큼은 남은 통에서 어린 통부터 보탠다(고치기 전: 29병)', () => {
    const s = loadAt('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json');
    const p = prod(s, '김포 스위트');
    const r = restockAutoPick(s, p, keep(s, p, { bottles: 300 }));
    fits(s, p, r, 300);
    expect(r.components.length).toBeGreaterThan(1);
  });
});
