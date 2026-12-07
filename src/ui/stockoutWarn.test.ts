// [제안 P-ARCH-66] 품절 + **그 제품을 채울** 원액이 있으면 warn (7차 끝: 전 제품 품절이 info로 가장 약하게 보였다) — S3 2차에서 「병입할 통이 있으면」을 「그 제품에 맞는 원액이 있으면」으로 좁혔다
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../sim';
import { parsePlayFile } from '../store/playlog';
import { bottleableNow, monthTodos, stockoutGroups, stockoutSoon } from './alerts';

const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const P7END = 'docs/playtest/7/distillery-mvp-standard-y13m12-202611201440.json';

const P10 = 'docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json';
const P11 = 'docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json';
const P12 = 'docs/playtest/12/distillery-mvp-micro-y3m4-202612070457.json';

// [통합 목록 S3 2차 · P-PROD-85] 품절 줄을 「지금 무엇을 할 수 있나」 세 묶음으로 — 「병입할 통 n개」(어느 제품에 맞는지 모르는 수) 대신 제품마다 「약 n병」
describe('품절 등급 · 세 묶음', () => {
  it('10차 153개월: 채울 수 있는 것(소주) · 손 보충만 되는 것(위스키 넷) → warn · 병입 탭 · 묶음마다 이름 하나 + 「외 n개」', () => {
    const s = load(P10);
    const so = monthTodos(s).find((t) => t.id === 'stockout')!;
    expect(so.level).toBe('warn');
    expect(so.target).toEqual({ tab: 'bottling' });
    expect(so.text).toBe('다음 달 결품 예상 「김포 더 퍼스트」 외 2개(재고 240병 < 수요 약 353병) · 품절 5종 — 지금 채울 수 있다: 「김포 소주」 약 4,155병 · 손 보충만 된다(자동 납품의 통 범위 밖): 「김포 블렌더스 초이스」 약 1,886병 외 3개 — 병입하거나 [기존 제품 재고 보충]으로 채운다');
    expect(so.text).not.toMatch(/병입할 통/);
    const g = stockoutGroups(s, stockoutSoon(s).empty);
    expect([g.fill.length, g.byHand.length, g.none.length, g.other.length]).toEqual([1, 4, 0, 0]);
  });
  it('11차 163개월: 품절 7종 가운데 손 보충 하나 · 여섯은 맞는 원액이 없다 → warn(하나는 지금 채울 수 있다)', () => {
    const s = load(P11);
    const so = monthTodos(s).find((t) => t.id === 'stockout')!;
    expect(so.level).toBe('warn');
    expect(so.text).toBe('품절 7종 — 손 보충만 된다(자동 납품의 통 범위 밖): 「김포 싱글그레인 익셉셔널」 약 1,921병 · 맞는 원액이 없다: 「김포 소주」 외 5개(생산 지시를 늘리거나 숙성을 기다린다) — 병입하거나 [기존 제품 재고 보충]으로 채운다');
  });
  it('7차 완료 세이브: 품절 넷 모두 맞는 원액이 없다(병입할 통 33개 · 탱크 소주는 다른 제품 몫) → info · 생산 지시로 보낸다 — 통 수는 위스키 줄이 말한다', () => {
    const s = load(P7END);
    const todos = monthTodos(s);
    const so = todos.find((t) => t.id === 'stockout')!;
    expect(so.level).toBe('info');
    expect(so.target).toEqual({ anchor: 'mvp-orders' });
    expect(so.text).toBe('품절 4종 — 맞는 원액이 없다: 「김포 옹기소주」 외 2개(생산 지시를 늘리거나 숙성을 기다린다) · 직접 블렌딩 · 병입: 「김포 블렌디드 세컨드」');
    expect(bottleableNow(s).ready).toBe(33);
    expect(todos.find((t) => t.id === 'whisky')!.text).toMatch(/통 33개를 병입할 수 있다/);
  });
  it('품절이어도 병입할 원액이 없으면 info 그대로', () => {
    const s = load(P7END);
    for (const c of s.inventory.casks) if (c.contents && (c.contents.kind === 'malt' || c.contents.kind === 'grain')) c.contents = { ...c.contents, oakMonths: 0 };
    s.inventory.lots = s.inventory.lots.filter((l) => l.kind !== 'soju');
    const so = monthTodos(s).find((t) => t.id === 'stockout')!;
    expect(so.level).toBe('info');
    expect(so.text).not.toMatch(/병입할 통/);
  });
  it('[P-MGT-77] 쌓인 현금 줄 — 소주는 숙성을 기다리지 않는다 · 위스키는 지역의 법정 최소(한국 1년)', () => {
    const t = monthTodos(load(P11)).find((x) => x.id === 'idle-cash')!;
    expect(t.text).toContain('생산 지시를 늘릴 자리(소주는 다음 달부터 · 위스키는 빨라야 1년 뒤부터 판다)');
    expect(t.text).not.toContain('3년 뒤부터 판다');
  });
  it('[결정 #470 R8] 빈 통 줄 — 소주 → 나무 통을 켰으면 그 몫을 따로 말한다 · 끄면 글자 그대로', () => {
    const s = load(P12);
    const line = (x: GameState) => monthTodos(x).find((t) => t.id === 'casks-low')?.text ?? '';
    expect(line(s)).not.toContain('소주 → 나무 통');
    s.inventory.autoFill = { ...s.inventory.autoFill, casksFor: { soju: { maxCasks: 1 } } };
    expect(line(s)).toMatch(/몰트·그레인에 달마다 약 \d+통 \+ 소주 → 나무 통 약 1\.0통이 드는데 빈 통/);
  });
});
