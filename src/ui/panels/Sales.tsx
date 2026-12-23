import { useState } from 'react';
import { FeedCard } from '../FeedCard'; // 가상 커뮤니티 피드 (#247, MKT)
import { ExportShortfallNote } from '../ExportShortfallNote'; // 수출이 국내를 굶기는지 (#257, MKT)
import { SuggestedPriceNote } from '../SuggestedPriceNote'; // 권장가 표시의 정직성 (#283, MKT — PROD 대행)
import { OverGuideNote, SellThroughNote } from '../SellThroughNote'; // [결정 #424 · #447] 재고를 12개월에 다 팔 값(MKT)
import { PriceTable } from '../PriceTable'; // [결정 #438 묶음 ③] 한 화면 가격표(MKT)
import { PolicyBasisLegend, PricePolicyAll, PricePolicyPicker } from '../PricePolicyPicker'; // 자동 가격 3정책 (#291, MKT)
import { PRICE_MODE_LABEL, priceModeOf } from '../../sim/priceEngine';
import { PRODUCT_NAME_MAX } from '../../sim/actions.prod';
import { CATEGORY } from '../../sim/content/categories';
import { AUTO_RESTOCK_LONG_FLOOR, autoRestockContest, autoRestockFloor, AUTO_RESTOCK_MONTHS, autoRestockMonths, autoRestockShortReason, autoRestockSupported, WHISKY_AUTO_RESTOCK_MAX_MONTHS } from '../../sim/economics';
import { agedLabelLossWarn, agedLabelWarnText, contestLineText, whiskyFloorShift, whiskyFloorWarnText } from '../agedLabelWarn';
import { autoRestockQualityOptions, autoRestockRangeOptions, autoRestockSourceLine, autoRestockSourceOptions, autoRestockTitle, qualityKey, rangeKey, sourceKey } from '../autoRestockLine';
import { whiskyMinMonths } from '../../sim/blending';
import { AXIS } from '../../sim/content/axes';
import { ProfileRadar } from './Production';
import { caskShort } from './Bottling';
import { categoryName, consumerPrice, regionOf, traditionalTaxFactor } from '../../sim/content/regions';
import { agedWhiteLabel, finishLabel, hexOf, HEX_AXES, HEX_LABEL, topNotes, knownState, knownView, knownProductQuality, hidesProductQuality, type ProductCategory, type ProfileAxis, bottleMargin, calendar, coverage, demandFor, domesticDemands, DUTY_FREE, dutyFreeDemands, dutyFreeAgedAppeal, dutyFreeConsumerPrice, hasDutyFree, isWhiskyCategory, outboundLogistics, priceBreakdown, expectedPricePerL, priceOptions, productConsumerPrice, retailCapacityCases, suggestedPrice, type GameState, type Product, restockedDemand } from '../../sim';
import { awarenessOf, brandMarketing, brandOf, rebrandCost, secondBrands } from '../../sim/brands';
import { AGED_WHITE, BRANDS, DEFAULT_POLICY_N, defaultPolicyPrice } from '../../sim/content/market';
import { isLocked } from '../../sim/scenario';
import { retailCapacityOutlook } from '../../sim/market';
import { OVERHANG, overhangFactor, overhangMonths } from '../../sim/retail';
import { useGame } from '../../store/game';
import { num, pct, qualityShown, won, wonFull } from '../format';
import { productUseText } from '../spiritBudget'; // [결정 #537] 원액 수지(MKT)
import { Badge, Button, Card, ConfirmButton, Empty, Meter, NumberField, Select, Stat, Table, Td, TextField } from '../kit';

// 판매 화면 (파트 MKT — MKT 종료 뒤 PROD가 임시로 맡았다가(2026-11-07) MKT 복귀) — MVP 판매 화면(mvp.md §1 ⑤: 가격 설정 · 수요 한도 · 한국 주세 내역)
// PriceDesk는 MVP 단일 화면(설계 세션)이 그대로 끼워 쓸 수 있게 따로 내보낸다

/**
 * 판매 목록 — 재고 있는 제품 먼저, 품절 제품은 뒤에. MVP는 품절 제품이 자동으로 사라지지 않는다(2026-11-09 오너 요청) — 지울 때는 × (archiveProduct).
 * 샌드박스는 시뮬레이션이 판매 없는 품절 제품을 몇 달 뒤 보관한다
 */
const sellingProducts = (s: GameState) => [...s.commerce.products].sort((a, b) => Number(b.stockBottles > 0) - Number(a.stockBottles > 0));
const lastReport = (s: GameState) => s.history.reports.at(-1);

/** 지금 조건(품질·숙성·주세 경감)으로 다시 계산한 권장 출고가 — 병입 때 값과 다를 수 있다 */
/** 가격 확인 기준 — 권장가 대비 이 범위 밖이거나 병당 손해면 한 번 더 묻는다 (#199, 3차 MVP 플레이테스트) */
export const PRICE_GUARD = { low: 0.5, high: 3 } as const;

/**
 * 가격 판단 — 새 값이 권장가의 절반 아래·3배 위이거나 병당 손해면 경고 문구, 아니면 null.
 * 3차 판: 위스키를 권장가의 약 1/3(1만 1,700원)에 10개월 팔아 매출 약 1.2억을 잃었다(오너: "싼 값은 실수"). 입력 칸에 확인이 없었다
 */
export function priceWarning(s: GameState, p: Product, v: number, suggested: number | null): string | null {
  const q = { ...p, price: v };
  const per = bottleMargin(q, outboundLogistics(s)).perBottle;
  const parts: string[] = [];
  if (suggested != null && suggested > 0) {
    const r = v / suggested;
    if (r < PRICE_GUARD.low) parts.push(`권장가 ${wonFull(suggested)}의 ${Math.round(r * 100)}%`);
    if (r > PRICE_GUARD.high) parts.push(`권장가 ${wonFull(suggested)}의 ${(r).toFixed(1)}배`);
  }
  if (per < 0) parts.push(`한 병 팔 때마다 ${wonFull(-per)} 손해`);
  if (!parts.length) return null;
  const { monthOfYear } = calendar(s);
  const [now, next] = priceOptions(s, p, monthOfYear, [1, v / p.price]);
  const flow = now && next ? ` · 이번 달 판매 ${num(now.sellBottles)} → ${num(next.sellBottles)}병, 월 매출 ${won(now.revenue)} → ${won(next.revenue)}` : '';
  return `${parts.join(' · ')}${flow}`;
}

