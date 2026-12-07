import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { foldedSummary, monthTodos, splitTodos, TODO_LABEL, TODO_ORDER, TODO_SHOWN, todoLabel, type Todo } from './alerts';

// [결정 #462 S3] 할 일 목록 상한 — 줄을 지우지 않고 「보이는 줄 / 접힌 줄」로 나눈다
const t = (id: string, level: Todo['level'], extra: Partial<Todo> = {}): Todo => ({ id, level, text: `${id} — 설명`, action: '가기', target: { tab: 'home' } as never, ...extra });
const ids = (xs: readonly Todo[]) => xs.map((x) => x.id);
const load = (f: string) => { const r = parsePlayFile(readFileSync(f, 'utf8')); if ('error' in r) throw new Error(r.error); return r.save; };

describe('S3 — 할 일 목록 상한(splitTodos)', () => {
  it('상한 + 1줄까지는 접지 않는다(「외 1줄」은 줄을 줄이지 못한다)', () => {
    const seven = Array.from({ length: TODO_SHOWN + 1 }, (_, i) => t(`k${i}`, 'info'));
    expect(splitTodos(seven)).toEqual({ shown: seven, folded: [] });
  });

  it('넘으면 warn → info 순서로 채우고, 보이는 줄 · 접힌 줄 모두 원래 순서를 지킨다', () => {
    const list = [t('a', 'warn'), t('b', 'info'), t('c', 'warn'), t('d', 'info'), t('e', 'warn'), t('f', 'info'), t('g', 'warn'), t('h', 'info'), t('i', 'warn')];
    const r = splitTodos(list);
    expect(ids(r.shown)).toEqual(['a', 'b', 'c', 'e', 'g', 'i']); // warn 다섯 + 첫 info
    expect(ids(r.folded)).toEqual(['d', 'f', 'h']);
  });

  it('danger · 기한이 이번 달(pin)은 뒤에 있어도 늘 보인다 — 상한을 넘으면 넘는 대로', () => {
    const list = [...Array.from({ length: 7 }, (_, i) => t(`w${i}`, 'warn')), t('late', 'info', { pin: true }), t('fire', 'danger'), t('x', 'info')];
    const r = splitTodos(list);
    expect(ids(r.shown)).toEqual(['w0', 'w1', 'w2', 'w3', 'late', 'fire']);
    const many = Array.from({ length: 9 }, (_, i) => t(`d${i}`, 'danger'));
    expect(splitTodos([...many, t('p', 'info'), t('q', 'info')]).shown.length).toBe(9);
  });

  it('줄을 잃지 않는다 — 보이는 줄 + 접힌 줄 = 전부', () => {
    const list = Array.from({ length: 14 }, (_, i) => t(`k${i}`, i % 3 === 0 ? 'danger' : i % 3 === 1 ? 'warn' : 'info'));
    const r = splitTodos(list);
    expect([...ids(r.shown), ...ids(r.folded)].sort()).toEqual(ids(list).sort());
  });

  it('접힌 줄 요약 — 등급별 개수와 종류 이름, 같은 종류는 「× n」', () => {
    expect(foldedSummary([t('handfill', 'warn'), t('unsold:P1', 'warn'), t('unsold:P2', 'warn'), t('fill', 'info'), t('sample', 'info')])).toBe('주의 3: 핸드필 통 없음 · 안 팔리는 재고 × 2 / 안내 2: 통입 대기 · 샘플');
    expect(foldedSummary([t('sample', 'info'), t('soju', 'info')])).toBe('안내 2: 샘플 · 소주 병입'); // 받은 순서대로
    expect(todoLabel('새-종류')).toBe('그 밖');
  });

  it('할 일 종류마다 짧은 이름이 있다 — alerts.ts가 내는 id가 TODO_ORDER · TODO_LABEL에 다 있다', () => {
    for (const k of TODO_ORDER) expect(TODO_LABEL[k], k).toBeTruthy();
    const src = readFileSync('src/ui/alerts.ts', 'utf8');
    const made = [...src.matchAll(/out\.push\(\{ id: [`']([a-z0-9-]+)/g)].map((m) => m[1]!);
    expect(made.length).toBeGreaterThan(30);
    for (const k of new Set(made)) expect(TODO_ORDER as readonly string[], k).toContain(k);
  });
});

describe('S3 — 사람 판 후반 세이브', () => {
  it('10차 153개월: 10줄 → 6줄 보이고 안내 4줄이 접힌다', () => {
    const r = splitTodos(monthTodos(load('docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json')));
    expect(ids(r.shown)).toEqual(['cutback', 'stockout', 'overhang', 'cask-bid', 'handfill', 'fill']);
    expect(foldedSummary(r.folded)).toBe('안내 4: 소주 병입 · 쌓인 현금 · 빈 옹기 · 샘플');
  });

  it('11차 163개월: 11줄 → 6줄 · 이번 달까지인 IB 입찰은 pin · 주의 2줄이 접힌 것을 요약이 말한다', () => {
    const todos = monthTodos(load('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json'));
    expect(todos.find((x) => x.id === 'cask-bid')!.pin).toBe(true);
    const r = splitTodos(todos);
    expect(r.shown.length).toBe(TODO_SHOWN);
    expect(ids(r.shown)).toContain('cask-bid');
    expect(foldedSummary(r.folded)).toBe('주의 2: 핸드필 통 없음 · 소주 생산 부족 / 안내 3: 통입 대기 · 쌓인 현금 · 샘플');
  });

  it('초반 세이브(12차 27개월 · 4줄)는 그대로다', () => {
    const todos = monthTodos(load('docs/playtest/12/distillery-mvp-micro-y3m4-202612070457.json'));
    expect(splitTodos(todos)).toEqual({ shown: todos, folded: [] });
  });
});
