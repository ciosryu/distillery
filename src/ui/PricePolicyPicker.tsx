import { calendar, knownState, PRICE_MODE_LABEL, priceModeOf, type GameState, type Product } from '../sim';
import { enablePreview, POLICY_BASIS, policyExplain } from './policyExplain'; // [제안 P-MKT-51] (가) 기준 · 이번 달 왜 이 값
import { premiumCost, PRICE_POLICY, SUPPLY_HINT_MONTHS, supplyHintOf, switchToTurnoverGain, type PriceMode } from '../sim/pricePolicy';
import { supplyHorizon } from '../sim/economics';
import { useGame } from '../store/game';
import { runway } from './alerts';
import { won, wonFull } from './format';

// 자동 가격 3정책 화면 (파트 MKT — [결정 #291] ①·④·⑤·⑥, architecture §10.9 ③). 명령·그릇·사유 기록은 ARCH 엔진(#388 setPricePolicy · priceLog)
//   제품별: 끔 / A 현금회전 / B 이익 / C 가격 유지(+ 목표 배수와 대가 한 줄) / D 원액 소화(+ 기간 — [결정 #441]) · 이번 달 사유 · 고를 때 한 줄 안내(P-MGT-43)
//   판매 카드 머리: 모든 제품을 [정책]으로 · 현금 위기 배너: "A로 바꾸면 이번 달 +○원(추정)" — 정보만, 자동 전환 없음

type Pick = PriceMode | 'off';
const OPTIONS: { value: Pick; label: string }[] = [
  { value: 'off', label: '끔' },
  { value: 'turnover', label: PRICE_MODE_LABEL.turnover },
  { value: 'profit', label: PRICE_MODE_LABEL.profit },
  { value: 'premium', label: PRICE_MODE_LABEL.premium },
  { value: 'drain', label: PRICE_MODE_LABEL.drain },
];
/** 정책마다 한 줄 — 무엇을 최대로 하나와 대가 */
export const POLICY_HELP: Record<PriceMode, string> = {
  turnover: '이번 달 진열 공헌이 가장 큰 값 — 재고를 빨리 돈으로 바꾼다. 다음 달 이후는 보지 않는다',
  profit: `앞으로 ${PRICE_POLICY.profitHorizon}개월 이익(같은 범주 형제 제품 포함)이 가장 큰 값의 ${Math.round(PRICE_POLICY.profitNearShare * 100)}% 안에서 지금 값에 가장 가까운 값 — 값이 덜 흔들린다. 이 제품 판매를 ${Math.round((1 - PRICE_POLICY.profitOwnSalesFloor) * 100)}% 넘게 줄이는 값(형제 쪽으로 손님을 보내려는 값)은 고르지 않는다. 「6개월에 다 팔 값」(판매 카드와 같은 셈 · 기간만 6개월)도 후보로 본다(상한을 정하지 않았으면 기준가 × 2 위로도). 한 달에 한 단계(기준가 × ${PRICE_POLICY.step})씩만 움직인다. 현금이 급할 때는 느리다`,
  premium: `정한 배수(기본 기준가 × ${PRICE_POLICY.n})를 지킨다 — 분기에만 맞추고, 재고가 ${PRICE_POLICY.premiumOverstockMonths}개월치를 넘으면 분기에 한 단계 내린다. 덜 팔리는 대신 값이 흔들리지 않는다`,
  drain: `병 재고 + 표기에 맞는 통 원액(같은 원액을 쓰는 진열 제품이 있으면 나눠 셈 · 기간 안에 통 범위 상한을 넘을 통은 넘기 전 개월만큼만 · 기간 안에 들어올 원액(곧 범위에 들 어린 통 · 최근 생산 흐름)도 센다)을 고른 기간에 나눠 팔 값 — 원액이 적으면 올려 소화를 늦추고(기준가 × ${PRICE_POLICY.drainMax}까지), 넉넉하면 내린다(기준가 × ${PRICE_POLICY.drainMin} · 이익 나는 값 중 높은 쪽까지). 한 달에 한 단계(기준가 × ${PRICE_POLICY.step})씩만 움직인다. 「한 화면 가격표」의 「병 + 맞는 원액」 다 팔 값과 같은 셈이다. 이익이나 현금은 보지 않는다`,
};
/** 고를 때 한 줄 안내(P-MGT-43) — 런웨이 6개월 미만이면 A 쪽 */
export const RUNWAY_HINT_MONTHS = 6;

const lastLog = (s: GameState, p: Product) => s.history.reports.at(-1)?.priceLog?.find((x) => x.productId === p.id);

