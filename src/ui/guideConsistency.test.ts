// [결정 #441 「같은 이름의 숫자는 같은 값」 · #458 사람 판 없이 개발] 가격 길잡이 일치 시험 (MKT · 시험만 — 규칙 · 화면 출력 그대로)
// 11차 판에서 같은 제품에 한 화면 가격표는 「122,000원 · 상한」, 판매 카드 · D는 「18,300원 · 바닥」을 말했고(#445), 할 일은 기준가 53,500원 · 카드는 214,000원을 말할 뻔했다(#1424).
// 사람 판이 없으면 이런 어긋남을 화면에서 알아챌 사람이 없다 → 6 ~ 12차 사람 세이브 **모두** · 모든 제품 · 기간 넷에서 자리마다 값을 뽑아 대조한다.
// 대조하는 자리: 판매 카드(`sellThroughView`) · 한 화면 가격표(`priceTableRows`) · 정책 D 목표(`drainTarget` — 엔진이 부르는 참 상태 · 화면이 부르는 아는 상태) ·
//   정책 D 설명 줄(`policyExplain`) · B의 다 팔 값 후보(`profitPlan`) · 할 일 「안 팔리는 재고」(`unsoldStock`) · 기준가(sim `currentSuggested` · 판매 화면 · 가격표)
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlayFile } from '../store/playlog';
import { calendar, knownState, knownView, priceModeOf, type GameState, type Product } from '../sim';
import { currentSuggested } from '../sim/economics';
import { SELL_THROUGH_MIN_GAP, SELL_THROUGH_MONTHS } from '../sim/market';
import { drainTarget, PRICE_POLICY, profitPlan } from '../sim/pricePolicy';
import { unsoldStock } from './alerts';
import { currentSuggestedPrice } from './panels/Sales';
import { policyExplain } from './policyExplain';
import { priceTableRows } from './priceTableCalc';
import { CARD_SELL_THROUGH_MONTHS, sellThroughView } from './SellThroughNote';

const ROOT = 'docs/playtest';
/** 저장소에 있는 사람 판 세이브 전부 — 새 판 기록을 넣으면 저절로 대상이 된다 */
const FILES = readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory())
  .flatMap((d) => readdirSync(`${ROOT}/${d.name}`).filter((f) => f.endsWith('.json')).map((f) => `${d.name}/${f}`)).sort();
const load = (f: string): GameState => { const r = parsePlayFile(readFileSync(`${ROOT}/${f}`, 'utf8')); if ('error' in r) throw new Error(`${f}: ${r.error}`); return r.save; };
const HORIZONS = PRICE_POLICY.drainHorizons;
const won = (v: number) => `${Math.round(v).toLocaleString('ko-KR')}원`;
const shelf = (s: GameState) => s.commerce.products.filter((p) => !p.dutyFreeOnly);
/** 모든 제품을 정책 D(기간 h)로 켠 사본 — 세이브에 D를 켠 제품이 거의 없어 설명 줄을 이렇게 편다 */
const allDrain = (s: GameState, h: number): GameState =>
  ({ ...s, commerce: { ...s.commerce, products: s.commerce.products.map((p): Product => (p.dutyFreeOnly ? p : { ...p, autoPrice: true, pricePolicy: { mode: 'drain', horizon: h } })) } });

it('사람 판 세이브가 있다(대상이 비면 아래 시험이 빈 채로 통과한다)', () => {
  expect(FILES.length).toBeGreaterThanOrEqual(12);
});

/** 세이브 하나에 기간 넷 × 제품 전부를 세므로 느린 기계에서 기본 5초를 넘을 수 있다 */
const SLOW = 60_000;

