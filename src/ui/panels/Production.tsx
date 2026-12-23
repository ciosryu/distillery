import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { rulesVersionOf, RETAIL_DEAL, slotsDifferFromCasks } from '../../sim';
import { BOTANICALS, EQUIPMENT, INGREDIENTS, YEASTS } from '../../sim/content/catalog';
import {
  basePresetOf, craftPresets, equipmentCost, flavorProfile, leverEffects, leverSummary, describeLeverEffect, monthLabel, presetAsRecipe, steadyBatch, stillDefOf, validateRecipe,
  type GameState, type ProfileAxis, type Recipe, type SpiritKind, type YeastId, } from '../../sim';
import type { PresetRecipe } from '../../sim/content/presets';
import { CUTBACK_HINT, productionCutback, productionValue, rampOutlook, RAMP_HOLD_MONTHS, recipeEconomics, whiskyExportPace, STANDARD_BOTTLE, tankFillNeed, whiskyAnnualPace, whiskySupplyForecast } from '../../sim/economics';
import { monthlyFixedCost } from '../../sim/loans';
import { isLocked } from '../../sim/scenario';
import { facilityRiskLine } from '../../sim/events'; // [결정 #444] ⑤ P-MGT-74 방재 설비 카드 — 이 입지에서 막는 재해 · 확률 · 한 번 피해(MGT)
import { orderPlan, whiskySkipCheck } from '../../sim/production';
import { useGame } from '../../store/game';
import { OPEN_FOLD_EVENT } from '../AlertsView';
import { logisticsMultiplier, regionOf, REGIONS, siteOf } from '../../sim/content/regions';
import { liters, num, pct, won } from '../format';
import { sojuSupply, SOJU_SHORT_RATIO, SOJU_STOCK_WARN_MONTHS } from '../../sim/economics';
import { Badge, Button, Card, ConfirmButton, Empty, NumberField, Select, Table, Td, TextField } from '../kit';
import { newFacilities } from '../alerts'; // #388 ① A3 새로 열린 시설 띠(ARCH · PROD 동의)
import { StillRefit, StillShapeLine } from './StillRefit'; // [결정 #418] 증류기 형태 줄 · 개조
import { equipmentMaintenance } from '../../sim/stillShape';

const KIND_LABEL: Record<SpiritKind, string> = { soju: '증류식 소주·쇼추', gin: '진', malt: '몰트', grain: '그레인', baijiu: '백주(고량주)' };

/** 두 번 눌러 확인할 설비 발주 금액 (#240 — "1억 이상 설비") */
const BIG_PURCHASE = 100_000_000;

