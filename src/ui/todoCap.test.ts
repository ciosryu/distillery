import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { foldedSummary, monthTodos, splitTodos, todoAges, TODO_FLICKER_MONTHS, TODO_LABEL, todoLineKey, TODO_ORDER, TODO_SHOWN, TODO_STALE_MONTHS, todoLabel, type Todo } from './alerts';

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
  it('10차 153개월: 9줄 → 6줄 보이고 안내 3줄이 접힌다', () => {
    // [결정 #535] 탱크 로트가 모두 300L 미만(언피티드 82 · 그레인 299 · 피티드 96L)이라 「통입 대기」는 뜨지 않는다 — 전에는 합계 477L로 떴다
    const r = splitTodos(monthTodos(load('docs/playtest/10/distillery-mvp-standard-y13m10-202611270816.json')));
    expect(ids(r.shown)).toEqual(['cutback', 'stockout', 'overhang', 'cask-bid', 'handfill', 'soju']);
    expect(foldedSummary(r.folded)).toBe('안내 3: 쌓인 현금 · 빈 옹기 · 샘플');
  });

  it('11차 163개월: 11줄 → 6줄 · 이번 달까지인 IB 입찰은 pin · 주의 2줄이 접힌 것을 요약이 말한다', () => {
    const todos = monthTodos(load('docs/playtest/11/distillery-mvp-standard-y14m8-202612051456.json'));
    expect(todos.find((x) => x.id === 'cask-bid')!.pin).toBe(true);
    const r = splitTodos(todos);
    expect(r.shown.length).toBe(TODO_SHOWN);
    expect(ids(r.shown)).toContain('cask-bid');
    // [결정 #537] 「몰트 원액 수지」(warn — 12개월 넘은 몰트 통 0 · 「더 퍼스트」 품절)가 6줄에 들어 「자동 납품 원액 없음」이 접힌다
    expect(ids(r.shown)).toContain('malt-budget');
    expect(foldedSummary(r.folded)).toBe('주의 3: 자동 납품 원액 없음 · 핸드필 통 없음 · 소주 생산 부족 / 안내 3: 통입 대기 · 쌓인 현금 · 샘플');
  });

  it('초반 세이브(12차 27개월 · 4줄)는 그대로다', () => {
    const todos = monthTodos(load('docs/playtest/12/distillery-mvp-micro-y3m4-202612070457.json'));
    expect(splitTodos(todos)).toEqual({ shown: todos, folded: [] });
  });
});

