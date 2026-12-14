// 오너 1판 85개월 세이브를 정적 정책으로 이어 돌린다(MKT 대조 · docs/playtest/final/owner-1/mkt.md §2). 읽기 전용 실험 — 게임 코드를 바꾸지 않는다.
// 실행: npx tsx docs/playtest/final/owner-1/owner1-path.ts docs/playtest/final/owner-1/distillery-mvp-standard-y8m2-202612140225.json
// 한계: 오너의 다른 손질(값 · 병입 · 통 사기)이 없고, 승리 병입(12년 통 병입 · 판매) 자체는 하지 않는다 — 151개월에 K18이 남았는지 · 현금이 남았는지만 본다
import { readFileSync } from 'node:fs';
import { migrateSave } from '../../../../src/sim/migrate';
import { advanceMonth, applyAction, type GameState, type Action } from '../../../../src/sim';
import { campaignWon } from '../../../../src/sim/ledger';
const base = migrateSave(JSON.parse(readFileSync(process.argv[2]!, 'utf8')).save)!;
const act = (s: GameState, a: Action) => { const r = applyAction(s, a); if ((r as { error?: string }).error) console.log('  ! ', a.type, (r as { error?: string }).error); return r.state; };
const byName = (s: GameState, f: (n: string) => boolean) => s.commerce.products.filter((p) => f(p.name));
const restock = (s: GameState, f: (n: string) => boolean, m: number | null) => byName(s, f).reduce((t, p) => act(t, { type: 'setAutoRestock', productId: p.id, months: m } as Action), s);
const fill = (s: GameState) => act(s, { type: 'setAutoFill', settings: { kinds: ['malt', 'grain'] } } as Action);
const profit = (s: GameState) => s.commerce.products.reduce((t, p) => act(act(t, { type: 'setAutoPrice', productId: p.id, on: true } as Action), { type: 'setPricePolicy', productId: p.id, mode: 'profit' } as Action), s);
const mk0 = (s: GameState) => act(s, { type: 'setMarketing', amount: 0 } as Action);
const loan = (s: GameState) => act(s, { type: 'takeLoan', offerId: 'facility', amount: 1e9 } as Action);
const cut = (s: GameState) => restock(restock(s, (n) => /뉴본|블렌디드|3년/.test(n), null), (n) => /더 퍼스트|셰리캐스크|싱글그레인$/.test(n), 1);
const scs: { name: string; setup: (s: GameState) => GameState }[] = [
  { name: 'A 그대로', setup: (s) => s },
  { name: 'A2 + 자동 통입', setup: (s) => fill(s) },
  { name: 'B 뉴본·블렌디드·3년 끔 + 1년 1개월분 + 자동 통입', setup: (s) => fill(cut(s)) },
  { name: 'C 소주 말고 자동 납품 모두 끔 + 자동 통입', setup: (s) => fill(restock(s, (n) => !/소주/.test(n), null)) },
  { name: 'E 자동 통입 + 마케팅 0 + 전 제품 B 이익', setup: (s) => profit(mk0(fill(s))) },
  { name: 'J 시설자금 10억만', setup: (s) => loan(s) },
  { name: 'K 시설자금 + 자동 통입', setup: (s) => fill(loan(s)) },
  { name: 'I 시설자금 + 자동 통입 + 마케팅 0 + B 이익', setup: (s) => profit(mk0(fill(loan(s)))) },
];
for (const sc of scs) {
  let s = sc.setup(structuredClone(base));
  let minCash = Infinity, minAt = 0, won = 0, at151 = '';
  for (let m = s.month; m < 200 && s.status === 'running'; m++) {
    s = advanceMonth(s);
    if (s.finance.cash < minCash) { minCash = s.finance.cash; minAt = s.month; }
    if (!won && campaignWon(s)) won = s.month;
    if (s.month === 151) { const k = s.inventory.casks.find((c) => c.id === 'K18'); at151 = `151개월 현금 ${(s.finance.cash / 1e8).toFixed(2)}억 · K18 ${k?.contents ? `${k.contents.oakMonths}개월 ${Math.round(k.contents.volumeL)}L` : '없음'}`; }
  }
  console.log(sc.name.padEnd(40), s.status, '끝', s.month, '최저 현금', (minCash / 1e8).toFixed(2), '@', minAt, at151 || '(151개월 전 끝)');
}