// 생산 지시 줄의 [수정] → 레시피 편집기로 (오너 요청 2026-11-20: "이미 만든 레시피를 생산·증류소 화면에서 고치거나 지우는 기능").
// 편집기는 증류소 화면에서 접힌 블록 안에 있어 열릴 때 처음 그려진다 → 고를 레시피를 모듈 변수에 두고(열리며 읽음), 이미 열려 있으면 이벤트로 바꾼다
const EDIT_RECIPE_EVENT = 'edit-recipe';
let pendingRecipeEdit: string | null = null;
function editRecipe(id: string) {
  pendingRecipeEdit = id;
  window.dispatchEvent(new CustomEvent(EDIT_RECIPE_EVENT, { detail: id }));
  window.dispatchEvent(new CustomEvent(OPEN_FOLD_EVENT, { detail: 'mvp-craft' })); // 증류소 화면: 접힌 크래프팅 블록을 연다(생산 탭에서는 아무 일 없음)
  requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('recipe-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
}

export function Production() {
  return (
    <div className="grid min-w-0 gap-4 [&>*]:min-w-0">
      <Orders />
      <RecipeEditor />
      <Equipment />
    </div>
  );
}

/** 월 생산 지시 — MVP 증류소 탭(ui/MvpHome.tsx)에 끼울 수 있게 내보낸다 */
export function Orders() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  // 지시 대 실제 가능 배치 (A1) — 설비·인력이 모자라면 지시보다 덜 나온다. 그 사실을 지시를 바꾸는 자리에서 보인다
  const plan = useMemo(() => orderPlan(s), [s]);
  const short = plan.filter((x) => x.feasible < x.ordered);
  return (
    <Card title="월 생산 지시 (상시 — 바꿀 때까지 매달 반복)">
      <Table head={['레시피', '주종', '증류기', '배치당 산출', '배치당 원가', '원액 품질', '월 배치 수', '']}>
        {s.production.recipes.map((r) => {
          const p = steadyBatch(s, r);
          const order = s.production.orders.find((o) => o.recipeId === r.id)?.batchesPerMonth ?? 0;
          return (
            <tr key={r.id}>
              <Td className="font-medium">{r.name}</Td>
              <Td><Badge>{KIND_LABEL[r.kind]}</Badge></Td>
              <Td className="text-xs">{stillDefOf(s, r.stillId)?.nameKo ?? '—'}</Td>
              <Td right>{p ? `${num(p.lpa, 1)} LPA · ${liters(p.volumeL)} @ ${pct(p.abv)}` : '—'}</Td>
              <Td right>{p ? won(p.cost) : '—'}</Td>
              <Td right>{p ? `${p.evaluation.quality}` : '—'}</Td>
              <Td>
                <NumberField value={order} min={0} max={60} width="w-16" onCommit={(v) => dispatch({ type: 'setOrder', recipeId: r.id, batchesPerMonth: v })} />
                {(() => { const x = short.find((y) => y.recipeId === r.id); return x ? <div className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-rose-700 dark:text-rose-400">이번 달 {x.feasible}배치만 — {x.blocker}</div> : null; })()}
              </Td>
              <Td>
                <div className="flex flex-wrap gap-1">
                  <Button small variant="ghost" title="레시피 편집기(레버)에서 이 레시피를 연다 — 저장하면 다음 달 배치부터 바뀐다. 이미 만든 원액은 그대로" onClick={() => editRecipe(r.id)}>수정</Button>
                  {/* 레시피 삭제는 되돌릴 수 없다 (#240) — 편집기의 삭제와 같은 처리 */}
                  <ConfirmButton small variant="danger" armKey={`delrecipe-row-${r.id}@${s.month}`} armedLabel="한 번 더 누르면 삭제" disabled={s.production.recipes.length <= 1}
                    title={s.production.recipes.length <= 1 ? '레시피가 하나뿐이면 지울 수 없다' : undefined}
                    onConfirm={() => dispatch({ type: 'deleteRecipe', recipeId: r.id })}
                    preview={() => <>레시피 「{r.name}」를 지운다 — 이미 만든 원액은 그대로지만, 이 레시피의 생산 지시{order > 0 ? `(월 ${order}배치)` : ''}와 설정은 사라진다</>}>삭제</ConfirmButton>
                </div>
              </Td>
            </tr>
          );
        })}
      </Table>
      {/* 생산 건너뛰기 (#249 ④) — 위스키 원액은 현금이 고정비 보름치 아래면 저절로 쉬고, 소주는 이 버튼으로 이번 달만 쉰다 */}
      {short.length > 0 && (
        <div className="mt-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100">
          <b>⚠ 지시한 배치를 다 만들지 못한다</b> — {short.map((x) => `「${x.name}」 ${x.ordered}배치 중 ${x.feasible}배치(${x.blocker})`).join(' · ')}.
          {' '}설비·인력은 위에서부터 차례로 쓴다(위 레시피가 먼저). {short.some((x) => x.blocker === '발효조 부족') ? '발효조를 늘리거나(아래 설비) ' : short.some((x) => x.blocker?.startsWith('디스틸러')) ? '디스틸러를 늘리거나(직원) ' : short.some((x) => x.blocker === '증류기 가동 한도') ? '증류기를 늘리거나(아래 설비) ' : ''}지시를 줄이세요. 아래 생산비·위스키 전망은 <b>실제 만들 수 있는 배치</b>로 셈한 값이다
        </div>
      )}
      <SkipLine />
      <ProductionValueLine />
      <SojuStockLine />
      <SojuShortLine />
      <WhiskySupply />
      <p className="mt-2 text-xs text-stone-500">원액은 매달 말 탱크에 쌓입니다. 비숙성 주종(소주·진·고량주 등)은 바로 병입할 수 있고, 몰트는 {(() => { const w = regionOf(s).whisky; return w.minMonths > 0 ? `캐스크에 통입해 ${w.minMonths}개월 이상 숙성해야 "위스키"로 판매할 수 있습니다` : w.requiresOak ? '캐스크에 넣기만 하면 바로 "위스키"로 팔 수 있지만(법정 최소 숙성 없음) 3년 미만은 어린 위스키라 값을 덜 받습니다' : '숙성 없이도 "위스키"로 팔 수 있지만(법정 최소 숙성 없음) 3년 미만은 어린 위스키라 값을 덜 받습니다'; })()} 설비·인력 한도는 대시보드의 가동 계획에서 확인하세요.</p>
    </Card>
  );
}

function SkipLine() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  if (!s.scenario) return null;
  const hasSoju = s.production.orders.some((o) => o.batchesPerMonth > 0 && s.production.recipes.find((r) => r.id === o.recipeId)?.kind === 'soju');
  const skipSoju = s.production.skipSojuMonth === s.month;
  const whisky = whiskySkipCheck(s);
  if (!hasSoju && !whisky) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      {whisky && <span className="rounded bg-rose-50 px-2 py-1 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300">이번 진행 때 위스키 원액은 쉰다 — 현금 {won(whisky.cash)} &lt; 고정비 보름치 {won(whisky.threshold)}. 현금이 돌아오면 다음 달 다시 만든다(생산 지시는 그대로)</span>}
      {hasSoju && <Button small variant={skipSoju ? 'danger' : 'ghost'} onClick={() => dispatch({ type: 'skipSojuThisMonth', on: !skipSoju })} title="이번 달만 소주를 만들지 않는다(원재료·에너지비를 아낀다). 다음 달부터 다시 만든다">{skipSoju ? '이번 달 소주 건너뜀 — 취소' : '이번 달 소주 생산 건너뛰기'}</Button>}
    </div>
  );
}

/**
 * 위스키 공급 전망 (#178, 1차 MVP 플레이테스트) — 지금 숙성 중인 통·탱크 몰트·월 생산 지시로 해마다 새로 "위스키"가 되는 병 수를
 * 연 판매 속도와 나란히 보인다. 생산을 줄이면 몇 년 뒤 팔 위스키가 끊긴다는 걸 지시를 바꾸는 자리에서 바로 보게 한다
 */
/**
 * 생산비 대 고정비 · 생산이 만드는 미래 위스키를 돈으로 (#185, 2차 MVP 플레이테스트) — 2차 판은 현금을 아끼려고 생산을 0으로 했는데
 * 생산비는 월 약 300만, 고정비는 월 2,000만~3,000만이었다. 생산을 멈추면 아끼는 돈과 잃는 위스키(매출)를 나란히 보인다
 */
function ProductionValueLine() {
  const s = useGame((g) => g.state);
  const v = useMemo(() => productionValue(s), [s]);
  const pace = useMemo(() => whiskyAnnualPace(s), [s]);
  const exp = useMemo(() => whiskyExportPace(s), [s]);
  const fixed = monthlyFixedCost(s);
  const exportsLater = !!s.scenario && isLocked(s, 'system:exports');
  // 판매 속도 = 국내 판매(또는 수요 추정) + 수출 수요(#272 — 수출이 열린 뒤 국내만 보면 증산을 말리는 쪽으로 틀린다)
  const totalPace = (pace?.bottles ?? 0) + (exp?.demand ?? 0);
  if (!v.perBatch.length) return null;
  const years = Math.ceil(v.minMonths / 12);
  const one = v.perBatch[0]!;
  const money = (bottles: number) => (v.pricePerBottle != null ? <>≈ 매출 <b>{won(bottles * v.pricePerBottle)}</b>{v.marginPerBottle != null && <> · 이익 {won(bottles * v.marginPerBottle)}</>}</> : null);
  return (
    <div className={`mt-3 rounded-md border p-3 text-xs ${v.whiskyBottlesPerYear === 0 ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100' : 'border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-900'}`}>
      <div className="text-sm">
        지금 생산 지시: 월 생산비 <b>{won(v.costPerMonth)}</b>
        <span className="text-stone-500"> — 매달 나가는 고정비 {won(fixed)}의 {fixed > 0 ? pct(v.costPerMonth / fixed, 0) : '—'}</span>
      </div>
      {v.whiskyBottlesPerYear > 0 ? (
        <div className="mt-0.5">
          → {v.minMonths}개월 뒤부터 해마다 위스키 약 <b>{num(v.whiskyBottlesPerYear)}병</b> {money(v.whiskyBottlesPerYear)}
          <span className="text-stone-500"> (1년 숙성 권장 출고가 기준 추정, 만든 만큼 판다고 볼 때)</span>
        </div>
      ) : (
        <div className="mt-0.5 font-medium">
          ⚠ 몰트 생산 0 — {years}년 뒤부터 새로 팔 위스키가 없다. 생산을 멈춰 아끼는 돈은 몰트 1배치당 월 {won(one.costPerMonth)}뿐이고, 고정비 {won(fixed)}은 그대로 나간다
        </div>
      )}
      {/* 수요 한도 — 만든 만큼 다 팔리지는 않는다 (매출 추정이 과장되지 않게) */}
      {pace && totalPace > 0 && v.whiskyBottlesPerYear > totalPace * 1.2 && (
        <div className="mt-0.5 text-amber-800 dark:text-amber-300">
          단, 지금 위스키 수요 속도는 국내 연 약 {num(pace.bottles)}병({pace.basis === 'sales' ? '최근 수요 — 재고가 있던 달' : '수요 추정'})
          {exp ? <> + 수출 수요 연 약 {num(exp.demand)}병(그중 판매 {num(exp.bottles)}병)</> : ''}이다 — 그 이상은 바로 팔리지 않는다. 인지도·유통이 오르면 는다
          {exportsLater ? (rulesVersionOf(s) === 'legacy-v15' ? ' — 수출 시장이 열리면 크게 는다(후반 확인 판: 8년 차 뒤 수출이 국내만큼 팔았다)' : ` — 이 캠페인에는 수출이 없다(1.0에서 연다, 결정 #311). 국내 판로는 8년 차 대형 유통 납품(출고가의 ${Math.round(RETAIL_DEAL.priceFactor * 100)}%)으로 넓어진다`) : ''}. 남는 원액은 통에서 더 숙성해 비싸게 팔거나 현물로 판다
        </div>
      )}
      {exp && exp.demand > exp.bottles * 1.2 && (
        <div className="mt-0.5 text-emerald-800 dark:text-emerald-300">수출 수요가 판매보다 연 약 {num(exp.demand - exp.bottles)}병 많다 — 원액이 모자라 못 판 몫이다. 증산하면 이만큼은 바로 팔 곳이 있다</div>
      )}
      <CutbackLine fixed={fixed} minMonths={v.minMonths} />
      <RampLine fallback={<>몰트 1배치/월 더(「{one.name}」): 생산비 +{won(one.costPerMonth)}/월 → {v.minMonths}개월 뒤부터 해마다 위스키 +{num(one.whiskyBottlesPerYear)}병 {money(one.whiskyBottlesPerYear)}</>} />
    </div>
  );
}

/**
 * 줄인 생산 되돌리기 안내 (7차 판 완료 기록, P-PROD-61 후보) — 7차 판은 62개월에 몰트·그레인을 절반으로 줄이고 현금이 고정비 11개월 치(80개월)를 넘은 뒤에도
 * 판 끝까지(155개월) 그대로 갔다. 아래 「증산 여유」는 늘 떠 있어 눈에 띄지 않았다 → "줄인 지 n개월 · 현금 m개월 치"를 지시를 바꾸는 자리에 따로 띄운다.
 * 막지 않는다 — 판매가 줄어 일부러 줄였을 수도 있다
 */
function CutbackLine({ fixed, minMonths }: { fixed: number; minMonths: number }) {
  const s = useGame((g) => g.state);
  const c = useMemo(() => productionCutback(s, fixed), [s, fixed]);
  if (!c || c.cashMonths == null || c.monthsSince < CUTBACK_HINT.monthsSince || c.cashMonths < CUTBACK_HINT.cashMonths || c.extraWhiskyBottlesPerYear <= 0) return null;
  const tone = c.stockLow
    ? 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-100'
    : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100';
  const stock = c.whiskyMonths == null ? (c.whiskyStock > 0 ? `위스키 재고 ${num(c.whiskyStock)}병` : null) : c.whiskyStock <= 0 ? '위스키 재고 0병' : `위스키 재고 ${c.whiskyMonths.toFixed(1)}개월 치`;
  return (
    <div className={`mt-1.5 rounded border px-2 py-1.5 ${tone}`}>
      <b>{c.stockLow ? '‼' : '⚠'} 몰트·그레인을 줄인 지 {c.monthsSince}개월</b> — 지금 월 {c.current}배치({monthLabel(s.startYear, c.lastHigherMonth)}에는 {c.before}배치) · 현금은 고정비 <b>{Math.floor(c.cashMonths)}개월 치</b>
      {stock && <> · {c.stockLow ? <b>{stock}{c.soldOut > 0 ? ` · 위스키 품절 ${c.soldOut}종` : ''}</b> : stock}</>}
      <div className="mt-0.5">
        그때만큼 되돌리면 생산비 +{won(c.extraCostPerMonth)}/월 → {minMonths}개월 뒤부터 해마다 위스키 약 <b>+{num(c.extraWhiskyBottlesPerYear)}병</b>
        <span className="text-stone-600 dark:text-stone-400"> · 줄인 기간만큼 {minMonths}개월 뒤 팔 위스키와 12년 후보 통이 빈다. {c.stockLow ? '위스키가 바닥인데 생산은 줄인 그대로다 — 재고가 쌓여 줄였다면 그 재고가 다 팔렸다' : '판매가 줄어 일부러 줄였다면 그대로 두어도 된다'}</span>
      </div>
    </div>
  );
}

/**
 * 증산 전망 (#271 · #272, 2026-11-11) — 후반 확인 판 오너 답 "늘려봐야 기다리려면 한참 걸려 소용없다(오판)": P8 표준 규모에서 판 끝 5년 전에 늘려도 +3.7억이었다.
 * "얼마나 더 돌릴 수 있나(숙성고·설비) · 판 끝까지 얼마 · 판 끝 몇 개월 전까지 늘려도 회수되나"를 생산 지시 바로 아래에 보인다. 숫자는 rampOutlook(손익표·가동 계획 재사용)
 */
function RampLine({ fallback }: { fallback: ReactNode }) {
  const s = useGame((g) => g.state);
  const o = useMemo(() => rampOutlook(s), [s]);
  if (!o) return <div className="mt-0.5 text-stone-600 dark:text-stone-400">{fallback}</div>;
  const left = o.monthsLeft;
  const fmtMonths = (m: number) => (m >= 24 ? `${Math.floor(m / 12)}년${m % 12 ? ` ${m % 12}개월` : ''}` : `${m}개월`);
  const limit = o.warehouseBatches <= o.equipmentBatches ? '숙성고 자리' : '증류기·발효조·디스틸러';
  const yrs = (m: number) => `${m / 12}년 숙성`;
  return (
    <div className="mt-1.5 rounded border border-emerald-200 bg-emerald-50/60 px-2 py-1.5 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
      <div>
        <b>증산 여유:</b> 숙성고 빈 자리 <b>{num(o.freeSlots)}</b>{o.emptyCasks > 0 ? ` · 빈 나무 통 ${num(o.emptyCasks)}개` : ''} — {o.headroomBatches > 0 ? <>몰트(「{o.name}」)를 월 약 <b>{o.headroomBatches}배치</b> 더 돌려도 자리가 있다</> : <>몰트(「{o.name}」)를 <b>더 돌릴 자리가 없다</b></>}
        <span className="text-stone-600 dark:text-stone-400"> (막는 것은 {limit}: 숙성고 기준 +{o.warehouseBatches} · 설비 기준 +{o.equipmentBatches}. 지금 생산 지시를 빼고, 통 하나가 {RAMP_HOLD_MONTHS / 12}년 자리를 차지한다고 볼 때 · 1배치 ≈ 200L 통 {num(o.casksPerBatch, 2)}개)</span>
      </div>
      {left != null ? (
        <div className="mt-0.5">
          1배치/월 더 — 판 끝까지 {fmtMonths(left)}: 원료·에너지 합계 <b>{won(o.costToEnd!)}</b> · 200L 통 약 {num(o.casksToEnd!)}개 →
          {o.horizons.map((h) => (
            <div key={h.months} className="pl-3">
              {yrs(h.months)}으로 팔면: 위스키 <b>{h.bottlesToEnd! > 0 ? `+${num(h.bottlesToEnd!)}병` : '병입 전에 판이 끝난다'}</b>
              {h.bottlesToEnd! > 0 && <> · 이익 약 <b>{won(h.profitToEnd!)}</b> <span className="text-stone-500">(배치당 {num(h.bottlesPerBatch)}병 × 병당 {num(h.margin)}원)</span></>}
              {h.tailValue! > 0 && <> · 판 끝에 숙성 중인 통 평가액 약 {won(h.tailValue!)}</>}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-0.5">
          1배치/월 더: 원료·에너지 +{won(o.costPerBatch)}/월 · 200L 통 {num(o.casksPerBatch, 2)}개/월 →{' '}
          {o.horizons.map((h, i) => <span key={h.months}>{i > 0 && ' · '}{yrs(h.months)}으로 팔면 배치당 약 {num(h.bottlesPerBatch)}병 × 병당 이익 {num(h.margin)}원</span>)}
        </div>
      )}
      <div className="mt-0.5">
        {o.horizons.filter((h) => h.recoverMonths != null).map((h) => (
          left != null
            ? left >= h.recoverMonths!
              ? <div key={h.months}>✓ {yrs(h.months)}: 판 끝 약 <b>{fmtMonths(h.recoverMonths!)}</b> 전까지 늘려도 판 안에 회수된다 (지금 {fmtMonths(left)} 남음 — 늦지 않았다)</div>
              : <div key={h.months} className="text-stone-500">✗ {yrs(h.months)}: 회수 기한(판 끝 약 {fmtMonths(h.recoverMonths!)} 전)이 지났다 — 지금 늘린 몫은 이 숙성으로는 판 안에 다 회수되지 않는다</div>
            : <div key={h.months}>{yrs(h.months)}: 늘린 뒤 약 <b>{fmtMonths(h.recoverMonths!)}</b>이면 누적 이익이 원가를 넘는다</div>
        ))}
      </div>
      <div className="mt-0.5 text-[11px] text-stone-500">만든 만큼 판다고 본 어림이다(권장 출고가 기준) — 위 수요 속도를 넘는 몫은 수출·숙성 연장으로 받는다. {left != null ? '회수 기한은 판 끝에 숙성 중인 통의 평가액을 0으로 보수적으로 셈했다(실제 순자산에는 현물가로 들어간다)' : '회수 기간은 아직 숙성 중인 통의 평가액을 0으로 보수적으로 셈했다'}</div>
    </div>
  );
}

/**
 * 탱크 소주까지 센 소주 재고 (7차 판, P-PROD-62 후보) — 7차 판은 탱크에 판매 22~36개월 치 소주가 병입되지 않은 채 있었는데 할 일은 제품 재고만 세 "1.7개월 치"로 보였다.
 * 병입하지 않은 소주까지 SOJU_STOCK_WARN_MONTHS개월 치를 넘으면 소주 지시 바로 아래에 띄운다. 막지 않는다
 */
function SojuStockLine() {
  const s = useGame((g) => g.state);
  const v = useMemo(() => sojuSupply(s), [s]);
  if (v.months == null || v.months < SOJU_STOCK_WARN_MONTHS || v.tankBottles <= 0) return null;
  return (
    <div className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
      <b>⚠ 소주가 수요 약 {Math.round(v.months)}개월 치 있다</b> — 탱크 {liters(v.tankL)}(≈ {num(v.tankBottles)}병) + 제품 재고 {num(v.productBottles)}병 · 최근 3개월 수요 월 약 {num(Math.max(v.demandPerMonth, v.perMonth))}병(품절로 못 판 병 포함)
      <div className="mt-0.5">
        {v.madeBottlesPerMonth > 0
          ? <>지금 소주 지시는 매달 약 {num(v.madeBottlesPerMonth)}병을 더 만든다(생산비 {won(v.costPerMonth)}/월){v.costPerBatch != null && <> — 1배치 줄이면 월 {won(v.costPerBatch)}을 아낀다</>}</>
          : <>지금 소주 지시는 없다 — 탱크 소주를 팔 만큼 병입하면 된다</>}
        <span className="text-stone-600 dark:text-stone-400"> · 탱크 소주는 375ml·25% 병으로 어림했다. 숙성용(옹기·오크)으로 남긴 몫이면 그대로 두어도 된다</span>
      </div>
    </div>
  );
}

/**
 * [P10-5] 소주 생산 < 판매 수요 — 10차 판: 소주 지시 월 1배치(약 130 LPA)로 소주 세 제품 수요(약 200 LPA)를 못 대 「옹기소주」 자동 납품이 넉 달 멈췄다(prod.md §3).
 * 지금 지시로 매달 생기는 병(표준 병 환산) < 최근 3개월 판매 수요 × `SOJU_SHORT_RATIO`면 알린다. 화면 전용 — 상태 · 규칙 불변
 */
function SojuShortLine() {
  const s = useGame((g) => g.state);
  const v = useMemo(() => sojuSupply(s), [s]);
  if (!(v.demandPerMonth > 0) || v.madeBottlesPerMonth >= v.demandPerMonth * SOJU_SHORT_RATIO) return null;
  return (
    <div className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
      <b>⚠ 소주 생산이 판매 수요보다 적다</b> — 지금 소주 지시는 매달 약 {num(v.madeBottlesPerMonth)}병을 만드는데 최근 3개월 소주 수요는 월 약 {num(Math.round(v.demandPerMonth))}병이다.
      <div className="mt-0.5">탱크 · 옹기 · 오크 소주가 바닥나면 자동 납품이 못 채운다(옹기 · 오크 소주는 몇 달 쉬어야 쓸 수 있어 늦게 나타난다). 소주 지시를 늘리거나 값을 올린다 <span className="text-stone-600 dark:text-stone-400">· 375ml · 25% 병으로 어림했다</span></div>
    </div>
  );
}

function WhiskySupply() {
  const s = useGame((g) => g.state);
  const { rows, pace, tank } = useMemo(() => ({ rows: whiskySupplyForecast(s, 5), pace: whiskyAnnualPace(s), tank: tankFillNeed(s) }), [s]);
  const hasWhisky = rows.some((r) => r.bottles > 0) || s.production.recipes.some((r) => r.kind === 'malt' || r.kind === 'grain');
  if (!hasWhisky) return null;
  const min = Math.max(1, regionOf(s).whisky.minMonths);
  const tone = (b: number) => {
    if (!pace || pace.bottles <= 0) return 'text-stone-700';
    if (b < pace.bottles * 0.8) return 'text-red-700';
    if (b > pace.bottles * 2) return 'text-amber-700';
    return 'text-emerald-700';
  };
  const label = (y: number) => (y === 0 ? '앞으로 1년' : `${y + 1}년째`);
  const word = (b: number) => (!pace || pace.bottles <= 0 ? '' : b < pace.bottles * 0.8 ? (b === 0 ? '팔 위스키 없음' : '그해 팔 위스키 부족') : b > pace.bottles * 2 ? '남아 쌓임' : '판매 속도와 맞음');
  return (
    <div className="mt-3 rounded-md border border-stone-200 bg-stone-50 p-3">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium">위스키 공급 전망 — 해마다 새로 팔 수 있게 되는 병 수 (700ml·40%)</span>
        <span className="text-xs text-stone-600">
          {pace ? <>연 수요 속도 ≈ <b>{num(pace.bottles)}병</b> ({pace.basis === 'sales' ? '재고가 있던 달의 수요(판매 + 재고가 모자라 못 판 몫) 최근 3개월 평균 × 12' : '수요 추정 — 아직 판매 기록 없음'})</> : '몰트 레시피가 없어 수요를 계산할 수 없습니다'}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2 text-center">
        {rows.map((r) => (
          <div key={r.year} className="min-w-0 rounded bg-white px-1 py-1.5" title={`숙성 중인 통 ${num(r.fromCasks)} · 탱크 몰트 ${num(r.fromTank)} · 생산 지시 ${num(r.fromOrders)}`}>
            <div className="text-[11px] text-stone-500">{label(r.year)}</div>
            <div className={`text-sm font-semibold tabular-nums ${tone(r.bottles)}`}>{num(r.bottles)}</div>
            {/* 색만으로는 뜻이 안 읽혔다(2차 플레이테스트) — 말로 붙인다 */}
            <div className={`text-[10px] ${tone(r.bottles)}`}>{word(r.bottles)}</div>
            <div className="truncate text-[10px] text-stone-400">통 {num(r.fromCasks)} · 탱크 {num(r.fromTank)} · 지시 {num(r.fromOrders)}</div>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-stone-500">
        숙성 {min}개월을 채워 "위스키"가 되는 때로 셉니다(증발 연 5% 근사). <span className="text-red-700">빨강</span> = 수요 속도의 80% 미만(그해 팔 위스키가 모자람),{' '}
        <span className="text-emerald-700">초록</span> = 적정, <span className="text-amber-700">노랑</span> = 2배 넘음(재고가 쌓임). 지금 생산을 줄이면 {Math.ceil(min / 12)}년 뒤 칸부터 줄어듭니다.
        {tank.liters > 0 && (
          <> 탱크 몰트 {liters(tank.liters)}는 지금 통입한다고 본 값입니다 — 200L 통 약 {num(tank.casks200)}개{slotsDifferFromCasks(s) ? `(${num(tank.casks200)}칸)` : ''}가 필요하고 숙성고 남은 자리는 {num(tank.freeSlots)}{slotsDifferFromCasks(s) ? '칸' : '개'}{/* #360 — 자리는 칸으로 센다(tankFillNeed.freeSlots = 정원 − slotsUsed) · 200L 통은 1칸 (PM 2026-11-24) */}{tank.casks200 > tank.freeSlots ? <b className="text-red-700"> (자리 부족 — 숙성고를 늘리지 않으면 그만큼 늦어집니다)</b> : ''}.</>
        )}
      </p>
    </div>
  );
}

type Draft = Omit<Recipe, 'id'> & { id?: string };

function blankDraft(s: GameState, kind: SpiritKind): Draft {
  const stillId = s.production.equipment.find((e) => EQUIPMENT[e.catalogId]?.kind === 'still')?.id ?? '';
  const base: Draft = { name: `새 ${KIND_LABEL[kind]} 레시피`, kind, mashBill: [], botanicals: [], botanicalMethod: 'steep', yeast: 'distillers', fermentDays: 4, runs: 1, cut: { c1: 0.12, c2: 0.72 }, pressure: 'atmospheric', stillId };
  // 지역 첫 소주 프리셋의 원료·효모·발효 기간 (지역 데이터, S-3). 소주 프리셋이 없는 지역은 한국식 기본값
  if (kind === 'soju') {
    const p = regionOf(s).presets.find((x) => x.kind === 'soju') ?? REGIONS.KR.presets.find((x) => x.kind === 'soju')!;
    return { ...base, mashBill: p.mashBill.map((m) => ({ ...m })), yeast: p.yeast, fermentDays: p.fermentDays };
  }
  if (kind === 'baijiu') return { ...base, mashBill: [{ ingredientId: 'sorghum', ratio: 0.85 }, { ingredientId: 'daqu', ratio: 0.15 }], yeast: 'nuruk_native', fermentDays: 28, cut: { c1: 0.1, c2: 0.75 } };
  if (kind === 'gin') return { ...base, botanicals: [{ botanicalId: 'juniper', gramsPerL: 20 }, { botanicalId: 'coriander', gramsPerL: 6 }], fermentDays: 0, cut: { c1: 0.08, c2: 0.8 } };
  if (kind === 'grain') {
    const column = s.production.equipment.find((e) => EQUIPMENT[e.catalogId]?.kind === 'still' && (EQUIPMENT[e.catalogId] as { stillType: string }).stillType === 'column');
    return { ...base, stillId: column?.id ?? stillId, mashBill: [{ ingredientId: 'corn', ratio: 0.9 }, { ingredientId: 'malt_unpeated', ratio: 0.1 }], fermentDays: 3, runs: 1, cut: { c1: 0.05, c2: 0.95 } };
  }
  return { ...base, mashBill: [{ ingredientId: 'malt_unpeated', ratio: 1 }], runs: 2, cut: { c1: 0.15, c2: 0.72 } };
}

/** 프리셋 → 편집 초안. 증류기는 첫 증류기 (새 게임 프리셋과 같은 규칙) */
function presetDraft(s: GameState, p: PresetRecipe): Draft {
  const stillId = s.production.equipment.find((e) => EQUIPMENT[e.catalogId]?.kind === 'still')?.id ?? '';
  return { ...structuredClone(p), stillId };
}

/** 감압 증류기 / 상압(그 밖의 단식) 증류기 인스턴스 */
const stillsOf = (s: GameState) => s.production.equipment.filter((e) => EQUIPMENT[e.catalogId]?.kind === 'still');
const vacuumStillOf = (s: GameState) => stillsOf(s).find((e) => stillDefOf(s, e.id)?.vacuum);
const plainStillOf = (s: GameState) => stillsOf(s).find((e) => { const d = stillDefOf(s, e.id); return d && !d.vacuum && d.stillType !== 'column'; });

/** 향미 프로필 레이더 — 기준 프리셋(점선)과 지금 초안(채움). 뉴메이크는 값이 작아 눈금을 최댓값에 맞춘다(25 단위) */
export function ProfileRadar({ base, draft, size = 230, layers }: { base?: ProfileAxis[]; draft: ProfileAxis[]; size?: number; layers?: { axes: ProfileAxis[]; color: string; label: string }[] }) {
  const c = size / 2;
  const r = c - 34;
  const n = draft.length;
  const top = Math.min(100, Math.max(25, Math.ceil(Math.max(...draft.map((a) => a.value), ...(base ?? []).map((a) => a.value), ...(layers ?? []).flatMap((l) => l.axes.map((a) => a.value))) / 25) * 25));
  const pt = (i: number, v: number) => {
    const ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const k = Math.max(0, Math.min(top, v)) / top;
    return [c + Math.cos(ang) * r * k, c + Math.sin(ang) * r * k] as const;
  };
  const poly = (axes: ProfileAxis[]) => axes.map((a, i) => pt(i, a.value).join(',')).join(' ');
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={`향미 프로필 (눈금 최대 ${top})`} className="text-stone-400 dark:text-stone-600">
      {[0.25, 0.5, 0.75, 1].map((g) => <polygon key={g} points={draft.map((_, i) => pt(i, g * top).join(',')).join(' ')} fill="none" stroke="currentColor" strokeOpacity={0.35} />)}
      {draft.map((a, i) => {
        const [x, y] = pt(i, top);
        const [lx, ly] = pt(i, top * 1.28);
        return (
          <g key={a.id}>
            <line x1={c} y1={c} x2={x} y2={y} stroke="currentColor" strokeOpacity={0.3} />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" className="fill-stone-600 text-[9px] dark:fill-stone-300">{a.label}</text>
          </g>
        );
      })}
      {/* 원액별 선 (블렌딩) — 가늘게, 결과(채움) 밑에 */}
      {layers?.map((l) => <polygon key={l.label} points={poly(l.axes)} fill="none" stroke={l.color} strokeOpacity={0.85} strokeWidth={1} aria-label={l.label} />)}
      {base && <polygon points={poly(base)} className="fill-none stroke-stone-500 dark:stroke-stone-400" strokeWidth={1.2} strokeDasharray="4 3" />}
      <polygon points={poly(draft)} className="fill-amber-500/30 stroke-amber-600 dark:stroke-amber-400" strokeWidth={1.5} />
      <text x={size - 4} y={size - 4} textAnchor="end" className="fill-stone-500 text-[9px]">눈금 {top}</text>
    </svg>
  );
}

const delta = (v: number, digits = 1) => (Math.abs(v) < 0.05 ? '' : ` (${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)})`);

/**
 * 레시피 · 크래프팅 (mvp.md §1.2, 결정 #134 — #156)
 * 프리셋으로 시작한다. "고급 설정"을 열면 주종별 레버가 보이고, 결과는 향미 프로필 + 품질 + "무엇이 무엇을 바꿨나" 한 줄.
 * 몰트·소주는 레버 화면, 그 밖의 주종(샌드박스)은 자유 편집기
 */
/** MVP 증류소 탭이 접어서 끼운다 (크래프팅 레버, #156) */
export function RecipeEditor() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const [draft, setDraft] = useState<Draft>(() => {
    const pick = s.production.recipes.find((r) => r.id === pendingRecipeEdit) ?? s.production.recipes[0]!;
    pendingRecipeEdit = null;
    return { ...pick };
  });
  // 생산 지시 줄의 [수정] (editRecipe) — 이미 열려 있으면 고른 레시피로 바꾼다
  useEffect(() => {
    const on = (e: Event) => { const r = s.production.recipes.find((x) => x.id === (e as CustomEvent).detail); if (r) { setDraft({ ...r }); pendingRecipeEdit = null; } };
    window.addEventListener(EDIT_RECIPE_EVENT, on);
    return () => window.removeEventListener(EDIT_RECIPE_EVENT, on);
  }, [s.production.recipes]);
  // 시나리오(MVP) 증류소 탭은 이 카드를 이미 접어 둔다 → 펼쳤으면 레버를 바로 보여 준다(두 번 접으면 못 찾는다 — 플레이테스트 2026-11-07)
  const [advanced, setAdvanced] = useState(() => !!s.scenario);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const errs = validateRecipe(s, { ...draft, id: draft.id ?? 'new' } as Recipe);
  const presets = useMemo(() => craftPresets(s), [s]);
  const basePreset = useMemo(() => basePresetOf(s, draft), [s, draft]);
  const result = useMemo(() => {
    if (errs.length) return null;
    const r = { ...draft, id: 'preview' } as Recipe;
    const v = steadyBatch(s, r);
    if (!v) return null;
    const base = basePreset ? presetAsRecipe(s, basePreset, r) : null;
    const b = base && !validateRecipe(s, base).length ? steadyBatch(s, base) : null;
    const effects = base && b ? leverEffects(s, base, r) : [];
    return { v, b, effects, profile: flavorProfile(r.kind, v.flavor), baseProfile: b ? flavorProfile(r.kind, b.flavor) : undefined };
  }, [s, draft, errs.length, basePreset]);
  const lever = draft.kind === 'malt' || draft.kind === 'soju';

  return (
    <div id="recipe-editor" className="scroll-mt-4">
    <Card
      title="레시피 · 크래프팅"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Select
            label="내 레시피" value={draft.id ?? ''}
            options={[{ value: '', label: '(새 레시피)' }, ...s.production.recipes.map((r) => ({ value: r.id, label: r.name }))]}
            onChange={(id) => { const r = s.production.recipes.find((x) => x.id === id); setDraft(r ? { ...r } : blankDraft(s, 'malt')); }}
          />
        </div>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-xs font-semibold text-stone-500">프리셋으로 시작</span>
        {presets.map((p) => <Button key={p.name} small onClick={() => setDraft(presetDraft(s, p))}>{p.name}</Button>)}
        {!s.scenario && regionOf(s).allowedKinds.map((k) => <Button key={k} small variant="ghost" onClick={() => { setDraft(blankDraft(s, k)); setAdvanced(true); }}>+ 빈 {KIND_LABEL[k]}</Button>)}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] [&>*]:min-w-0">
        <div className="grid min-w-0 content-start gap-3 [&>*]:min-w-0">
          <div className="flex flex-wrap items-end gap-3">
            <TextField label="이름" value={draft.name} onChange={(v) => set({ name: v })} width="w-56" />
            <Badge tone="info">{KIND_LABEL[draft.kind]}</Badge>
            {basePreset && <span className="text-xs text-stone-500">기준 프리셋: {basePreset.name}</span>}
          </div>

          <div>
            <Button small variant={advanced ? 'secondary' : 'primary'} onClick={() => setAdvanced((v) => !v)}>{advanced ? '▾ 고급 설정 닫기' : '▸ 고급 설정 열기 — 원료·효모·발효·증류·컷을 바꾼다'}</Button>
          </div>

          {advanced && (lever ? <LeverControls s={s} draft={draft} set={set} /> : <FreeControls s={s} draft={draft} set={set} />)}

          {errs.length > 0 && <ul className="list-disc pl-4 text-xs text-rose-700 dark:text-rose-400">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={errs.length > 0} onClick={() => {
              if (dispatch({ type: 'saveRecipe', recipe: draft }) && !draft.id) {
                const added = useGame.getState().state.production.recipes.at(-1);
                if (added) setDraft({ ...added });
              }
            }}>{draft.id ? '레시피 저장' : '새 레시피로 추가'}</Button>
            {draft.id && <Button onClick={() => set({ id: undefined, name: `${draft.name} (변형)` })}>복제해서 새로</Button>}
            {/* 레시피 삭제는 되돌릴 수 없다 (#240) — 이미 만든 원액은 그대로지만 레시피(레버 설정)는 사라진다 */}
            {draft.id && <ConfirmButton variant="danger" armKey={`delrecipe-${draft.id}@${s.month}`} armedLabel="한 번 더 누르면 삭제" onConfirm={() => { dispatch({ type: 'deleteRecipe', recipeId: draft.id! }); setDraft(blankDraft(s, draft.kind)); }}
              preview={() => <>레시피 「{draft.name}」를 지운다 — 이미 만든 원액은 그대로지만, 이 레시피의 생산 지시와 설정은 사라진다</>}>삭제</ConfirmButton>}
          </div>
          {draft.id && <p className="text-xs text-stone-500">저장하면 다음 달 배치부터 바뀐 레시피로 만든다. 이미 만든 원액은 그대로다.</p>}
        </div>

        <div className="w-full lg:w-72">
          <div className="text-xs font-semibold text-stone-500">배치 1회 예상 (뉴메이크 · 초류·후류를 다시 넣는 둘째 달부터의 값 — 첫 배치는 조금 적다){result?.baseProfile ? ' — 점선 = 기준 프리셋' : ''}</div>
          {result ? (
            <>
              <ProfileRadar base={result.baseProfile} draft={result.profile} />
              <dl className="grid grid-cols-2 gap-x-2 text-xs">
                <dt className="text-stone-500">품질</dt><dd className="text-right font-semibold tabular-nums">{result.v.evaluation.quality}{result.b ? delta(result.v.evaluation.quality - result.b.evaluation.quality) : ''}</dd>
                <dt className="text-stone-500">이취</dt><dd className="text-right tabular-nums">{result.v.evaluation.offnotes}{result.b ? delta(result.v.evaluation.offnotes - result.b.evaluation.offnotes) : ''}</dd>
                <dt className="text-stone-500">산출</dt><dd className="text-right tabular-nums">{num(result.v.lpa, 1)} LPA{result.b && result.b.lpa > 0 ? delta((result.v.lpa / result.b.lpa - 1) * 100, 0).replace(')', '%)') : ''}</dd>
                <dt className="text-stone-500">액량·도수</dt><dd className="text-right tabular-nums">{liters(result.v.volumeL)} · {pct(result.v.abv)}</dd>
                <dt className="text-stone-500">원가</dt><dd className="text-right tabular-nums">{won(result.v.cost)}</dd>
                <dt className="text-stone-500">가까운 스타일</dt><dd className="text-right">{result.v.evaluation.style ?? '—'}</dd>
              </dl>
              {(draft.kind === 'malt' || draft.kind === 'grain') && <p className="mt-1 text-[11px] text-stone-500">위스키 육각형으로 본다 — 우디·스위트는 캐스크 숙성이 채운다. 숙성고의 샘플도 같은 여섯 축이다.</p>}
            </>
          ) : <Empty>오류를 고치면 미리보기가 표시됩니다</Empty>}
        </div>
      </div>

      {result && (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100" aria-live="polite">
          <b>무엇이 무엇을 바꿨나</b> — {leverSummary(result.effects)}
          {advanced && result.effects.length > 2 && (
            <ul className="mt-1 list-disc pl-5 text-xs">{result.effects.map((e) => <li key={e.lever}>{describeLeverEffect(e)}</li>)}</ul>
          )}
          {result.effects.length > 1 && <div className="mt-1 text-[11px] opacity-80">레버마다 그것 하나만 바꿨을 때의 효과다. 레버끼리 영향을 주고받아(예: 컷 × 증류 횟수) 합이 전체 변화와 다를 수 있다.</div>}
        </div>
      )}
      {!errs.length && <UnitEconomics s={s} recipe={{ ...draft, id: draft.id ?? 'preview' } as Recipe} />}
    </Card>
    </div>
  );
}

/**
 * 한 병에 얼마 남나 (#173, 플레이테스트 2026-11-07 "원가와 판매가의 임팩트를 알기 쉽게") — 실제 병입·판매와 같은 식(sim/economics.ts).
 * 원가 → 출고가 → 유통비 → 병당 이익, 그리고 한 달에 팔 수 있는 양 대 이 레시피의 월 생산량
 */
function UnitEconomics({ s, recipe }: { s: GameState; recipe: Recipe }) {
  const rows = useMemo(() => recipeEconomics(s, recipe), [s, recipe]);
  if (!rows.length) return null;
  const aged = recipe.kind === 'malt' || recipe.kind === 'grain';
  const fmt = aged ? STANDARD_BOTTLE.whisky : STANDARD_BOTTLE.soju;
  const batches = s.production.orders.find((o) => o.recipeId === recipe.id)?.batchesPerMonth ?? 0;
  const first = rows[0]!;
  const perMonth = batches * first.bottlesPerBatch;
  return (
    <div className="mt-3 rounded-md border border-stone-200 p-3 text-sm dark:border-stone-700">
      <div className="mb-1 font-semibold">한 병에 얼마 남나 <span className="text-xs font-normal text-stone-500">— {fmt.bottleMl}ml·{Math.round(fmt.abv * 100)}% 표준 병{aged ? ', 숙성은 새 버번 배럴·평균 기후로 굴린 예상' : ''}</span></div>
      <Table head={[aged ? '숙성' : '시점', '예상 품질', '병당 원가 (원액 + 병·포장)', '출고가', '유통비', '병당 이익', '한 달 수요']}>
        {rows.map((r) => (
          <tr key={r.months}>
            <Td>{r.months ? `${r.months / 12}년` : '바로 병입'}</Td>
            <Td right>{r.quality}</Td>
            <Td right>{won(r.spiritCost + r.packCost)} <span className="text-xs text-stone-500">({won(r.spiritCost)} + {won(r.packCost)})</span></Td>
            <Td right>{won(r.price)}</Td>
            <Td right>{won(r.distribution)}</Td>
            <Td right><span className={r.margin < 0 ? 'font-semibold text-rose-700 dark:text-rose-400' : 'font-semibold text-emerald-700 dark:text-emerald-400'}>{won(r.margin)}</span></Td>
            <Td right>약 {num(r.demandPerMonth)}병</Td>
          </tr>
        ))}
      </Table>
      <p className="mt-2 text-xs text-stone-600 dark:text-stone-300">
        배치 1회 = 약 {num(first.bottlesPerBatch)}병{aged ? '(숙성 1년 뒤)' : ''}.{' '}
        {batches > 0
          ? <>지금 지시(월 {batches}배치)면 한 달에 약 <b>{num(perMonth)}병</b>을 만드는데, 지금 팔 수 있는 양은 <b>약 {num(first.demandPerMonth)}병</b>이다{perMonth > first.demandPerMonth * 2 ? <span className="text-rose-700 dark:text-rose-400"> — 만든 만큼 다 못 판다. 남는 술은 병입하지 말고 탱크·통에 두거나 원액째 팔자</span> : ''}.</>
          : <>지금 팔 수 있는 양은 한 달 약 {num(first.demandPerMonth)}병이다.</>}
        {' '}한 달 수요는 인지도·유통(영업)·마케팅이 오르면 는다. 출고가는 품질로 정한 권장가이고, 세금은 손님이 낸다(우리 현금에는 출고가만 남는다).
      </p>
    </div>
  );
}

type SetDraft = (patch: Partial<Draft>) => void;

/** 컷 포인트 — 최종 증류 회차 */
function CutSliders({ draft, set }: { draft: Draft; set: SetDraft }) {
  return (
    <div className="grid gap-1">
      <div className="text-xs font-semibold text-stone-500">컷 포인트 (최종 증류 회차) — 본류를 넓히면 수율·무게감↑, 이취↑ / 좁히면 깔끔하지만 수율↓</div>
      <label className="flex items-center gap-2 text-sm">
        <span className="w-28 text-stone-600 dark:text-stone-300">초류→본류 {draft.cut.c1.toFixed(2)}</span>
        <input type="range" min={0} max={0.4} step={0.01} value={draft.cut.c1} onChange={(e) => set({ cut: { ...draft.cut, c1: Number(e.target.value) } })} className="w-56 accent-amber-700" aria-label="초류 컷" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="w-28 text-stone-600 dark:text-stone-300">본류→후류 {draft.cut.c2.toFixed(2)}</span>
        <input type="range" min={0.5} max={0.95} step={0.01} value={draft.cut.c2} onChange={(e) => set({ cut: { ...draft.cut, c2: Number(e.target.value) } })} className="w-56 accent-amber-700" aria-label="후류 컷" />
      </label>
    </div>
  );
}

/** MVP 크래프팅 레버 — 몰트: 맥아·효모·발효 기간·증류 횟수·컷 / 소주: 주원료·발효제 비율·효모·발효 기간·상압/감압·컷 (mvp.md §1.2) */
function LeverControls({ s, draft, set }: { s: GameState; draft: Draft; set: SetDraft }) {
  const siteId = siteOf(s).id;
  const usable = Object.values(INGREDIENTS).filter((i) => (i.kinds as string[]).includes(draft.kind) && (!i.sites || i.sites.includes(siteId)));
  const yeast = <Select label="효모" value={draft.yeast} options={(Object.keys(YEASTS) as YeastId[]).map((y) => ({ value: y, label: YEASTS[y].nameKo }))} onChange={(v) => set({ yeast: v })} />;
  const ferment = <NumberField label="발효 기간" value={draft.fermentDays} min={2} max={28} width="w-16" suffix="일" onCommit={(v) => set({ fermentDays: v })} />;
  const stills = stillsOf(s);
  const stillPick = stills.length > 1 && draft.pressure !== 'vacuum' && (
    <Select label="증류기" value={draft.stillId} options={stills.map((e) => ({ value: e.id, label: `${EQUIPMENT[e.catalogId]!.nameKo}${e.readyMonth > s.month ? ' (설치 중)' : ''}` }))} onChange={(v) => set({ stillId: v })} />
  );

  if (draft.kind === 'malt') {
    const mixed = draft.mashBill.length !== 1;
    const malts = usable.filter((i) => !i.starter);
    return (
      <div className="grid gap-3 rounded-md border border-stone-200 p-3 dark:border-stone-700">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="맥아" value={mixed ? '__mix' : draft.mashBill[0]!.ingredientId}
            options={[...(mixed ? [{ value: '__mix', label: `직접 배합 (${draft.mashBill.length}종)` }] : []), ...malts.map((o) => ({ value: o.id, label: `${o.nameKo} — ${won(o.pricePerKg)}/kg` }))]}
            onChange={(v) => { if (v !== '__mix') set({ mashBill: [{ ingredientId: v, ratio: 1 }] }); }} />
          {yeast}
          {ferment}
          <Select label="증류 횟수" value={String(draft.runs) as '1' | '2'} options={[{ value: '1', label: '1회 (무겁고 수율↑)' }, { value: '2', label: '2회 (깔끔)' }]} onChange={(v) => set({ runs: Number(v) as 1 | 2 })} />
          {stillPick}
        </div>
        <p className="text-xs text-stone-500">맥아 = 향의 바탕(피티드는 피트, 국산은 곡물·과일). 효모·발효 기간 = 과일 에스테르(몰트는 6일을 넘기면 산미가 올라온다). 증류 횟수·컷 = 무게감과 이취의 저울.</p>
        <CutSliders draft={draft} set={set} />
      </div>
    );
  }

  // 소주: 주원료 + 발효제(누룩) 비율. 배합이 이 모양이 아니면(3종 이상) 첫 두 항목으로 읽는다
  const bases = usable.filter((i) => !i.starter);
  const starters = usable.filter((i) => i.starter);
  const main = draft.mashBill.find((m) => !INGREDIENTS[m.ingredientId]?.starter) ?? draft.mashBill[0];
  const starter = draft.mashBill.find((m) => INGREDIENTS[m.ingredientId]?.starter);
  const starterRatio = starter?.ratio ?? 0;
  const setMash = (mainId: string, starterId: string | undefined, ratio: number) =>
    set({ mashBill: starterId && ratio > 0 ? [{ ingredientId: mainId, ratio: 1 - ratio }, { ingredientId: starterId, ratio }] : [{ ingredientId: mainId, ratio: 1 }] });
  const vac = vacuumStillOf(s);
  const plain = plainStillOf(s);
  return (
    <div className="grid gap-3 rounded-md border border-stone-200 p-3 dark:border-stone-700">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="주원료" value={main?.ingredientId ?? ''} options={bases.map((o) => ({ value: o.id, label: `${o.nameKo} — ${won(o.pricePerKg)}/kg` }))} onChange={(v) => setMash(v, starter?.ingredientId ?? starters[0]?.id, starterRatio)} />
        {starters.length > 0 && <Select label="발효제" value={starter?.ingredientId ?? starters[0]!.id} options={starters.map((o) => ({ value: o.id, label: o.nameKo }))} onChange={(v) => setMash(main!.ingredientId, v, starterRatio || 0.08)} />}
        {starters.length > 0 && <NumberField label="발효제 비율" value={Math.round(starterRatio * 100)} min={0} max={40} width="w-16" suffix="%" onCommit={(v) => setMash(main!.ingredientId, starter?.ingredientId ?? starters[0]!.id, v / 100)} />}
        {yeast}
        {ferment}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-xs font-semibold text-stone-500">증류 방식</span>
        <Button small variant={draft.pressure === 'atmospheric' ? 'primary' : 'secondary'} onClick={() => set({ pressure: 'atmospheric', ...(stillDefOf(s, draft.stillId)?.vacuum && plain ? { stillId: plain.id } : {}) })}>상압 — 구수함·무게감</Button>
        <Button small variant={draft.pressure === 'vacuum' ? 'primary' : 'secondary'} disabled={!vac} title={vac ? undefined : '감압 증류기가 필요합니다 — 아래 설비에서 살 수 있습니다'} onClick={() => vac && set({ pressure: 'vacuum', stillId: vac.id })}>감압 — 깔끔·과일·플로럴</Button>
        {!vac && <span className="text-xs text-stone-500">감압은 감압 증류기(설비)가 있어야 고를 수 있다</span>}
        {stillPick}
      </div>
      <p className="text-xs text-stone-500">주원료 = 향의 바탕(국산 쌀은 섬세, 가공용 쌀은 싸고 곡물 향, 고구마·보리는 개성). 누룩 비율↑ = 누룩 향↑·수율↓. 상압은 누룽지 같은 구수함, 감압은 깔끔한 과일·꽃 향.</p>
      <CutSliders draft={draft} set={set} />
    </div>
  );
}

/** 자유 편집기 (샌드박스의 진·그레인·고량주, 또는 직접 배합) — 이전 레시피 편집기 */
function FreeControls({ s, draft, set }: { s: GameState; draft: Draft; set: SetDraft }) {
  const stills = stillsOf(s);
  // 입지 전용 원료(결정 #87)는 그 입지에서만 보인다
  const siteId = siteOf(s).id;
  const ingOptions = Object.values(INGREDIENTS).filter((i) => draft.kind !== 'gin' && (i.kinds as string[]).includes(draft.kind) && (!i.sites || i.sites.includes(siteId)));
  const ratioSum = draft.mashBill.reduce((t, m) => t + m.ratio, 0);
  return (
    <div className="grid gap-3 rounded-md border border-stone-200 p-3 dark:border-stone-700">
      <div className="flex flex-wrap gap-3">
        <Select label="증류기" value={draft.stillId} options={stills.map((e) => ({ value: e.id, label: `${EQUIPMENT[e.catalogId]!.nameKo}${e.readyMonth > s.month ? ' (설치 중)' : ''}` }))} onChange={(v) => set({ stillId: v })} />
      </div>
      {draft.kind !== 'gin' ? (
        <div className="grid gap-2">
          <div className="text-xs font-semibold text-stone-500">원재료 배합 (합계 {pct(ratioSum, 0)})</div>
          {draft.mashBill.map((m, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Select value={m.ingredientId} options={ingOptions.map((o) => ({ value: o.id, label: `${o.nameKo} (${won(o.pricePerKg)}/kg)` }))} onChange={(v) => set({ mashBill: draft.mashBill.map((x, j) => (j === i ? { ...x, ingredientId: v } : x)) })} />
              <NumberField value={Math.round(m.ratio * 100)} min={0} max={100} width="w-16" suffix="%" onCommit={(v) => set({ mashBill: draft.mashBill.map((x, j) => (j === i ? { ...x, ratio: v / 100 } : x)) })} />
              <Button small variant="ghost" onClick={() => set({ mashBill: draft.mashBill.filter((_, j) => j !== i) })}>삭제</Button>
            </div>
          ))}
          <div><Button small onClick={() => set({ mashBill: [...draft.mashBill, { ingredientId: ingOptions[0]!.id, ratio: 0 }] })}>+ 원재료</Button></div>
          <div className="flex flex-wrap gap-3">
            <Select label="효모" value={draft.yeast} options={(Object.keys(YEASTS) as YeastId[]).map((y) => ({ value: y, label: YEASTS[y].nameKo }))} onChange={(v) => set({ yeast: v })} />
            <NumberField label="발효 기간" value={draft.fermentDays} min={2} max={28} width="w-16" suffix="일" onCommit={(v) => set({ fermentDays: v })} />
            <Select label="증류 횟수" value={String(draft.runs) as '1' | '2'} options={[{ value: '1', label: '1회' }, { value: '2', label: '2회' }]} onChange={(v) => set({ runs: Number(v) as 1 | 2 })} />
            {draft.kind === 'soju' && <Select label="증류 방식" value={draft.pressure} options={[{ value: 'atmospheric', label: '상압(구수)' }, { value: 'vacuum', label: '감압(깔끔)' }]} onChange={(v) => set({ pressure: v })} />}
          </div>
        </div>
      ) : (
        <div className="grid gap-2">
          <div className="text-xs font-semibold text-stone-500">보태니컬 (g/L — 주니퍼 필수, 주니퍼가 가장 강해야 "진" 표기 가능)</div>
          {draft.botanicals.map((b, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Select value={b.botanicalId} options={Object.values(BOTANICALS).filter((o) => !o.sites || o.sites.includes(siteId)).map((o) => { const k = logisticsMultiplier(o.native, s.regionId); return { value: o.id, label: `${o.nameKo}${o.native ? (k > 1 ? ` (수입 ×${k})` : ' (지역 특산)') : ''}` }; })} onChange={(v) => set({ botanicals: draft.botanicals.map((x, j) => (j === i ? { ...x, botanicalId: v } : x)) })} />
              <NumberField value={b.gramsPerL} min={0} max={60} step={0.5} width="w-16" suffix="g/L" onCommit={(v) => set({ botanicals: draft.botanicals.map((x, j) => (j === i ? { ...x, gramsPerL: v } : x)) })} />
              <Button small variant="ghost" onClick={() => set({ botanicals: draft.botanicals.filter((_, j) => j !== i) })}>삭제</Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-3">
            <Button small onClick={() => set({ botanicals: [...draft.botanicals, { botanicalId: 'lemon_peel', gramsPerL: 2 }] })}>+ 보태니컬</Button>
            <Select label="추출" value={draft.botanicalMethod} options={[{ value: 'steep', label: '침지(무게감)' }, { value: 'vapor', label: '증기 바스켓(섬세)' }]} onChange={(v) => set({ botanicalMethod: v })} />
          </div>
        </div>
      )}
      <CutSliders draft={draft} set={set} />
    </div>
  );
}

/**
 * 설비 「구매」 줄 — 지역 밖 시설 · 잠긴 시설은 뺀다. 한 번만 사는 것(비지터 센터 · 방재 시설 — actions.prod가 두 번째 발주를 「이미 있습니다」로 거절)을
 * 이미 샀으면 `done`으로 표시해 **맨 아래로** 내린다(취소선 · 버튼 대신 「보유」 · 「공사 중」). 여러 개 사는 것(증류기 · 발효조 · 숙성고)은 막지 않고 「보유 n」만.
 * 숨기지 않는 까닭: 무엇을 샀는지 구매 칸에서도 보인다(PM 권장)
 */
export function buyRows(s: GameState) {
  const rows = Object.values(EQUIPMENT)
    .filter((d) => !(d.kind === 'facility' && d.regions && !d.regions.includes(s.regionId)) && !isLocked(s, `facility:${d.id}`))
    .map((d) => {
      const owned = s.production.equipment.filter((e) => e.catalogId === d.id);
      return { d, owned, done: (d.kind === 'visitor' || d.kind === 'facility') && owned.length > 0 };
    });
  return [...rows.filter((r) => !r.done), ...rows.filter((r) => r.done)];
}

/** MVP 증류소 탭이 접어서 끼운다 (비지터 센터 베이직 투어·감압 증류기 등) */
export function Equipment() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const fresh = new Map(newFacilities(s).map((f) => [f.id, f.openedMonth])); // [#388 ① A3] 단계로 열렸고 아직 사지 않은 시설 — 사기 전까지 띠가 남는다
  // 선행 설비 — 이미 있으면 「… 있음」(9차 134: 베이직 투어를 4개월째부터 가졌는데 「베이직 투어 필요」로 떠 없는 것처럼 읽혔다 — PM 확인 2026-11-24)
  const reqText = (req?: string) => { if (!req) return ''; const own = s.production.equipment.filter((e) => e.catalogId === req); return ` · ${EQUIPMENT[req]?.nameKo ?? req} ${!own.length ? '필요' : own.some((e) => e.readyMonth <= s.month) ? '있음 ✓' : '설치 중(발주는 된다)'}`; }; // 짓는 중인 선행 설비도 발주는 된다(actions.prod buyEquipment) — 「있음」과 나눠 적는다(PROD 리뷰). 증류기는 수리 때도 readyMonth > 지금이라 선행 설비가 되면 「설치 중」으로 잘못 뜬다 — 지금 `requires`는 비지터 센터뿐(PROD 확인)
  return (
    <Card title="설비">
      <div className="grid gap-4 [&>*]:min-w-0">
        <div>
          <h3 className="mb-1 text-xs font-semibold text-stone-500">보유 설비</h3>
          <Table head={['설비', '상태', '월 유지비']}>
            {s.production.equipment.map((e) => {
              const d = EQUIPMENT[e.catalogId]!;
              return (
                <tr key={e.id}>
                  <Td>{d.nameKo}<StillShapeLine inst={e} /></Td>
                  <Td>{e.readyMonth <= s.month ? <Badge tone="good">가동</Badge> : <Badge tone="warn">{e.refitUntil != null ? '개조 중' : e.repairUntil != null ? '수리 중' : '설치 중'} · {monthLabel(s.startYear, e.readyMonth)}</Badge>}</Td>
                  <Td right>{won(equipmentMaintenance(e))}</Td>
                </tr>
              );
            })}
          </Table>
          {/* [결정 #418] 단식 증류기 개조(PROD StillRefit — v16 · 단식만, 그 밖은 아무것도 그리지 않는다) */}
          <div className="mt-2 grid gap-2">{s.production.equipment.map((e) => <StillRefit key={e.id} inst={e} />)}</div>
        </div>
        <div>
          <h3 className="mb-1 text-xs font-semibold text-stone-500">구매</h3>
          <Table head={['설비', '사양', '가격', '설치 기간', '']}>
            {buyRows(s).map(({ d, owned, done }) => (
              <tr key={d.id} className={done ? 'text-stone-400' : undefined}>
                <Td><span className={done ? 'line-through' : undefined}>{d.nameKo}</span>{owned.length > 0 && !done && <span className="text-xs text-stone-500"> · 보유 {owned.length}</span>}{fresh.has(d.id) && <> <Badge tone="warn">새로 열림 · {Math.max(0, s.month - fresh.get(d.id)!) ? `${s.month - fresh.get(d.id)!}개월 전` : '이번 달'}</Badge></>}</Td>
                <Td className="text-xs text-stone-500">
                  {d.kind === 'still' ? `월 ${d.runsPerMonth}회 · 환류 ${d.reflux}${d.vacuum ? ' · 감압' : ''}${d.ginBasket ? ' · 진 바스켓' : ''}` : d.kind === 'fermenter' ? `${d.capacityL.toLocaleString()}L` : d.kind === 'warehouse' ? `+${d.casks} 캐스크 · ${d.warehouseType === 'dunnage' ? '더니지' : '랙'} ${d.tiers}단` : d.kind === 'facility' ? <>{d.note}{reqText(d.requires)}{((line) => line && <div className="mt-0.5 text-stone-600">{line}</div>)(facilityRiskLine(s, d.id))}</> : `${d.note ?? `방문객 월 ${d.visitorsPerMonth}명 · 1인 ${won(d.spendPerVisitor)}`}${reqText(d.requires)}`}
                </Td>
                <Td right>{won(equipmentCost(s, d))}{equipmentCost(s, d) !== d.cost && <div className="text-xs text-stone-500">입지 반영 (기준 {won(d.cost)})</div>}</Td>
                <Td right>{d.leadMonths}개월</Td>
                <Td>{done
                  // 한 번만 사는 시설(비지터 센터 · 방재 시설)을 이미 샀다 — 발주가 「이미 있습니다」로 거절되니 버튼 대신 상태를 둔다(오너 10차 시작: "발주하면 … 발주버튼이 사라지게 … 취소선")
                  ? (owned.some((e) => e.readyMonth <= s.month) ? <Badge tone="good">보유</Badge> : <Badge tone="warn">공사 중 — {Math.max(1, Math.min(...owned.map((e) => e.readyMonth)) - s.month)}개월 뒤</Badge>)
                  : (d.kind === 'visitor' || d.kind === 'facility') && d.requires && !s.production.equipment.some((e) => e.catalogId === d.requires)
                  // 선행 설비가 없으면 발주는 거절된다(actions.prod) — 누르기 전에 알린다 (화면 진행 메모 A8)
                  ? <span className="text-xs text-stone-500">{EQUIPMENT[d.requires]?.nameKo ?? d.requires}부터</span>
                  : equipmentCost(s, d) >= BIG_PURCHASE
                  // 1억 이상 설비는 두 번 눌러 확인 (#240) — 발주하면 돈이 바로 나가고 취소할 수 없다
                  ? <ConfirmButton small disabled={s.finance.cash < equipmentCost(s, d)} armKey={`buy-${d.id}@${s.month}`} armedLabel="한 번 더 누르면 발주" onConfirm={() => dispatch({ type: 'buyEquipment', catalogId: d.id })}
                      preview={() => <>{d.nameKo}를 {won(equipmentCost(s, d))}에 발주한다 — 현금 {won(s.finance.cash)} → {won(s.finance.cash - equipmentCost(s, d))}, {d.leadMonths}개월 뒤 설치. 발주는 취소할 수 없다</>}>발주</ConfirmButton>
                  : <Button small disabled={s.finance.cash < equipmentCost(s, d)} onClick={() => dispatch({ type: 'buyEquipment', catalogId: d.id })}>발주</Button>}</Td>
              </tr>
            ))}
          </Table>
        </div>
      </div>
    </Card>
  );
}
