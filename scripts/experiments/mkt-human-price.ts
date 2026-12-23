// 사람 판 세이브에서 사람이 실제로 매긴 값 (MKT · 문턱 2 물음 ⑤-나 근거 · docs/design/mkt-stage-t.md 「⑤-나」 절) — 세이브를 읽기만 한다.
// 제품마다 한 줄 JSON: 정책(hand = 손 가격 · A · profit · drain …) · 지금 값 · 지난 12개월 실판매가 · D 목표(= 화면 「다 팔 값」, H 12) · 기본 자동 가격 —
// 모두 그 세이브 시점 기준가(`currentSuggested`) 배수. 끝에 세이브마다 요약 한 줄(SUMMARY=1이면 요약만).
// 실행: npx tsx scripts/experiments/mkt-human-price.ts docs/playtest/{9,10,11,12}/*.json
import { readFileSync } from 'node:fs';
import { parsePlayFile } from '../../src/store/playlog';
import { currentSuggested, bestAutoPrice } from '../../src/sim/economics';
import { drainTarget } from '../../src/sim/pricePolicy';
import { calendar } from '../../src/sim/util';

const SUMMARY = process.env.SUMMARY === '1';
const med = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); const n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : NaN; }; // 짝수면 가운데 둘 평균
for (const f of process.argv.slice(2)) {
  const r = parsePlayFile(readFileSync(f, 'utf8'));
  if ('error' in r) throw new Error(`${f}: ${r.error}`);
  const s = r.save; const moy = calendar(s).monthOfYear;
  const kinds: Record<string, number> = {};
  for (const t of r.playlog?.turns ?? []) for (const [k, v] of Object.entries(t.kinds ?? {})) kinds[k] = (kinds[k] ?? 0) + v;
  const priceKinds = Object.keys(kinds).filter((k) => /rice/i.test(k)).map((k) => `${k} ${kinds[k]}`).join(' · ');
  const rep = s.history.reports.slice(-12);
  const rows: { id: string; cat: string; mode: string; stock: number; sold12: number; rev12: number; price: number; real: number | null; D: number | null; A: number | null }[] = [];
  for (const p of s.commerce.products) {
    const sold = rep.map((x) => x.sales.find((y) => y.productId === p.id)).filter((x): x is NonNullable<typeof x> => !!x);
    const b = sold.reduce((t, x) => t + x.bottles, 0); const rev = sold.reduce((t, x) => t + x.revenue, 0);
    if (p.stockBottles <= 0 && b === 0) continue;
    const sug = currentSuggested(s, p); if (!(sug > 0)) continue;
    const d = p.stockBottles > 0 ? drainTarget(s, p, moy) : null;
    const a = p.stockBottles > 0 ? bestAutoPrice(s, p, moy) : null;
    const r2 = (x: number) => Math.round(x * 100) / 100;
    rows.push({ id: p.id, cat: p.category, mode: p.autoPrice ? (p.pricePolicy?.mode ?? 'A') : 'hand', stock: p.stockBottles, sold12: b, rev12: rev,
      price: r2(p.price / sug), real: b ? r2(rev / b / sug) : null, D: d ? r2(d.price / sug) : null, A: a ? r2(a / sug) : null });
  }
  const rv = rows.reduce((t, x) => t + x.rev12, 0) || 1;
  const sold = rows.filter((x) => x.real != null && x.rev12 > 0);
  const realW = sold.reduce((t, x) => t + x.real! * x.rev12, 0) / Math.max(1, sold.reduce((t, x) => t + x.rev12, 0));
  const over2 = sold.filter((x) => x.real! > 2).reduce((t, x) => t + x.rev12, 0) / rv;
  const vsD = rows.filter((x) => x.D != null).map((x) => x.price / x.D!);
  const soldOut = rows.filter((x) => x.D == null && x.sold12 > 0).reduce((t, x) => t + x.rev12, 0) / rv;
  const auto = rows.filter((x) => x.mode !== 'hand').length;
  console.log(`\n## ${f.split('/').slice(-2).join('/')} · 월 ${s.month} · 가격 행동 ${priceKinds || '없음'}`);
  if (!SUMMARY) for (const x of rows) console.log(JSON.stringify({ ...x, rev12: Math.round(x.rev12 / 1e6) }));
  console.log(`요약: 제품 ${rows.length} · 자동 가격 켬 ${auto} · 12개월 매출 ${(rv / 1e8).toFixed(1)}억 · 실판매가/기준가(매출 가중) ${realW.toFixed(2)} · ×2 넘게 판 매출 ${(over2 * 100).toFixed(0)}% · ` +
    `재고 제품 값/다 팔 값 중앙 ${med(vsD).toFixed(2)} (±15% 안 ${vsD.filter((x) => x >= 0.85 && x <= 1.15).length} · 위 ${vsD.filter((x) => x > 1.15).length} · 아래 ${vsD.filter((x) => x < 0.85).length} / ${vsD.length}) · 다 팔린 제품 매출 ${(soldOut * 100).toFixed(0)}%`);
}