/** 제품 한 줄의 정책 고르기 — 면세 한정판은 정책이 없다 */
export function PricePolicyPicker({ s, p }: { s: GameState; p: Product }) {
  const dispatch = useGame((g) => g.dispatch);
  if (p.dutyFreeOnly) return null;
  const mode = priceModeOf(p);
  const pick: Pick = mode ?? 'off';
  const target = p.pricePolicy?.target ?? PRICE_POLICY.n;
  const horizon = p.pricePolicy?.horizon ?? PRICE_POLICY.drainHorizon;
  const set = (m: Pick, t?: number, h?: number) => dispatch({ type: 'setPricePolicy', productId: p.id, mode: m === 'off' ? null : m, ...(m === 'premium' && t != null ? { target: t } : {}), ...(m === 'drain' && h != null ? { horizon: h } : {}) });
  const log = mode ? lastLog(s, p) : undefined;
  const cost = mode === 'premium' ? premiumCost(s, p, target, calendar(s).monthOfYear) : null;
  const r = runway(s);
  const sh = supplyHorizon(s, p, SUPPLY_HINT_MONTHS);
  const hint = supplyHintOf(mode, sh);
  const ex = mode ? policyExplain(knownState(s), p, calendar(s).monthOfYear) : null; // 아는 품질로만(I2) · 읽기만
  const pre = mode ? null : enablePreview(knownState(s), p, calendar(s).monthOfYear); // [P-MKT-54] 꺼진 제품 · 값이 B · C 범위 밖일 때만
  return (
    <div className="mt-0.5 text-[11px] text-stone-600 dark:text-stone-400">
      <label className="flex items-center gap-1" title={mode ? POLICY_HELP[mode] : `켜면 매달 판매 직전에 고른 정책대로 값을 정한다. 켤 때 미리 고른 값은 A — A로 켤 때 값이 아직 첫 출고가(기준가 × ${PRICE_POLICY.n})면 기준가에서 시작한다`}>
        자동 가격
        <select className="rounded border border-stone-300 bg-white px-1 py-0 text-[11px] dark:border-stone-700 dark:bg-stone-800" value={pick} onChange={(e) => set(e.target.value as Pick, target)} aria-label={`${p.name} 자동 가격 정책`}>
          {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {mode === 'premium' && (
          <span className="flex items-center gap-0.5">
            × <input type="number" min={PRICE_POLICY.min} max={PRICE_POLICY.max} step={0.05} defaultValue={target} key={`${p.id}:${target}`} aria-label={`${p.name} 가격 유지 배수`} title="바꾸면 다음 분기 첫 달 판매 때 반영된다(이번 달 값은 그대로)"
              className="w-14 rounded border border-stone-300 bg-white px-1 py-0 text-[11px] tabular-nums dark:border-stone-700 dark:bg-stone-800"
              onBlur={(e) => { const v = Math.round(Number(e.target.value) * 100) / 100; if (Number.isFinite(v) && v !== target && v >= PRICE_POLICY.min && v <= PRICE_POLICY.max) set('premium', v); }} />
            <span className="text-stone-500">기준가</span>
          </span>
        )}
        {mode === 'drain' && (
          <select className="rounded border border-stone-300 bg-white px-1 py-0 text-[11px] dark:border-stone-700 dark:bg-stone-800" value={horizon} onChange={(e) => set('drain', undefined, Number(e.target.value))} aria-label={`${p.name} 원액 소화 기간`} title="병 + 맞는 원액을 몇 개월에 나눠 팔까 — 길수록 천천히 팔아야 하니 값이 오른다. 바꾸면 다음 달 판매 때 반영된다(이번 달 값은 그대로)">
            {PRICE_POLICY.drainHorizons.map((h) => <option key={h} value={h}>{h}개월에</option>)}
          </select>
        )}
      </label>
      {pre && (
        <div className="text-amber-700 dark:text-amber-400" title={`B · C는 범위(기준가 × ${pre.min} ~ ${pre.max}) 안에서만 값을 정한다 — 지금 값(기준가 × ${pre.factor.toFixed(2)})은 범위 밖이라 켜는 순간 잘린다. A(현금회전) · D(원액 소화)는 범위 밖 값도 쓴다. 범위는 정책을 켠 뒤 바꿀 수 있다(어림 · 아는 품질)`}>
          {pre.restock ? '재고가 들어오는 달에' : '켜면 바로'}: {[pre.profit != null ? `B ${wonFull(pre.profit)}(${pre.profit >= p.price ? '+' : '−'}${Math.abs(Math.round((pre.profit / p.price - 1) * 100))}%)` : null, pre.premium != null ? `C ${wonFull(pre.premium)}(${pre.premium >= p.price ? '+' : '−'}${Math.abs(Math.round((pre.premium / p.price - 1) * 100))}%, 정한 배수 ×${target.toFixed(2)})` : null].filter(Boolean).join(' · ')} — 지금 값(기준가 × {pre.factor.toFixed(2)})이 B · C 범위(× {pre.min} ~ {pre.max}) {pre.factor > pre.max ? '위' : '아래'}라, 켜면 {[pre.profit != null ? 'B는 범위 끝으로' : null, pre.premium != null ? 'C는 정한 배수로' : null].filter(Boolean).join(' · ')} 간다{pre.restock ? '(지금은 재고가 없어 정책이 건너뛴다)' : ''}. A · D는 범위 밖 값도 쓴다
        </div>
      )}
      {cost && <div className="text-stone-500">이 배수면 {wonFull(cost.price)} — A(이번 달 공헌 최대 {wonFull(cost.aPrice)}) 대비 이번 달 판매 {cost.pct >= 0 ? '+' : ''}{Math.round(cost.pct * 100)}%(추정)</div>}
      {ex && <div className="text-stone-700 dark:text-stone-300" title={`${POLICY_BASIS[mode!]} — 다음 판매 직전에 이 값으로 정한다(어림 · 아는 품질 · 다른 제품 값이 바뀌면 달라질 수 있다)`}>이번 달: {ex.line}</div>}
      {ex?.warn && <div className="text-amber-700 dark:text-amber-400">⚠ {ex.warn}</div>}
      {log && <div className="text-stone-500">지난달: {log.why}</div>}
      {hint === 'refill' && <div className="text-sky-800 dark:text-sky-300" title="공급 지평(PROD) — 재고 + 지금 채울 수 있는 병 ÷ 판매 속도, 그리고 1년 안에 보충 하한에 닿는 통이 있는지">{sh.months < 1 ? '이번 달 안에' : `약 ${Math.round(sh.months)}개월 뒤`} 바닥나고, {SUPPLY_HINT_MONTHS}개월 안에 보충할 통이 없다 — 이익(B)·가격 유지(C)로 천천히 파는 쪽이 어울린다</div>}
      {hint === 'overstock' && <div className="text-sky-800 dark:text-sky-300" title="공급 지평(PROD) — 재고 + 지금 채울 수 있는 병 ÷ 판매 속도">재고(+ 지금 채울 병)가 약 {Math.round(sh.months)}개월치 쌓여 있다 — 현금회전(A)으로 돌리는 쪽이 어울린다</div>}
      {mode && mode !== 'turnover' && r.months != null && r.months < RUNWAY_HINT_MONTHS && <div className="text-amber-700 dark:text-amber-400">현금이 약 {r.months}개월 뒤 바닥난다 — 현금이 급하면 A(현금회전)가 유리하다</div>}
    </div>
  );
}

/** [제안 P-MKT-51] (가) 자동 가격 A · B · C가 무엇을 기준으로 값을 정하는지 — 판매 카드 위 한 줄씩(오너 "무슨 기준인지도 모르겠고") */
export function PolicyBasisLegend() {
  return (
    <div className="mb-2 grid gap-0.5 text-[11px] text-stone-500 dark:text-stone-400" aria-label="자동 가격 정책 기준">
      <div><b className="text-stone-600 dark:text-stone-300">자동 가격 기준</b> — 제품마다 「자동 가격」에서 고른다. 켜면 매달 판매 직전에 값을 정한다</div>
      <div>· {POLICY_BASIS.turnover}</div>
      <div>· {POLICY_BASIS.profit}</div>
      <div>· {POLICY_BASIS.premium}</div>
      <div>· {POLICY_BASIS.drain}</div>
    </div>
  );
}

/** 판매 카드 머리 — 모든 제품을 한 정책으로(면세 한정판 제외, 엔진 'all'). 지금 한 정책으로 모두 켜져 있으면 그 정책을 보인다 */
export function PricePolicyAll({ s }: { s: GameState }) {
  const dispatch = useGame((g) => g.dispatch);
  const ps = s.commerce.products.filter((p) => !p.dutyFreeOnly);
  if (!ps.length) return null;
  const modes = new Set(ps.map((p) => priceModeOf(p) ?? 'off'));
  const now: Pick | '' = modes.size === 1 ? ([...modes][0] as Pick) : '';
  return (
    <label className="inline-flex items-center gap-1 text-xs" title={`제품마다 따로 고를 수도 있다. 켤 때 미리 고른 값은 A(현금회전) — A로 켜면 아직 첫 출고가(기준가 × ${PRICE_POLICY.n})인 제품은 기준가에서 시작한다`}>
      모든 제품 자동 가격
      <select className="rounded border border-stone-300 bg-white px-1 py-0.5 text-xs dark:border-stone-700 dark:bg-stone-800" value={now}
        onChange={(e) => { const m = e.target.value as Pick; if (m) dispatch({ type: 'setPricePolicy', productId: 'all', mode: m === 'off' ? null : m }); }} aria-label="모든 제품 자동 가격 정책">
        {now === '' && <option value="">제품마다 다름</option>}
        {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** 현금 위기 배너의 정보 한 줄(#291 ⑥) — B·C로 둔 제품이 있을 때만. 자동으로 바꾸지 않는다 */
export function PolicySwitchHint({ s }: { s: GameState }) {
  const g = switchToTurnoverGain(s, calendar(s).monthOfYear, priceModeOf);
  if (!g) return null;
  return (
    <div className="mt-2 rounded border border-current/20 px-2 py-1 text-xs opacity-90">
      자동 가격을 B(이익)·C(가격 유지)로 둔 제품 {g.products}개를 A(현금회전)로 바꾸면 이번 달 공헌 <b>+{won(g.gain)}</b>(추정) — 다음 달 이후 이익은 줄 수 있다. 판매 탭에서 제품마다 바꾼다
    </div>
  );
}