/** 출고가 입력 — 한글 금액을 옆에 보이고(자릿수 실수), 극단적인 값은 한 번 더 확인한다 */
function PriceInput({ s, p, value, suggested, onSet }: { s: GameState; p: Product; value: number; suggested: number | null; onSet: (v: number) => void }) {
  const [pending, setPending] = useState<{ v: number; msg: string } | null>(null);
  return (
    <div>
      <NumberField value={value} min={100} step={100} width="w-24" onCommit={(v) => { const msg = priceWarning(s, p, v, suggested); if (msg) setPending({ v, msg }); else { setPending(null); onSet(v); } }} />
      <div className="text-[11px] text-stone-500 tabular-nums">{wonFull(value)}</div>
      {pending && (
        <div className="mt-1 w-56 rounded border border-amber-300 bg-amber-50 p-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          ⚠ <b>{wonFull(pending.v)}</b>(으)로 바꿀까요? {pending.msg}
          <div className="mt-1 flex gap-1">
            <Button small variant="primary" onClick={() => { onSet(pending.v); setPending(null); }}>이 값으로</Button>
            <Button small variant="ghost" onClick={() => setPending(null)}>취소</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * F5d(#338 ②) 품질 표시 — 공개 제품(옛 판 · F5d 전 병입)은 참값, 가리는 판의 새 제품은 추정과 그 근거.
 * "품질 추정 58 ±6 (병입 때)" / "품질 추정 61 ±2 (리뷰 7건)"
 */
function qualityText(s: GameState, p: Product): string {
  const k = knownProductQuality(s, p);
  if (k.public) return `품질 ${p.quality}`;
  return `품질 추정 ${Math.round(qualityShown(k.q))} ±${Math.max(1, Math.round(k.sigma))} (${k.reviews > 0 ? `리뷰 ${k.reviews}건` : '병입 때'})`;
}

/** 권장가 — F5d(#338 ①): 화면이 부를 때는 아는 품질(`knownView`)로 넘긴다 */
export function currentSuggestedPrice(s: GameState, p: Product): number {
  const region = regionOf(s);
  const oak = isWhiskyCategory(p.category) ? p.oakMonths ?? (p.ageYears ?? 0) * 12 : null;
  return suggestedPrice(region, p.category, p.bottleMl, p.quality, oak, p.abv, traditionalTaxFactor(region, p.traditional, s.commerce.traditionalReleasedL, s.commerce.traditionalPrevYearL), { oakMonths: p.oakMonths, restMonths: p.restMonths });
}

/**
 * 판매가 어떻게 되는지 세 줄 (#173, 플레이테스트 2026-11-07 "판매 시스템이 알기 힘들다") — 표의 숫자가 무엇을 뜻하는지 먼저 말한다
 */
function SalesPrimer() {
  return (
    <ol className="mb-3 grid gap-1 rounded-md bg-stone-50 p-3 text-xs text-stone-700 dark:bg-stone-800/50 dark:text-stone-200 sm:grid-cols-3">
      <li><b>① 손님이 내는 값</b> = 출고가 + 주세·교육세·부가세 + 도소매 마진. <b>세금은 손님이 낸다</b> — 우리 현금에는 출고가만 남는다(제품의 "내역").</li>
      <li><b>② 한 달에 팔리는 양</b>은 <b>수요 한도</b>까지다 = 시장 × 인지도·유통 × 품질 매력 × 가격. 재고가 많아도 이 이상은 안 팔린다 — 많이 병입하면 병·포장비만 먼저 나간다.</li>
      <li><b>③ 한 병 팔면 남는 돈</b> = 출고가 − 병당 원가 − 유통비. <b>값을 올리면</b> 한 병 이익은 늘고 팔리는 양은 준다 — 재고가 적으면 올리고, 많으면 내린다.</li>
    </ol>
  );
}

/** 제품 한 줄 요약과 할 일 — 수요·재고·병당 이익으로 */
function salesStory(stock: number, demand: number, margin: number): string {
  const d = Math.max(0, Math.round(demand));
  const months = d > 0 ? stock / d : Infinity;
  const head = `한 달에 약 ${d.toLocaleString()}병 팔린다 · 재고 ${stock.toLocaleString()}병${stock > 0 ? (Number.isFinite(months) ? `(≈ ${months < 1 ? '1개월 미만' : `${Math.round(months)}개월`} 치)` : '(팔리지 않는다)') : ''} · 한 병 팔면 ${margin.toLocaleString()}원 ${margin >= 0 ? '남는다' : '손해다'}`;
  const todo =
    margin < 0 ? '→ 팔수록 손해다: 출고가를 올리자'
    : stock === 0 ? '→ 품절이다: 병입하자'
    : months > 6 ? '→ 재고가 6개월 치를 넘는다: 병입을 멈추고, 값을 조금 내리거나 마케팅으로 수요를 늘리자'
    : stock < d ? '→ 재고가 수요보다 적다: 값을 올려도 다 팔린다'
    : '→ 적당하다';
  return `${head} ${todo}`;
}

/** 병입 회차를 뗀 제품 이름 — "한빛 소주 13" → "한빛 소주" (증류소 탭 묶음 줄, #182) */
export const productStem = (name: string) => name.replace(/\s*(#|No\.?\s*)?\d+\s*(호|차)?\s*$/i, '').trim() || name;

/**
 * 가격·수요 표 + 고른 제품의 주세 내역·가격 비교. MVP 단일 화면에서도 쓴다.
 * compact(증류소 탭, [#182]): 재고 있는 제품만 · 같은 술(범주·병·도수·병입 회차 뗀 이름)은 한 줄로 묶고 ▸로 제품별 줄을 펼친다 ·
 * 설명·각주는 판매 탭에 두고 · 제품 상세(향미·내역)는 "내역"을 눌렀을 때만. 묶음 줄에서 값을 바꾸면 묶인 제품 모두 같은 값(오너 결정)
 */
export function PriceDesk({ compact = false }: { compact?: boolean }) {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const [picked, setPicked] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  // 이름 바꾸기 (#236) — 연필을 누른 제품 하나만 입력 칸으로
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const commitRename = () => { if (renaming && dispatch({ type: 'renameProduct', productId: renaming.id, name: renaming.name })) setRenaming(null); };
  const { monthOfYear } = calendar(s);
  const region = regionOf(s);
  const active = sellingProducts(s);
  // 같은 카테고리 제품끼리 나눈 이번 달 수요 (#154). 재고 없는 제품은 혼자일 때의 수요(다시 채우면)
  // F5d(#338 ⑤): 화면의 수요 예상은 아는 품질로(가리는 판에서 참 품질이 수요 숫자로 새지 않게). 실제 판매는 틱이 참값으로
  const ks = knownState(s);
  const domestic = domesticDemands(ks, monthOfYear);
  const dutyFree = dutyFreeDemands(ks, monthOfYear);
  const last = lastReport(s);
  const selected = compact ? active.find((p) => p.id === picked) : active.find((p) => p.id === picked) ?? active[0];
  const brandPick = secondBrands(s).length > 0 && !isLocked(s, 'action:setProductBrand');

  /** 제품 한 줄의 숫자 — 표 줄과 묶음 줄이 같이 쓴다 */
  const metrics = (p: Product) => {
    const d = domestic.get(p.id) ?? restockedDemand(ks, knownView(s, p), monthOfYear); // 품절 제품: 다시 채웠을 때 같은 범주 제품과 나눈 뒤 수요(배지)
    // 면세 채널(제주, 결정 #87): 면세 전용 한정판은 국내 매대에 없다 → 면세가·면세 기준가로 보여 준다
    const df = dutyFree.get(p.id) ?? 0;
    const dfOnly = !!p.dutyFreeOnly;
    const consumer = dfOnly ? dutyFreeConsumerPrice(p) : productConsumerPrice(s, p);
    const ratio = dfOnly ? consumer / (p.bottleMl / 1000) / (d.refPricePerL * DUTY_FREE.refFactor) : d.consumerPricePerL / d.refPricePerL;
    const demand = (dfOnly ? 0 : d.demandBottles) + df;
    const sell = Math.min(p.stockBottles, Math.round(demand));
    const prev = last?.sales.find((x) => x.productId === p.id);
    const suggested = dfOnly ? null : currentSuggestedPrice(s, knownView(s, p));
    const m = bottleMargin(p, dfOnly ? 1 : outboundLogistics(s));
    return { d, df, dfOnly, consumer, ratio, demand, sell, prev, suggested, m };
  };
  const rowsFor = (p: Product) => {
    const { d, df, dfOnly, consumer, ratio, demand, sell, prev, suggested, m } = metrics(p);
    const isPicked = selected?.id === p.id;
    return [
      <tr key={p.id} className={isPicked ? 'bg-amber-50/60 dark:bg-amber-950/30' : ''}>
        <Td className="font-medium">
          <span className="inline-flex items-center gap-1">
            {renaming?.id === p.id ? (
              <input autoFocus aria-label={`${p.name} 새 이름`} maxLength={PRODUCT_NAME_MAX} value={renaming.name} onChange={(e) => setRenaming({ id: p.id, name: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenaming(null); }} onBlur={commitRename}
                className="w-48 rounded border border-amber-400 bg-white px-1 py-0.5 text-sm font-normal dark:bg-stone-800" />
            ) : <>
              {p.name}
              <button type="button" className="rounded px-1 text-xs text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800" aria-label={`${p.name} 이름 바꾸기`} title="이름 바꾸기 — 무료, 판매 기록·숙성 표기는 그대로 (Enter로 저장, Esc로 취소)" onClick={() => setRenaming({ id: p.id, name: p.name })}>✎</button>
            </>}
            {/* 품절 제품 지우기 (2026-11-09 오너 요청) — 누르지 않으면 남아 있고, 재고 보충으로 다시 채울 수 있다 */}
            {p.stockBottles <= 0 && !dfOnly && <ConfirmButton small variant="ghost" armKey={`archive-${p.id}@${s.month}`} armedLabel="한 번 더 누르면 지우기" title="판매 목록에서 지운다 — 판매 기록은 남는다. 지우지 않으면 남아 있고, 블렌딩·병입의 [기존 제품 재고 보충]으로 다시 채울 수 있다" onConfirm={() => dispatch({ type: 'archiveProduct', productId: p.id })}
              preview={() => <>「{p.name}」을 판매 목록에서 지운다 — 판매 기록(누적 {num(p.totalSold ?? 0)}병)은 남지만, 이 제품으로 [기존 제품 재고 보충]은 더 할 수 없다. 같은 술을 다시 내려면 새 제품으로 병입한다</>}>×</ConfirmButton>}
          </span>
          <div className="mt-0.5 flex flex-wrap gap-1">
            {/* 결품 안내 — 품절, 또는 재고가 이번 달 수요보다 적어 다음 턴에 바닥난다 */}
            {!dfOnly && p.stockBottles <= 0 && <Badge tone="bad">품절 — 다시 채우면 수요 약 {num(Math.round(demand))}병/월</Badge>}
            {!dfOnly && p.stockBottles > 0 && p.stockBottles < Math.round(demand) && <Badge tone="warn">다음 달 결품 예상 (재고 {num(p.stockBottles)} &lt; 수요 약 {num(Math.round(demand))})</Badge>}
            <Badge tone="info">{categoryName(region, p.category, CATEGORY[p.category].nameKo)}</Badge>
            {p.ageYears != null && <Badge tone="good">{p.ageYears}년</Badge>}
            {agedWhiteLabel(p.category, p.oakMonths, p.restMonths) && <Badge tone="good">{agedWhiteLabel(p.category, p.oakMonths, p.restMonths)}</Badge>}
            {p.premiumLabel && region.whisky.premiumLabel && <Badge tone="good">{region.whisky.premiumLabel.name}</Badge>}
            {p.specialty && <Badge tone="good">{region.specialties?.find((x) => x.id === p.specialty)?.label}</Badge>}
            {p.traditional && <Badge tone="good">{region.traditionalRelief?.label}</Badge>}
            {p.sourcedShare > 0 && <Badge tone="warn">매입 {pct(p.sourcedShare, 0)} · 브랜드 {Math.round((p.sourcedPrestige ?? 0) * 100)}</Badge>}
            {dfOnly && p.localIngredient && <Badge tone="good">제주 원료</Badge>}
            {dfOnly && !p.localIngredient && dutyFreeAgedAppeal(p.ageYears) > 1 && <Badge tone="good">숙성 한정 · 수요 ×{dutyFreeAgedAppeal(p.ageYears)}</Badge>}
            {dfOnly && p.dfEdition && <Badge tone="warn">면세 Vol.{p.dfEdition.vol} · {s.month - p.createdMonth + 1}/{DUTY_FREE.sellOutMonths}개월</Badge>}
          </div>
          <div className="text-xs font-normal text-stone-500">{p.bottleMl}ml · {pct(p.abv)} · {qualityText(s, p)}</div>
          {brandPick && (
            <div className="mt-1" title={rebrandCost(p) > 0 ? `이미 판 제품 — 옮기면 리브랜딩 ${rebrandCost(p).toLocaleString()}원` : '아직 안 판 제품 — 무료로 고른다'}>
              <Select label="브랜드" value={brandOf(s, p).id} onChange={(v) => dispatch({ type: 'setProductBrand', productId: p.id, brandId: v })} options={s.commerce.brands.map((b) => ({ value: b.id, label: b.isHouse ? `${b.name || '하우스'} (하우스)` : b.name }))} />
            </div>
          )}
        </Td>
        <Td right>{num(p.stockBottles)}{p.stockBottles > 0 && sell > 0 && <div className="text-xs text-stone-500">{p.stockBottles / sell > 60 ? '5년 치 넘게' : `약 ${Math.max(1, Math.round(p.stockBottles / sell))}개월 치`}</div>}
          {/* 재고 적체(overhangFactor) — 9차 판 64개월째: 오크소주 · 뉴본 피티드가 수요 ×0.60인데 화면에 없었다(PM 2026-11-24). 문구는 PROD 병입 보충 줄과 같다 */}
          {overhangFactor(p, s.month) < 1 && <div className={`text-xs ${overhangFactor(p, s.month) <= OVERHANG.floor ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}`} title={`판매 평균의 ${OVERHANG.months}개월 치를 넘게 쌓이면 할인 이미지로 수요가 줄어든다(최저 ×${OVERHANG.floor}). 값을 내리거나 보충을 멈춰 재고를 줄이면 돌아온다`}>재고 {(overhangMonths(p, s.month) ?? 0).toFixed(1)}개월 치(판매 평균 기준) · {OVERHANG.months}개월 넘게 쌓여 수요 ×{overhangFactor(p, s.month).toFixed(2)}</div>}</Td>
        <Td>
          {p.autoPrice
            ? <div className="text-sm tabular-nums" title="매달 판매 직전에 고른 정책대로 값이 바뀐다">{wonFull(p.price)} <Badge tone="good">자동 {(PRICE_MODE_LABEL[priceModeOf(p) ?? 'turnover']).split(' ')[0]}</Badge></div>
            : <PriceInput s={s} p={p} value={p.price} suggested={suggested} onSet={(v) => dispatch({ type: 'setPrice', productId: p.id, price: v })} />}
          {/* [결정 #424 · #447] 재고를 12개월에 다 팔 값 — 가격 칸 바로 아래(10차 U7: 맨 아래라 못 찾음). 자동 납품 제품은 재고 + 채울 원액. 손 가격이면 「이 값으로」 */}
          {!dfOnly && <SellThroughNote s={s} ks={ks} p={p} suggested={suggested} monthOfYear={monthOfYear} onApply={p.autoPrice ? undefined : (v) => dispatch({ type: 'setPrice', productId: p.id, price: v })} />}
          {/* [결정 #451 ③] 지금 값이 기준가 × 4(길잡이 범위 상한)를 넘으면 — 손 병입 제품 포함(11차 「포트캐스크」에는 카드가 아무 말도 하지 않았다) */}
          {!dfOnly && <OverGuideNote p={p} suggested={suggested} />}
          {/* 자동 납품 (#206) — 매달 판매 전에 재고를 n개월분으로 채운다 */}
          {autoRestockSupported(p, s) && (
            <label className="mt-0.5 flex items-center gap-1 text-[11px] text-stone-600 dark:text-stone-400" title={autoRestockTitle(s, ks, p)}>
              자동 납품
              <select className="rounded border border-stone-300 bg-white px-1 py-0 text-[11px] dark:border-stone-700 dark:bg-stone-800" value={p.autoRestock ?? 0} onChange={(e) => dispatch({ type: 'setAutoRestock', productId: p.id, months: Number(e.target.value) || null })} aria-label={`${p.name} 자동 납품`}>
                <option value={0}>끔</option>
                {AUTO_RESTOCK_MONTHS.map((m) => <option key={m} value={m}>{m}개월분</option>)}
              </select>
              {/* [결정 #544] ④ m2 — 위스키 계열은 3 · 6개월분을 골라도 2개월분까지만 채운다(고른 값과 다르게 도는 것을 적는다) */}
              {autoRestockMonths(p) < (p.autoRestock ?? 0) && <span className="text-amber-700 dark:text-amber-400">위스키는 {WHISKY_AUTO_RESTOCK_MAX_MONTHS}개월분까지 채운다 — 숙성 통을 남기려고</span>}
            </label>
          )}
          {/* [결정 #537] 원액 수지 — 이 제품이 매달(품절이면 다시 채울 때 한 번에) 가져가는 몰트 · 그레인 통 몫. 위스키 · 블렌디드만(뉴본은 아래 「탱크 몰트를 월 약 nL」 줄) */}
          {p.autoRestock && isWhiskyCategory(p.category) && (() => {
            const t = productUseText(s, ks, p);
            return t ? <div className="text-[11px] text-stone-600 dark:text-stone-400" title="자동 납품을 켠 제품이 쓰는 원액을 200L 통(통입 도수 63.5 %) 몫으로 센 어림 — 매달은 판매 평균, 품절이면 자동 납품 목표 재고. 몰트 지시는 탱크 잔여 · 뉴메이크를 빼지 않은 지시 기준이다. 자동 납품이 통에서 가져가는 양이 실제 통입보다 크면 12개월 넘은 통이 줄어든다(할 일 「몰트 통」)">{t}</div> : null;
          })()}
          {/* [결정 #392] 채울 원액 — 소주 · 진 · 고량주(v16), 자동 납품을 켰을 때만. 선택지 · 통 수는 PROD autoRestockSourceChoices */}
          {p.autoRestock && (() => {
            const opts = autoRestockSourceOptions(s, p);
            if (!opts.length) return null;
            const cur = sourceKey(p.autoRestockSource);
            return (
              <label className="mt-0.5 flex items-center gap-1 text-[11px] text-stone-600 dark:text-stone-400" title="자동 납품이 채울 원액. 「지금 규칙」은 제품의 숙성 표기 · 쉰 용기를 따른다(보충으로 바뀔 수 있다). 옹기 · 오크를 고르면 그 용기에서 n개월 이상 쉰 같은 레시피 통만 쓰고, 모자라면 탱크로 대신하지 않는다">채울 원액
                <select className="rounded border border-stone-300 bg-white px-1 py-0 text-[11px] dark:border-stone-700 dark:bg-stone-800" value={cur} onChange={(e) => { const o = opts.find((x) => x.key === e.target.value); if (o) dispatch({ type: 'setAutoRestock', productId: p.id, months: p.autoRestock!, source: o.source }); }} aria-label={`${p.name} 채울 원액`}>
                  {opts.map((o) => <option key={o.key} value={o.key}>{o.text}</option>)}
                </select>
              </label>
            );
          })()}
          {/* [P-MKT-59 · 결정 #444 ⑤] 고른 채울 원액이 숙성 소주 표기(6개월↑)를 잃게 하면 미리 — 11차 「오크소주」 오크 1개월↑로 표기를 잃음 */}
          {p.autoRestock && (() => {
            const w = agedLabelLossWarn(ks, p, monthOfYear, p.autoRestockSource);
            return w ? <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300" title={`보충하면 제품의 숙성 개월은 남은 재고와 새 병 가운데 짧은 쪽이 된다(#221). 숙성 소주 표기는 같은 용기에서 ${AGED_WHITE.minMonths}개월 이상 쉬어야 붙고, 표기는 매력도 · 기대 가격을 함께 올린다. 자동 납품은 고른 개월 이상 통 중 어린 통부터 쓰므로 더 묵은 통만 있으면 덜 내려간다. 수요는 지금 값 · 진열 그대로 표기만 바꾼 이번 달 어림(아는 품질). 표기를 지키려면 채울 원액을 ${AGED_WHITE.minMonths}개월↑로 고른다`}>{agedLabelWarnText(w)}</div> : null;
          })()}
          {/* 자동 납품이 무엇으로 채우는지 (#369 옹기 · 오크에서 쉰 소주 · #370 뉴본 탱크) — 켰을 때만 */}
          {p.autoRestock && !isWhiskyCategory(p.category) && autoRestockSupported(p, s) && <AutoRestockSourceLine s={s} ks={ks} p={p} />}
          {/* 자동 납품이 쓸 통의 최소 숙성 (#267) — 기본은 제품 표기. 표기가 길면(5년+) 가장 오래된 통만 가져간다는 경고 */}
          {p.autoRestock && isWhiskyCategory(p.category) && (() => {
            const legal = whiskyMinMonths(region.whisky);
            const label = p.ageYears ? p.ageYears * 12 : legal;
            const floor = autoRestockFloor(s, p);
            // 표기보다 높게도 고른다 (#297 ② — "1년 표기 제품도 3년 통으로만") — 같은 범주 다른 자동 납품 제품의 하한도 고를 수 있게 넣는다
            const others = s.commerce.products.filter((q) => q.id !== p.id && q.autoRestock && q.category === p.category).map((q) => autoRestockFloor(s, q));
            const opts = [...new Set([legal, 24, 36, 60, 120, label, floor, ...others].filter((m) => m >= legal))].sort((a, b) => a - b);
            const contest = autoRestockContest(s, p);
            return (
              <div className="mt-0.5 text-[11px] text-stone-600 dark:text-stone-400">
                <label className="flex items-center gap-1" title="자동 납품이 이 숙성 이상 된 통만 쓴다. 표기보다 낮추면 어린 통이 섞여 보충할 때 표기(n년)가 그만큼 내려갈 수 있다">통 하한
                  <select className="rounded border border-stone-300 bg-white px-1 py-0 text-[11px] dark:border-stone-700 dark:bg-stone-800" value={floor} onChange={(e) => dispatch({ type: 'setAutoRestock', productId: p.id, months: p.autoRestock!, minMonths: Number(e.target.value) })} aria-label={`${p.name} 자동 납품 통 하한`}>
                    {opts.map((m) => <option key={m} value={m}>{m % 12 === 0 ? `${m / 12}년` : `${m}개월`} 이상{m === label ? ' (표기)' : ''}</option>)}
                  </select>
                </label>
                {/* [결정 #399] 통 범위 · 통 종류 — v16 싱글 몰트 · 그레인 위스키. 선택지 · 통 수(띠 정책 반영)는 PROD autoRestockRangeChoices */}
                {(() => {
                  const ranges = autoRestockRangeOptions(s, p);
                  if (!ranges.length) return null;
                  return (
                    <label className="mt-0.5 flex items-center gap-1" title="자동 납품이 쓸 통의 숙성 범위(하한 ~ 상한)와 통 종류. 상한을 두면 그보다 오래된 통은 남긴다(12년 후보 · 연령 띠 정책과 함께). 통 수는 지금 이 조건으로 쓸 수 있는 통이다(띠 정책 반영)">통 범위
                      <select className="rounded border border-stone-300 bg-white px-1 py-0 text-[11px] dark:border-stone-700 dark:bg-stone-800" value={rangeKey(p.autoRestockSource)} onChange={(e) => { const o = ranges.find((x) => x.key === e.target.value); if (o) dispatch({ type: 'setAutoRestock', productId: p.id, months: p.autoRestock!, source: o.source }); }} aria-label={`${p.name} 자동 납품 통 범위`}>
                        {ranges.map((o) => <option key={o.key} value={o.key}>{o.text}</option>)}
                      </select>
                    </label>
                  );
                })()}
                {/* [결정 #419] 통 품질 — 샘플 기록의 아는 품질 하한(참 품질 아님). 선택지 · 통 수 · 샘플 없는 통 수는 PROD autoRestockQualityChoices */}
                {(() => {
                  const qs = autoRestockQualityOptions(s, p);
                  if (!qs.length) return null;
                  return (
                    <label className="mt-0.5 flex items-center gap-1" title="자동 납품이 쓸 통의 품질 하한 — 샘플을 떠 본 기록의 어림(자기 통 · 같은 배치 형제 통)으로 고른다. 어림이라 실제와 다를 수 있다. 샘플 기록이 없는 통은 조건을 걸면 쓰지 않는다(자동 샘플을 켜면 기록이 찬다)">통 품질
                      <select className="rounded border border-stone-300 bg-white px-1 py-0 text-[11px] dark:border-stone-700 dark:bg-stone-800" value={qualityKey(p.autoRestockSource)} onChange={(e) => { const o = qs.find((x) => x.key === e.target.value); if (o) dispatch({ type: 'setAutoRestock', productId: p.id, months: p.autoRestock!, source: o.source }); }} aria-label={`${p.name} 자동 납품 통 품질`}>
                        {qs.map((o) => <option key={o.key} value={o.key}>{o.text}</option>)}
                      </select>
                    </label>
                  );
                })()}
                {/* [결정 #399] 못 채운 까닭 — 띠 정책 · 상한 · 통 종류 가운데 무엇이 막았나(PROD autoRestockShortReason) */}
                {(() => { const why = autoRestockShortReason(s, p); return why ? <div className="text-amber-700 dark:text-amber-400">⚠ 지금 쓸 통이 없다 — {why}</div> : null; })()}
                {floor >= AUTO_RESTOCK_LONG_FLOOR && <div className="text-amber-700 dark:text-amber-400">⚠ {Math.floor(floor / 12)}년 이상 통만 쓴다 — 자동 납품이 가장 오래된 통을 계속 가져간다(플래그십 후보 포함). 하한을 낮추거나 손으로 보충하세요</div>}
                {/* [결정 #451 ①] 표기보다 낮은 하한 — 보충 뒤 표기 · 수요 % · 값 배수를 주황으로(11차: 회색 줄이 지나가고 값은 그대로라 0병). 셈은 sim labelShift(병입 줄 · 결산 메모와 같은 숫자) */}
                {floor < label && (() => {
                  const sh = whiskyFloorShift(ks, p, monthOfYear, floor);
                  if (!sh) return <div className="text-stone-500">표기보다 낮다 — 어린 통이 섞이면 표기가 {Math.floor(floor / 12)}년까지 내려갈 수 있다</div>;
                  const rec = sh.suggestedAfter > 0 ? defaultPolicyPrice(sh.suggestedAfter) : null;
                  return <div className="font-medium text-amber-800 dark:text-amber-300" title={`하한이 표기(${p.ageYears}년)보다 낮아, 자동 납품이 어린 통부터 쓰면 보충 뒤 제품의 숙성 연수는 남은 재고와 새 병 가운데 짧은 쪽이 된다(#221 · 재고 0이면 새 병 그대로). 표기가 내려가면 기준가가 함께 내려가 같은 값이 더 비싸게 읽힌다 — 수요는 지금 값 · 진열 그대로 표기만 바꾼 이번 달 어림(아는 품질). ${rec ? `새 표기의 권장 값은 약 ${wonFull(rec)}(= 새 기준가 ${wonFull(sh.suggestedAfter)} × ${DEFAULT_POLICY_N}). ` : ''}더 묵은 통만 있으면 실제로는 덜 내려간다. 표기를 지키려면 하한을 표기로 둔다`}>{whiskyFloorWarnText(sh)}</div>;
                })()}
                {floor > label && <div className="text-stone-500">표기보다 높다 — 더 오래된 통만 쓰고 표기는 그대로다. 어린 통은 표기가 긴 제품 몫으로 남는다</div>}
                {/* 통 다툼 (#297 ①) — 하한이 긴 제품이 통이 모자란 달에만 뜬다 */}
                {/* [결정 #452] 권고 셋은 결산 메모 · 할 일과 같은 문구(PROD autoRestockContestChoices) */}
                {contest && <div className="text-amber-700 dark:text-amber-400">{contestLineText(s, p, contest)}</div>}
              </div>
            );
          })()}
          {/* 자동 가격 3정책 (#291) — 끔 / A 현금회전 / B 이익 / C 가격 유지 */}
          {!dfOnly && <PricePolicyPicker s={s} p={p} />}
          {/* "권장" = 기준가 × 기본 정책 배수 n ([결정 #290] B1-4) — 새 제품 첫 값·병입 미리보기와 같은 함수 */}
          {suggested != null && defaultPolicyPrice(suggested) !== p.price && (
            <button className="mt-0.5 block text-xs text-amber-800 underline decoration-dotted dark:text-amber-300" onClick={() => dispatch({ type: 'setPrice', productId: p.id, price: defaultPolicyPrice(suggested) })} title={`기준가(기준 소비자가 × √(품질/60) × 숙성 인식에 맞춘 출고가) ${wonFull(suggested)} × ${DEFAULT_POLICY_N}(기본 정책)`}>권장 {wonFull(defaultPolicyPrice(suggested))} <span className="no-underline text-stone-500">= 기준가 × {DEFAULT_POLICY_N}(기본 정책)</span></button>
          )}
          {!dfOnly && <SuggestedPriceNote s={s} p={p} suggested={suggested} />}
        </Td>
        <Td right>
          {wonFull(consumer)}
          <div className={`text-xs ${ratio > 1.3 ? 'text-rose-700 dark:text-rose-400' : ratio < 0.8 ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500'}`}>{dfOnly ? '면세가 · ' : ''}기준가의 {pct(ratio, 0)}</div>
        </Td>
        <Td right>
          <span className="font-semibold">{num(demand)}병</span>
          {df > 0 && !dfOnly && <div className="text-xs text-stone-500">면세 {num(df)}병 포함</div>}
          {d.split < 0.995 && !dfOnly && <div className="text-xs text-stone-500" title="같은 카테고리 제품끼리 수요를 나눈다 — 단독 수요가 클수록 몫이 크다">같은 카테고리 나눔 ×{d.split.toFixed(2)}</div>}
          {p.stockBottles > 0 && p.stockBottles < demand && <div className="text-xs text-rose-700 dark:text-rose-400">재고 부족 — 값을 올려도 된다</div>}
        </Td>
        <Td right>
          {prev ? <>{num(prev.demandBottles)} → <span className="font-semibold">{num(prev.bottles)}</span></> : <span className="text-stone-400">—</span>}
          {prev && prev.bottles < prev.demandBottles && <div className="text-xs text-stone-500">{p.stockBottles === 0 ? '품절' : '역량·재고로 못 판 수요'}</div>}
        </Td>
        <Td right>{won(sell * p.price)}<div className="text-xs text-stone-500">{num(sell)}병</div></Td>
        <Td right><span className={m.rate < 0.15 ? 'text-rose-700 dark:text-rose-400' : m.rate > 0.5 ? 'text-emerald-700 dark:text-emerald-400' : ''}>{won(m.perBottle)}</span><div className="text-xs text-stone-500">{pct(m.rate, 0)}</div></Td>
        <Td><Button small variant={isPicked ? 'primary' : 'ghost'} onClick={() => setPicked(compact && isPicked ? null : p.id)}>내역</Button></Td>
      </tr>,
      <tr key={`${p.id}:story`} className={isPicked ? 'bg-amber-50/60 dark:bg-amber-950/30' : ''}>
        <td colSpan={9} className="px-2 pb-2 text-xs text-stone-600 dark:text-stone-300">{salesStory(p.stockBottles, demand, m.perBottle)}</td>
      </tr>,
    ];
  };

  /** 묶음 줄 (compact) — 합계와 범위, 값은 묶인 제품 모두에 */
  const groupRows = (key: string, items: Product[]) => {
    const ms = items.map(metrics);
    const sum = (f: (x: (typeof ms)[number], i: number) => number) => ms.reduce((t, x, i) => t + f(x, i), 0);
    const stock = items.reduce((t, p) => t + p.stockBottles, 0);
    const demand = sum((x) => x.demand);
    const sell = sum((x) => x.sell);
    const prevDemand = sum((x) => x.prev?.demandBottles ?? 0);
    const prevSold = sum((x) => x.prev?.bottles ?? 0);
    const revenue = sum((x, i) => x.sell * items[i]!.price);
    const prices = items.map((p) => p.price);
    const lo = Math.min(...prices), hi = Math.max(...prices);
    const margins = ms.map((x) => x.m.perBottle);
    const avgMargin = Math.round(stock > 0 ? sum((x, i) => x.m.perBottle * items[i]!.stockBottles) / stock : margins[0]!);
    const marginLo = won(Math.min(...margins)), marginHi = won(Math.max(...margins));
    const open = openGroups.includes(key);
    const p0 = items[0]!;
    return [
      <tr key={`g:${key}`}>
        <Td className="font-medium">
          {productStem(p0.name)} <span className="text-xs font-normal text-stone-500">· 제품 {items.length}개 묶음</span>
          <div className="mt-0.5 flex flex-wrap gap-1"><Badge tone="info">{categoryName(region, p0.category, CATEGORY[p0.category].nameKo)}</Badge></div>
          <div className="text-xs font-normal text-stone-500">{p0.bottleMl}ml · {pct(p0.abv)} · {(() => { const qs = items.map((p) => Math.round(qualityShown(knownProductQuality(s, p).q))); const est = items.some((p) => !knownProductQuality(s, p).public); return `${est ? '품질 추정' : '품질'} ${Math.min(...qs)}~${Math.max(...qs)}`; })()}</div>
        </Td>
        <Td right>{num(stock)}{sell > 0 && <div className="text-xs text-stone-500">{stock / sell > 60 ? '5년 치 넘게' : `약 ${Math.max(1, Math.round(stock / sell))}개월 치`}</div>}</Td>
        <Td>
          {items.every((p) => p.autoPrice)
            ? <div className="text-sm tabular-nums">{lo === hi ? wonFull(lo) : `${num(lo)}~${num(hi)}원`} <Badge tone="good">자동</Badge></div>
            : <PriceInput s={s} p={p0} value={lo} suggested={currentSuggestedPrice(s, knownView(s, p0))} onSet={(v) => { for (const p of items) { if (p.autoPrice) dispatch({ type: 'setAutoPrice', productId: p.id, on: false }); if (p.price !== v) dispatch({ type: 'setPrice', productId: p.id, price: v }); } }} />}
          <label className="mt-0.5 flex items-center gap-1 text-[11px] text-stone-600 dark:text-stone-400"><input type="checkbox" className="accent-amber-700" checked={items.every((p) => p.autoPrice)} onChange={(e) => { for (const p of items) dispatch({ type: 'setAutoPrice', productId: p.id, on: e.target.checked }); }} /> 묶음 모두 자동 최적 가격</label>
          <div className="mt-0.5 text-xs text-stone-500" title="묶음 줄에서 값을 바꾸면 묶인 제품 모두 같은 값이 된다">{lo === hi ? '묶인 제품 모두 같은 값' : <>제품마다 {num(lo)}~{num(hi)}원 — 바꾸면 모두 같게 · <button className="underline decoration-dotted" onClick={() => { for (const p of items) if (p.price !== lo) dispatch({ type: 'setPrice', productId: p.id, price: lo }); }}>모두 {num(lo)}원으로</button></>}</div>
        </Td>
        <Td right>{wonFull(ms[0]!.consumer)}{lo !== hi && <div className="text-xs text-stone-500">첫 제품 기준</div>}</Td>
        <Td right><span className="font-semibold">{num(demand)}병</span></Td>
        <Td right>{prevDemand || prevSold ? <>{num(prevDemand)} → <span className="font-semibold">{num(prevSold)}</span></> : <span className="text-stone-400">—</span>}</Td>
        <Td right>{won(revenue)}<div className="text-xs text-stone-500">{num(sell)}병</div></Td>
        <Td right>{marginLo === marginHi ? marginLo : `${marginLo}~${marginHi}`}</Td>
        <Td><Button small variant="ghost" onClick={() => setOpenGroups((g) => (open ? g.filter((k) => k !== key) : [...g, key]))}>{open ? '▾ 접기' : `▸ 제품 ${items.length}개`}</Button></Td>
      </tr>,
      <tr key={`g:${key}:story`}>
        <td colSpan={9} className="px-2 pb-2 text-xs text-stone-600 dark:text-stone-300">{salesStory(stock, demand, avgMargin)}</td>
      </tr>,
    ];
  };
  const groups = new Map<string, Product[]>();
  if (compact) for (const p of active) { const k = `${p.category}|${p.bottleMl}|${p.abv}|${productStem(p.name)}|${p.dutyFreeOnly ? 'df' : ''}`; groups.set(k, [...(groups.get(k) ?? []), p]); }
  const body = compact
    ? [...groups].flatMap(([k, items]) => (items.length === 1 ? rowsFor(items[0]!) : [...groupRows(k, items), ...(openGroups.includes(k) ? items.flatMap(rowsFor) : [])]))
    : active.flatMap(rowsFor);

  return (
    // 넓은 표가 홈 전체를 창보다 넓히지 않게 — 자식 최소 폭 0(표는 안에서 가로 스크롤, 7차 판 홈 넘침)
    <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0">
      <Card title="가격과 수요" actions={<span className="flex flex-wrap items-center gap-2 text-xs text-stone-500">한 달 판매 = min(재고, 수요 한도 ±10%, 소매 처리 역량)
        {/* 모든 제품을 한 정책으로 (#291 ①) — 면세 한정판 제외 */}
        <PricePolicyAll s={s} />
      </span>}>
        {!compact && <SalesPrimer />}
        {active.length > 0 && <PolicyBasisLegend />}
        {!active.length ? <Empty>{compact ? '판매 중인 제품이 없습니다 — 블렌딩·병입 탭에서 병입하세요.' : '판매 중인 제품이 없습니다. 블렌딩·병입 탭에서 병입하세요.'}</Empty> : (
          <Table head={['제품', '재고', '출고가(병)', '소비자가', '이번 달 수요 한도', '지난달 수요 → 판매', '예상 월 매출', '병당 공헌이익', '']}>
            {body}
          </Table>
        )}
        {compact
          ? <p className="mt-2 text-xs text-stone-500">재고 있는 제품만 · 같은 술은 한 줄로 묶었다(▸ 펼치면 제품별) · 향미·소비자가 내역은 "내역" · 품절 제품과 판매 설명은 <b>판매</b> 탭.</p>
          : (
          <p className="mt-2 text-xs text-stone-500">
            수요 한도 = 시장 규모 × 계절·트렌드 × 도달률(인지도 × 유통 커버리지 × 점유 상한) × 제품 매력도 × 가격 계수. 값을 올리면 병당 이익은 늘고 한도는 줄어든다 — 재고가 한도보다 적으면 값을 올려도 다 팔린다.
            같은 카테고리 제품이 여러 개면 수요를 나눠 갖는다 — 총수요는 조금만 늘고(똑같은 제품 2개면 약 1.26배), 단독 수요가 큰 제품이 더 큰 몫을 가진다. 병당 공헌이익 = 출고가 − (원액·포장·병입 인건비) − 유통비(채널 수수료 + 물류).
            {hasDutyFree(s) && ' 지정면세점 판매분은 주세·부가세가 없고, 소매 처리 역량과 육지 출고 물류 할증을 쓰지 않습니다.'}
          </p>
          )}
      </Card>
      {selected && <ProductFlavor p={selected} />}
      {selected && <ProductDetail p={selected} />}
    </div>
  );
}

/** 위스키 육각형으로 보는 범주 — 몰트·그레인 계열 (#156과 같은 축 규칙) */
const HEX_CATEGORIES: ReadonlySet<ProductCategory> = new Set<ProductCategory>(['whisky', 'grain_whisky', 'blended_whisky', 'malt_spirit']);

/** 제품의 향미 프로필 — 몰트·그레인 계열은 위스키 육각형, 그 밖은 주종 레이더 축 */
function productProfile(p: Pick<Product, 'category' | 'flavor'>): ProfileAxis[] {
  if (HEX_CATEGORIES.has(p.category)) {
    const h = hexOf(p.flavor);
    return HEX_AXES.map((a) => ({ id: a, label: HEX_LABEL[a], value: h[a] }));
  }
  return CATEGORY[p.category].radarAxes.map((a) => ({ id: a, label: AXIS[a].nameKo, value: p.flavor[a] ?? 0 }));
}
const sameAxes = (a: Pick<Product, 'category'>, b: Pick<Product, 'category'>) =>
  HEX_CATEGORIES.has(a.category) ? HEX_CATEGORIES.has(b.category) : a.category === b.category;

/**
 * 판매 중인 제품의 향미 (#175, 오너 요청 2026-11-08) — 병입 때 확정된 참 향미·품질. 병입하면 참값이 공개되는 규칙(#162)이라 MVP에서도 보인다.
 * 같은 축의 다른 제품을 골라 겹쳐 비교한다(점선)
 */
function ProductFlavor({ p }: { p: Product }) {
  const s = useGame((g) => g.state);
  const region = regionOf(s);
  const [cmpId, setCmpId] = useState('');
  const others = s.commerce.products.filter((x) => x.id !== p.id && sameAxes(p, x));
  const cmp = others.find((x) => x.id === cmpId);
  // F5d(#338 ③): 가리는 판의 위스키 육각형은 병입 때 추정(`qualityKnown.hex`) — 없으면(샘플 없이 병입) "모름". 주종 레이더(탱크 원액)는 그대로
  const hidden = hidesProductQuality(s);
  const known = (x: Product) => knownProductQuality(s, x);
  const estHex = (x: Product) => hidden && HEX_CATEGORIES.has(x.category) && !known(x).public;
  const profileOf = (x: Product): ProfileAxis[] | null => {
    if (!estHex(x)) return productProfile(x);
    const h = known(x).hex;
    return h ? HEX_AXES.map((a) => ({ id: a, label: HEX_LABEL[a], value: h[a] })) : null;
  };
  const profile = profileOf(p);
  const notes = estHex(p) ? [] : topNotes(p.flavor);
  const facts = (x: Product) => [
    categoryName(region, x.category, CATEGORY[x.category].nameKo),
    x.ageYears != null ? `${x.ageYears}년` : null,
    agedWhiteLabel(x.category, x.oakMonths, x.restMonths),
    x.finish ? finishLabel(x.finish) : null,
    // 통 구성 (#176) — 병입 때 기록. 기록 전 제품은 없다
    x.caskMix?.length ? `통: ${x.caskMix.map((m) => `${caskShort(m.typeId)} ${pct(m.share, 0)}`).join(' · ')}${(() => { const rest = 1 - x.caskMix!.reduce((t, m) => t + m.share, 0); return rest >= 0.005 ? ` · 탱크 ${pct(rest, 0)}` : ''; })()}` : null,
    x.style ? `스타일: ${x.style}` : null,
    `${x.bottleMl}ml · ${pct(x.abv)}`,
  ].filter(Boolean).join(' · ');
  return (
    <Card title={`${p.name} — 향미`} actions={others.length > 0 && (
      <Select label="비교" value={cmp ? cmp.id : ''} onChange={setCmpId} options={[{ value: '', label: '(비교 안 함)' }, ...others.map((x) => ({ value: x.id, label: `${x.name} · ${qualityText(s, x)}` }))]} />
    )}>
      <div className="flex flex-wrap items-start gap-4">
        {profile
          ? <ProfileRadar draft={profile} base={cmp ? profileOf(cmp) ?? undefined : undefined} size={260} />
          : <div className="flex h-[260px] w-[260px] items-center justify-center rounded border border-dashed border-stone-300 p-4 text-center text-xs text-stone-500 dark:border-stone-700">향미 모름 — 샘플 없이 병입했다. 리뷰 · 피드로 짐작한다</div>}
        <div className="grid min-w-56 flex-1 gap-2 text-sm">
          <div>
            <div className="flex items-baseline gap-2"><span className="inline-block h-3 w-3 rounded-sm bg-amber-500/60" /><b>{p.name}</b> <span className="tabular-nums">{qualityText(s, p)}</span></div>
            <div className="text-xs text-stone-500">{facts(p)}</div>
            <div className="mt-1 text-xs">주요 향: {notes.length ? notes.map((n) => `${n.nameKo} ${n.value}`).join(' · ') : '뚜렷한 향 없음'}</div>
            {p.sourcedShare > 0 && <div className="text-xs text-stone-500">매입 원액 {pct(p.sourcedShare, 0)}</div>}
          </div>
          {cmp && (
            <div className="border-t border-stone-200 pt-2 dark:border-stone-700">
              <div className="flex items-baseline gap-2"><span className="inline-block w-3 border-t-2 border-dashed border-stone-500" /><b>{cmp.name}</b> <span className="tabular-nums">{qualityText(s, cmp)}</span> {(() => { const dq = known(p).q - known(cmp).q; return <span className={`text-xs tabular-nums ${dq >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>({dq >= 0 ? '+' : '−'}{Math.abs(dq).toFixed(1)})</span>; })()}</div>
              <div className="text-xs text-stone-500">{facts(cmp)}</div>
              <div className="mt-1 text-xs">주요 향: {topNotes(cmp.flavor).map((n) => `${n.nameKo} ${n.value}`).join(' · ') || '뚜렷한 향 없음'}</div>
              {(() => {
                // 많이 다른 축 3개 — 지금 제품 기준
                const c = profileOf(cmp);
                if (!profile || !c) return null; // 향미 모름이면 축별 차이를 보이지 않는다
                const diff = profile.map((a, i) => ({ label: a.label, d: a.value - c[i]!.value })).filter((x) => Math.abs(x.d) >= 1).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 3);
                return diff.length ? <div className="mt-1 text-xs">차이: {diff.map((x) => <span key={x.label} className={`mr-2 font-medium ${x.d > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>{x.label} {x.d > 0 ? '+' : '−'}{Math.abs(x.d).toFixed(0)}</span>)}</div> : null;
              })()}
            </div>
          )}
          <p className="text-xs text-stone-500">{estHex(p) ? '병입 때 샘플로 짐작한 육각형이다(참 향미는 병 안에서 정해져 있고, 리뷰 · 피드로 드러난다). ' : '병입 때 확정된 향미다(병 안에서는 변하지 않는다). '}{HEX_CATEGORIES.has(p.category) ? '위스키 육각형 — 숙성고 샘플·블렌딩 그래프와 같은 축.' : '주종 레이더 축.'}{others.length === 0 ? ' 같은 축의 다른 제품이 생기면 겹쳐 비교할 수 있다.' : ''}</p>
        </div>
      </div>
    </Card>
  );
}

/** 고른 제품: 소비자가가 어떻게 만들어지는지(주세 내역) · 수요 분해 · 가격을 바꾸면 */
function ProductDetail({ p }: { p: Product }) {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const { monthOfYear } = calendar(s);
  const region = regionOf(s);
  if (p.dutyFreeOnly) return <Card title={`${p.name} — 면세 전용`}><p className="text-sm text-stone-600 dark:text-stone-300">면세 전용 한정판은 주세·부가세가 없습니다. 면세가 = 출고가 × 면세점 마진 {DUTY_FREE.markup}.</p></Card>;
  const b = priceBreakdown(s, p, region);
  // F5d(#338 ⑤): 수요 분해 · 권장가는 아는 품질로(실제 판매는 참값)
  const ks = knownState(s);
  const d = domesticDemands(ks, monthOfYear, region).get(p.id) ?? demandFor(ks, knownView(s, p), 1, monthOfYear, region);
  // 가격 비교는 지금 값 근처 + 권장가 — 값이 기대가에서 멀리 벗어났을 때도 돌아갈 길이 보이게 (#198)
  const suggested = currentSuggestedPrice(s, knownView(s, p));
  const baseFactors = [0.8, 0.9, 1, 1.1, 1.25, 1.5];
  const sf = suggested / Math.max(1, p.price);
  const factors = baseFactors.some((f) => Math.abs(f / sf - 1) < 0.05) ? baseFactors : [...baseFactors, sf].sort((a, b) => a - b);
  const opts = priceOptions(s, p, monthOfYear, factors);
  // 최대 표시는 국내 진열 전체 기준 (#212 · #220) — 한 제품 값을 내리면 늘어난 판매의 상당 부분은 형제 제품에서 온다.
  // 공헌 최대는 자동 가격과 같이 이 제품 자신의 공헌이 0 이하인 값을 뺀다
  const ownOk = opts.filter((x) => x.contribution > 0);
  const best = (ownOk.length ? ownOk : opts).reduce((a, x) => (x.lineupContribution > a.lineupContribution ? x : a), (ownOk.length ? ownOk : opts)[0]!);
  const bestRev = opts.reduce((a, x) => (x.lineupRevenue > a.lineupRevenue ? x : a), opts[0]!);
  // 기대 소비자가 (#198) — 여기서 멀어질수록 수요가 가파르게(비쌀 때) 또는 완만하게(쌀 때) 변한다
  const expected = expectedPricePerL(region, p) * (p.bottleMl / 1000);
  const vsExpected = b.consumer / expected;
  const t = region.tax;
  const rows: [string, number, string?][] = [
    ['출고가 (우리 매출)', b.price],
    ...(t.adValorem > 0 ? [[`주세 — 종가세 ${pct(t.adValorem, 0)}${b.reliefFactor < 1 ? ` × 경감 ${b.reliefFactor}` : ''}`, b.adValoremTax, '출고가 × 세율'] as [string, number, string]] : []),
    ...(t.education > 0 ? [[`교육세 — 주세의 ${pct(t.education, 0)}`, b.educationTax] as [string, number]] : []),
    ...(t.specificPerLPA > 0 ? [[`주세 — 종량세 LPA당 ${num(t.specificPerLPA)}원${b.reliefFactor < 1 ? ` × 경감 ${b.reliefFactor}` : ''}`, b.specificTax, `${((p.bottleMl / 1000) * p.abv).toFixed(2)} LPA`] as [string, number, string]] : []),
    [`부가세 ${pct(t.vat, 0)}`, b.vat, '(출고가 + 주세) × 세율'],
    ['도소매 마진', b.retail, `× ${region.retailMarkup}${b.retail / (b.consumer - b.retail) < region.retailMarkup - 1 - 0.005 ? ' (영업 협상으로 절감)' : ''}`],
  ];
  const taxTotal = b.adValoremTax + b.educationTax + b.specificTax;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={`${p.name} — 소비자가 내역 (병당)`}>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
            {rows.map(([label, v, hint]) => (
              <tr key={label}><td className="py-1">{label}{hint && <span className="ml-1 text-xs text-stone-500">{hint}</span>}</td><td className="py-1 text-right tabular-nums">{wonFull(v)}</td><td className="w-14 py-1 text-right text-xs tabular-nums text-stone-500">{pct(v / b.consumer, 0)}</td></tr>
            ))}
            <tr className="font-semibold"><td className="py-1">소비자가</td><td className="py-1 text-right tabular-nums">{wonFull(b.consumer)}</td><td className="py-1 text-right text-xs">100%</td></tr>
          </tbody>
        </table>
        <p className="mt-2 text-xs text-stone-500">
          {t.label}. 주세·교육세(병당 {wonFull(taxTotal)})는 출고가 위에 붙어 구매자가 내고, 증류소는 받아서 그대로 납부한다 — 현금에는 출고가만 남는다.
          {region.traditionalRelief && (p.traditional
            ? ` ${region.traditionalRelief.label}: 올해 누적 경감 출고 ${num(s.commerce.traditionalReleasedL)}L — ${region.traditionalRelief.tiers.map((x) => `${num(x.upToL / 1000)}kL까지 ×${x.factor}`).join(', ')}, 그 위는 경감 없음.`
            : ` 이 제품은 ${region.traditionalRelief.label} 대상이 아니다(국산 원료 ${pct(region.traditionalRelief.nativeShare, 0)} 이상 + 농업경영체 등록 필요).`)}
        </p>
      </Card>
      <Card title="수요 한도 분해 · 가격을 바꾸면">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-stone-500">이번 달 시장 ({categoryName(region, p.category, CATEGORY[p.category].nameKo)})</dt><dd className="text-right tabular-nums">{num(d.marketL)}L</dd>
          <dt className="text-stone-500">도달률 (인지도 {pct(awarenessOf(s, p), 1)} × 커버리지 {pct(coverage(s), 0)} × 점유 상한)</dt><dd className="text-right tabular-nums">{pct(d.reach, 4)} → {num(d.marketL * d.reach, 1)}L</dd>
          {d.split < 0.995 && <><dt className="text-stone-500">같은 카테고리 제품끼리 나눔</dt><dd className="text-right tabular-nums">× {d.split.toFixed(2)}</dd></>}
          <dt className="text-stone-500">매력도 (품질·전형성·숙성·포장)</dt><dd className="text-right tabular-nums">× {d.appeal.toFixed(2)}</dd>
          <dt className="text-stone-500">가격 계수 (기준가 {wonFull(d.refPricePerL * p.bottleMl / 1000)} · 이 제품 기대가 {wonFull(expected)})</dt><dd className="text-right tabular-nums">× {d.priceFactor.toFixed(2)}</dd>
          <dt className="font-medium">수요 한도</dt><dd className="text-right font-medium tabular-nums">{num(d.demandBottles)}병</dd>
        </dl>
        <div className="mt-3">
          <Table head={['출고가', '소비자가', '수요 한도', '팔 수 있는 양', '이 제품 공헌', '진열 매출', '진열 공헌', '']}>
            {opts.map((o) => (
              <tr key={o.price} className={o.price === p.price ? 'font-semibold' : ''}>
                <Td right>{wonFull(o.price)}</Td>
                <Td right>{wonFull(o.consumer)}</Td>
                <Td right>{num(o.demandBottles)}</Td>
                <Td right>{num(o.sellBottles)}</Td>
                <Td right className="text-stone-500">{won(o.contribution)}</Td>
                <Td right className={o === bestRev ? 'text-sky-700 dark:text-sky-400' : ''}>{won(o.lineupRevenue)}</Td>
                <Td right className={o === best ? 'font-semibold text-emerald-700 dark:text-emerald-400' : ''}>{won(o.lineupContribution)}</Td>
                <Td>{o.price !== p.price && <Button small variant="ghost" onClick={() => { if (p.autoPrice) dispatch({ type: 'setAutoPrice', productId: p.id, on: false }); dispatch({ type: 'setPrice', productId: p.id, price: o.price }); }}>적용</Button>}{Math.abs(o.price - defaultPolicyPrice(suggested)) < 100 && <span className="ml-1 text-xs text-amber-800 dark:text-amber-300">권장</span>}{Math.abs(o.price - suggested) < 100 && <span className="ml-1 text-xs text-stone-500">기준가</span>}</Td>
              </tr>
            ))}
          </Table>
        </div>
        {vsExpected > 1.5 && <p className="mt-2 text-xs font-medium text-rose-700 dark:text-rose-400">소비자가가 이 제품 기대가의 {vsExpected.toFixed(1)}배 — 기대가보다 비쌀수록 사는 사람이 빠르게 줄어 매출이 떨어진다.</p>}
        {vsExpected < 0.67 && <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-400">소비자가가 이 제품 기대가의 {pct(vsExpected, 0)} — 이만큼 싸게 팔아도 수요는 덜 늘어 매출이 줄고, 재고만 빨리 빠진다. 현금이 급하면 값을 내리기보다 대출·뉴메이크 현물 판매를 본다.</p>}
        <p className="mt-2 text-xs text-stone-500">이번 달 기댓값이다(실제는 ±10%, 소매 처리 역량을 넘으면 고비용 채널). <b>진열</b> 매출·공헌 = 이 제품 + 판매 중인 다른 국내 제품(각자 재고 한도) — 같은 주종 제품끼리 손님을 나누므로, 이 제품 값을 내려 더 파는 몫의 상당 부분은 다른 제품에서 온다. <span className="text-sky-700 dark:text-sky-400">파란 매출</span>·<span className="text-emerald-700 dark:text-emerald-400">초록 공헌</span>은 진열 전체가 가장 큰 가격이고, 자동 최적 가격도 초록 기준으로 고른다(이 제품이 손해이거나 안 팔리는 값은 빼고). 기대가(권장가) 근처가 보통 둘 다 좋고, 재고가 적으면 조금 비싸게, 많으면 조금 싸게 — 재고가 6개월 치를 넘게 쌓이면 할인 이미지로 수요가 준다.</p>
      </Card>
    </div>
  );
}

export function Sales() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const region = regionOf(s);
  const sample = consumerPrice(region, 10_000, 700, 0.4) / 10_000;
  const last = lastReport(s);
  const cap = retailCapacityCases(s);

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={secondBrands(s).length ? '하우스 브랜드 인지도' : '브랜드 인지도'} value={pct(awarenessOf(s))} hint="마케팅·판매량·품질로 상승" />
        <Stat label="유통 커버리지" value={pct(coverage(s))} hint="영업 직원 네트워크" />
        <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
          <Meter label="소매 처리 역량 (9L 케이스/월, 지난달)" value={last?.retailSoldCases ?? 0} max={last?.retailCapacityCases ?? cap} />
          <div className="mt-1 text-xs text-stone-500">{(last?.lostSalesBottles ?? 0) > 0 ? `지난달 ${num(last!.lostSalesBottles!)}병을 역량이 모자라 못 팔았다` : `출고가 → 소비자가 × ${sample.toFixed(2)} (700ml 40%)`}</div>
          <RetailOutlookLine s={s} />
        </div>
        <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
          <div className="text-xs text-stone-500">월 마케팅 예산{secondBrands(s).length ? ' (하우스)' : ''}</div>
          <NumberField value={s.commerce.marketingBudget / 10_000} min={0} max={100_000} width="w-24" suffix="만 원" onCommit={(v) => dispatch({ type: 'setMarketing', amount: v * 10_000 })} />
        </div>
      </div>

      <ExportShortfallNote s={s} />
      {/* P-MKT-53 · 오너 2026-11-28: 가격표를 제품별 카드(가격 정하기) 위에 — 표에서 값을 정하고 카드에서 세부를 본다. 아래에 두면 4,290px 밑이라 처음 화면에 안 보였다 */}
      <PriceTable />
      <PriceDesk />
      <FeedCard />
      {!isLocked(s, 'action:openBrand') && <BrandLines />}

      <Card title={`${region.nameKo} 시장 (연간 기본 수요)`}>
        <Table head={['카테고리', '연간 수요(9L 케이스)', '기준 소비자가(L)', '가격 탄력성', '단일 브랜드 점유 상한', '트렌드', '출처']}>
          {(Object.keys(region.market) as (keyof typeof region.market)[]).filter((k) => region.market[k].baseCases > 0).map((k) => {
            const m = region.market[k];
            return (
              <tr key={k}>
                <Td>{categoryName(region, k, CATEGORY[k].nameKo)}</Td>
                <Td right>{num(m.baseCases)}</Td>
                <Td right>{won(m.refConsumerPricePerL)}</Td>
                <Td right>{Number(m.elasticity.toFixed(2))}</Td>
                <Td right>{pct(m.shareCap, m.shareCap < 0.01 ? 1 : 0)}</Td>
                <Td right>{(s.world.trend[k] ?? 1).toFixed(2)}</Td>
                <Td className="text-xs text-stone-500">{m.baseSource}</Td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
}

/** 브랜드 라인 (PRD §11.2 ④, #155) — 세컨드 브랜드 개설·브랜드별 마케팅·폐지 */
function BrandLines() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const [name, setName] = useState('');
  const productsOf = (id: string) => s.commerce.products.filter((p) => brandOf(s, p).id === id && p.stockBottles > 0);
  return (
    <Card title="브랜드 라인" actions={<span className="text-xs text-stone-500">세컨드 브랜드: 개설비 {won(BRANDS.openCost)} · 월 유지비 {won(BRANDS.monthlyUpkeep)} + 마케팅비</span>}>
      <Table head={['브랜드', '인지도', '판매 중 제품', '월 마케팅비', '']}>
        {s.commerce.brands.map((b) => (
          <tr key={b.id}>
            <Td className="font-medium">{b.isHouse ? <>{b.name || s.distilleryName} <Badge tone="info">하우스</Badge></> : b.name}</Td>
            <Td right>{pct(b.awareness)}</Td>
            <Td className="text-xs">{productsOf(b.id).map((p) => p.name).join(', ') || '—'}</Td>
            <Td><NumberField value={brandMarketing(s, b) / 10_000} min={0} max={100_000} width="w-24" suffix="만 원" onCommit={(v) => dispatch({ type: 'setMarketing', brandId: b.id, amount: v * 10_000 })} /></Td>
            <Td>{!b.isHouse && <ConfirmButton small variant="ghost" disabled={productsOf(b.id).length > 0} title={productsOf(b.id).length ? '재고가 남은 제품을 다 팔거나 옮겨야 폐지할 수 있다' : '유지비가 멈춘다. 이 브랜드의 남은 제품 기록은 하우스로 돌아간다'} armKey={`closebrand-${b.id}@${s.month}`} armedLabel="한 번 더 누르면 폐지" onConfirm={() => dispatch({ type: 'closeBrand', brandId: b.id })}
              preview={() => <>세컨드 브랜드 「{b.name}」를 폐지한다 — 월 유지비({won(BRANDS.monthlyUpkeep)})·마케팅비가 멈추지만 쌓은 인지도 {pct(b.awareness)}는 사라진다. 다시 열려면 개설비({won(BRANDS.openCost)})를 내고 인지도를 처음부터 쌓는다</>}>폐지</ConfirmButton>}</Td>
          </tr>
        ))}
      </Table>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <TextField label="새 세컨드 브랜드" value={name} onChange={setName} width="w-40" />
        <Button small variant="primary" disabled={!name.trim() || s.finance.cash < BRANDS.openCost} onClick={() => { dispatch({ type: 'openBrand', name }); setName(''); }}>개설 ({won(BRANDS.openCost)})</Button>
      </div>
      <p className="mt-2 text-xs text-stone-500">
        현금용 저가 제품을 따로 떼어 하우스 브랜드의 이미지를 지키는 수단이다. 세컨드 브랜드는 하우스 인지도의 {pct(BRANDS.spillover, 0)}에서 시작하고, 성장은 서로 {pct(BRANDS.spillover, 0)}씩만 나눠 받는다 —
        같은 돈을 쓰면 하우스를 따라붙되 넘지 못하고, 더 쓰면 넘을 수 있다. 제품의 수요는 그 제품 브랜드의 인지도로 계산한다. 아직 안 판 제품은 무료로 브랜드를 고르고, 이미 판 제품을 옮기면 {won(BRANDS.rebrandFixed)} + 남은 재고 병당 {won(BRANDS.rebrandPerBottle)}의 라벨 교체 비용이 든다.
        {' 수출 시장 인지도는 아직 회사 단위다.'}
      </p>
    </Card>
  );
}

/**
 * 소매 처리 역량 전망 한 줄 (9차 판 64개월째 MKT 분석 §3 · PM 2026-11-24) — 지금 진열 · 값 · 재고 그대로 앞으로 12개월 중 가장 붐비는 달.
 * 아는 정보로만 센다(`retailCapacityOutlook` — knownState). 역량을 넘으면 넘친 몫이 수수료 채널로 간다는 것을 미리 보인다
 */
function RetailOutlookLine({ s }: { s: GameState }) {
  const o = retailCapacityOutlook(s, 12);
  if (!o.length) return null;
  const peak = o.reduce((a, x) => (x.cases > a.cases ? x : a), o[0]!);
  const over = o.filter((x) => x.cases > x.capacity);
  return over.length
    ? <div className="mt-1 text-xs text-amber-700 dark:text-amber-400" title="지금 값 · 재고 · 진열 그대로의 기댓값이다(계절만 바꿈). 넘친 몫은 역량만큼 수수료 30% 채널로 팔고, 그 너머는 못 판다">앞으로 12개월: {over.map((x) => `${x.monthOfYear}월`).join(' · ')} 약 {num(peak.cases)}케이스 — 역량({num(peak.capacity)}케이스)을 넘을 수 있다</div>
    : <div className="mt-1 text-xs text-stone-500" title="지금 값 · 재고 · 진열 그대로의 기댓값이다(계절만 바꿈)">앞으로 12개월 가장 붐비는 달 {peak.monthOfYear}월 약 {num(peak.cases)}케이스(역량 안)</div>;
}

/** 자동 납품이 무엇으로 채우는지 한 줄 (#369 · #370) — 문구 셈은 `autoRestockLine.ts` */
function AutoRestockSourceLine({ s, ks, p }: { s: GameState; ks: GameState; p: Product }) {
  const line = autoRestockSourceLine(s, ks, p);
  return <div className={`mt-0.5 text-[11px] ${line.warn ? 'text-amber-700 dark:text-amber-400' : 'text-stone-600 dark:text-stone-400'}`}>{line.warn ? '⚠ ' : ''}{line.text}</div>;
}