// [통합 목록 S3 3차 · 잠정] 오래 떠 있던 줄을 먼저 접는다 — 본 줄 기록(상태 밖 · uiMarks)으로 줄마다 나이를 내고, 같은 등급 안에서 새 줄을 먼저 펼친다
describe('S3 3차 — 오래 뜬 줄 먼저 접기(todoAges · splitTodos ages)', () => {
  /** 달마다 본다 — 기록을 이어 가며 나이를 돌려준다 */
  const watch = (months: [number, Todo[]][]) => { let seen: string[] = []; let ages = new Map<string, number>(); for (const [m, list] of months) { const r = todoAges(list, seen, m); seen = r.next; ages = r.ages; } return { seen, ages }; };

  it('같은 줄을 달마다 보면 나이가 는다 · 숫자만 바뀐 글은 같은 줄 · 글이 바뀌면 새 줄(PM 조건 가)', () => {
    const a = (n: number) => t('stockout', 'warn', { text: `품절 1종 — 지금 채울 수 있다: 「소주」 약 ${n.toLocaleString()}병` });
    expect(todoLineKey(a(4155))).toBe(todoLineKey(a(3900)));
    const r = watch([[10, [a(4155)]], [11, [a(3900)]], [12, [a(3000)]]]);
    expect(r.ages.get('stockout')).toBe(2);
    const changed = t('stockout', 'warn', { text: '품절 2종 — 맞는 원액이 없다: 「오크소주」 외 1개' });
    expect(watch([[10, [a(4155)]], [11, [a(3900)]], [12, [changed]]]).ages.get('stockout')).toBe(0);
  });

  it(`깜빡이는 줄 — 본 달 사이가 ${TODO_FLICKER_MONTHS}달 이하(한 달 빠졌다 돌아옴)면 잇는다 · 더 오래 빠지면 새 줄`, () => {
    const x = t('soju-supply', 'warn');
    expect(watch([[10, [x]], [11, []], [12, [x]]]).ages.get('soju-supply')).toBe(2);
    expect(watch([[10, [x]], [11, []], [12, []], [13, [x]]]).ages.get('soju-supply')).toBe(0);
  });

  it('여러 달 진행 — 지난번 화면에도 있던 줄은 건너뛴 달만큼 나이가 든다 · 같은 달에 다시 그려도 그대로 · 되돌리면 그 뒤에 처음 본 줄은 새 줄', () => {
    const x = t('casks-low', 'info');
    const y = t('idle-cash', 'info');
    const r = watch([[10, [x]], [22, [x]]]);
    expect(r.ages.get('casks-low')).toBe(12);
    const again = todoAges([x], r.seen, 22);
    expect(again.ages.get('casks-low')).toBe(12);
    expect(again.next).toEqual(r.seen);
    const later = watch([[10, [x]], [20, [x, y]]]).seen;
    expect(todoAges([x, y], later, 15).ages.get('idle-cash')).toBe(0); // 20개월에 처음 본 줄 — 15개월로 되돌리면 새 줄
    expect(todoAges([x, y], later, 15).ages.get('casks-low')).toBe(5);
  });

  it('기록은 이번 달 줄 + 최근에 빠진 줄 + 본 달 하나 — 오래 빠진 줄은 버린다', () => {
    const many = Array.from({ length: 5 }, (_, i) => t(`k${i}`, 'info'));
    const r = watch([[1, many], [2, many.slice(0, 1)], [9, many.slice(0, 1)]]);
    expect(r.seen.length).toBe(2);
    expect(r.seen.at(-1)).toBe('@view:9');
  });

  it(`상한을 넘으면 같은 등급 안에서 새 줄을 먼저 펼친다 — 오래된 줄(${TODO_STALE_MONTHS}달 이상)이 먼저 접힌다 · 위험 · pin · 등급 순서는 그대로`, () => {
    const list = [t('d', 'danger'), t('w1', 'warn'), t('w2', 'warn'), t('w3', 'warn'), t('w4', 'warn'), t('w5', 'warn'), t('w6', 'warn'), t('i1', 'info')];
    const ages = new Map([['w1', 20], ['w2', 20], ['w3', 0], ['w4', 0], ['w5', 0], ['w6', 0], ['d', 30], ['i1', 0]]);
    expect(ids(splitTodos(list).shown)).toEqual(['d', 'w1', 'w2', 'w3', 'w4', 'w5']);
    const r = splitTodos(list, TODO_SHOWN, ages);
    expect(ids(r.shown)).toEqual(['d', 'w1', 'w3', 'w4', 'w5', 'w6']); // 새 주의 넷 먼저 → 남은 한 자리에 오래된 주의(앞 줄)
    expect(ids(r.folded)).toEqual(['w2', 'i1']);
    // 오래된 주의 줄이라도 안내 줄보다는 먼저 보인다
    const two = [t('w1', 'warn'), t('w2', 'warn'), t('i1', 'info'), t('i2', 'info'), t('i3', 'info'), t('i4', 'info'), t('i5', 'info'), t('i6', 'info')];
    expect(ids(splitTodos(two, TODO_SHOWN, new Map([['w1', 50], ['w2', 50]])).shown)).toEqual(['w1', 'w2', 'i1', 'i2', 'i3', 'i4']);
  });
});

