import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../store/playlog';
import { finishTry, monthTodos } from './alerts';
import { FINISH_LABEL } from '../sim/content/market';
import type { GameState } from '../sim';

// [결정 #448] 11차 판: 60개월에 피니싱이 열렸는데 72개월까지 0번 — 오너 「피니싱은 어떻게 쓰는지 모르겠다」(docs/design/prod-finishing.md §3.3)
const p11 = (): GameState => { const r = parsePlayFile(readFileSync('docs/playtest/11/distillery-mvp-standard-y7m1-202612040614.json', 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };
const row = (s: GameState) => monthTodos(s).find((t) => t.id === 'finish-try');

describe('할 일 「피니싱을 한 번도 안 했다」 (finish-try · 결정 #448)', () => {
  it('11차 72개월: 피니싱 0번 · 몰트 위스키 제품 · 3년 넘은 몰트 통 → info 한 줄 · 닫을 수 있다 · 표기 문턱 · 배수는 규칙 값 · 숙성고로', () => {
    const s = p11();
    expect(finishTry(s)!.casks).toBeGreaterThan(0);
    const t = row(s)!;
    expect(t.level).toBe('info');
    expect(t.closable).toBe(true);
    expect(t.text).toContain(`${FINISH_LABEL.minMonths}개월 이상 두면`);
    expect(t.text).toContain(`×${FINISH_LABEL.appeal}`);
    expect(t.target).toEqual({ anchor: 'mvp-warehouse' });
  });
  it('피니싱이 잠겼거나 · 피니싱 중인 통 · 피니시 표기 제품 · 몰트 위스키 제품 없음 · 옮길 통 없음 · 시나리오 아님이면 없다', () => {
    const locked = p11(); locked.scenario!.locked = [...locked.scenario!.locked, 'action:transferCask'];
    expect(finishTry(locked)).toBeNull();
    const doing = p11();
    const c = doing.inventory.casks.find((x) => x.contents && !x.owner && x.contents.kind === 'malt')!;
    c.contents!.caskHistory = [{ typeId: 'ex_bourbon', months: c.contents!.oakMonths - 2 } as never, { typeId: 'ex_sherry', months: 2 } as never];
    expect(finishTry(doing)).toBeNull();
    const labeled = p11(); labeled.commerce.products[0] = { ...labeled.commerce.products[0], finish: 'ex_sherry' } as never;
    expect(finishTry(labeled)).toBeNull();
    const noMalt = p11(); noMalt.commerce.products = noMalt.commerce.products.filter((p) => p.category !== 'whisky');
    expect(finishTry(noMalt)).toBeNull();
    const young = p11(); for (const x of young.inventory.casks) if (x.contents) x.contents = { ...x.contents, oakMonths: 12 };
    expect(finishTry(young)).toBeNull();
    const sandbox = p11(); sandbox.scenario = undefined;
    expect(finishTry(sandbox)).toBeNull();
    expect(row(locked)).toBeUndefined();
  });
});