describe.each(FILES)('가격 길잡이 일치 — %s', { timeout: SLOW }, (f) => {
  const s = load(f);
  const ks = knownState(s);
  const moy = calendar(s).monthOfYear;
  const kpOf = (p: Product) => ks.commerce.products.find((x) => x.id === p.id)!;

  it('기준가 — sim · 판매 화면 · 가격표가 같은 값(아는 품질)', () => {
    const rows = priceTableRows(s, ks, moy, {}, CARD_SELL_THROUGH_MONTHS, 'card');
    for (const p of shelf(s)) {
      const sug = currentSuggested(s, p);
      expect(currentSuggested(ks, kpOf(p)), p.name).toBe(sug);
      expect(currentSuggestedPrice(s, knownView(s, p)), p.name).toBe(sug);
      expect(rows.find((r) => r.id === p.id)!.suggested, p.name).toBe(sug);
    }
  });

  it('다 팔 값 — 판매 카드가 보이는 값 = 가격표 같은 기간 · 「판매 카드와 같게」 공급의 값(기간 넷)', () => {
    let shown = 0;
    for (const h of HORIZONS) {
      const rows = priceTableRows(s, ks, moy, {}, h, 'card');
      for (const p of shelf(s)) {
        const row = rows.find((r) => r.id === p.id)!;
        const v = sellThroughView(s, ks, p, moy, h);
        if (v) {
          shown++;
          expect(v.price, `${p.name} ${h}개월`).toBe(row.sellThrough);
          expect(v.edge, `${p.name} ${h}개월`).toBe(row.edge);
          expect(v.supply, `${p.name} ${h}개월`).toBe(p.stockBottles + (row.supplyUsed === 'withCasks' ? row.caskBottles : 0));
        } else if (p.stockBottles > 0 && p.price > 0 && priceModeOf(p) !== 'drain' && row.sellThrough != null) {
          // 카드가 숨기는 것은 「지금 값 ±5% 안」과 손 병입 제품의 「내릴 값」(#455 ②)뿐 — 「올릴 값」을 숨기면 안 된다
          expect(row.sellThrough, `${p.name} ${h}개월 — 카드가 올릴 값을 숨김`).toBeLessThan(p.price * SELL_THROUGH_MIN_GAP);
        }
      }
    }
    expect(shown, '카드가 값을 보이는 제품이 하나도 없으면 이 시험은 아무것도 대조하지 않는다').toBeGreaterThan(0);
  });

  it('정책 D 목표 — 엔진(참 상태) = 화면(아는 상태) = 가격표 「병 + 맞는 원액」(기간 넷)', () => {
    for (const h of HORIZONS) {
      const rows = priceTableRows(s, ks, moy, {}, h, 'withCasks');
      for (const p of shelf(s)) {
        const eng = drainTarget(s, p, moy, h), scr = drainTarget(ks, kpOf(p), moy, h);
        expect(scr, `${p.name} ${h}개월`).toEqual(eng);
        if (p.stockBottles > 0) {
          const row = rows.find((r) => r.id === p.id)!;
          expect(eng?.price ?? null, `${p.name} ${h}개월`).toBe(row.sellThrough);
          if (eng) expect(eng.cask, `${p.name} ${h}개월`).toBe(row.caskBottles);
        }
      }
    }
  });

  it('정책 D 설명 줄 — 목표 값을 그대로 말하고, D를 켠 제품의 카드 줄은 숨는다(같은 숫자를 두 번 말하지 않는다)', () => {
    let told = 0;
    for (const h of HORIZONS) {
      const d = allDrain(s, h), kd = knownState(d);
      for (const p of shelf(d)) {
        expect(sellThroughView(d, kd, p, moy, h), p.name).toBeNull();
        if (p.stockBottles <= 0 || p.price <= 0) continue;
        const t = drainTarget(kd, kd.commerce.products.find((x) => x.id === p.id)!, moy, h);
        const e = policyExplain(kd, p, moy);
        if (!t || !e) continue;
        // 한 달 한 단계 제한에 걸리면 「팔 값 목표 … 이번 달 next」, 아니면 「팔 값 next」(목표와 100원 안)
        if (Math.abs(t.price - e.next) >= 100) expect(e.line, `${p.name} ${h}개월`).toContain(`팔 값 ${won(t.price)}`);
        else expect(e.line, `${p.name} ${h}개월`).toContain(`팔 값 ${won(e.next)}`);
        expect(e.line, `${p.name} ${h}개월`).toContain(`병 ${t.stock.toLocaleString()} + 맞는 원액 ${t.cask.toLocaleString()}병을 ${h}개월에`);
        told++;
      }
    }
    expect(told).toBeGreaterThan(0);
  });

  it('B의 「다 팔 값」 후보 = 가격표 6개월 · 「판매 카드와 같게」 공급의 값', () => {
    const rows = priceTableRows(s, ks, moy, {}, SELL_THROUGH_MONTHS, 'card');
    for (const p of shelf(s)) {
      const plan = profitPlan(s, p, moy);
      if (!plan) continue;
      expect(plan.sellThrough, p.name).toBe(rows.find((r) => r.id === p.id)!.sellThrough);
    }
  });

  it('할 일 「안 팔리는 재고」 — 「내릴 값」을 말하면 판매 카드와 같은 숫자', () => {
    for (const u of unsoldStock(s)) {
      const line = u.reasons.find((r) => r.includes('내릴 값'));
      const v = sellThroughView(s, ks, u.p, moy);
      if (line) {
        expect(v?.kind, u.p.name).toBe('down');
        expect(line, u.p.name).toContain(`≈ ${v!.price.toLocaleString()}원`);
        expect(line, u.p.name).toContain(`공급 ${v!.supply.toLocaleString()}병을 ${CARD_SELL_THROUGH_MONTHS}개월에`);
      } else if (u.reasons.some((r) => r.startsWith('값이 기준가의'))) {
        // 값 까닭을 말하면서 카드의 「내릴 값」을 빼면 「기준가까지 내려라」로 읽힌다(#1424)
        expect(v?.kind ?? null, `${u.p.name} — 카드는 내릴 값을 보이는데 할 일이 기준가만 말함`).not.toBe('down');
      }
    }
  });
});
