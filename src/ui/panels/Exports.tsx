import { EXPORT_DEAL, EXPORT_MARKETS, domesticNetPerBottle, effectiveTariff, exportEligible, exportFob, exportMarketsFor, exportNetPerBottle, exportShelfPrice, productConsumerPrice } from '../../sim';
import { ExportShortfallNote } from '../ExportShortfallNote'; // #257
import { useGame } from '../../store/game';
import { num, pct, won, wonFull } from '../format';
import { Badge, Button, Card, ConfirmButton, Empty, Stat, Table, Td } from '../kit';
import { offerExpiryText } from '../offerExpiry';

/** 수출 시장 (#95, 확장 #100~#109): 수입사 제안·계약·해지, 수출가 조정, 시장 조건, 제품별 현지 소비자가와 판매 */
export function Exports() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const last = s.history.reports.at(-1);
  const opened = s.commerce.exports ?? [];
  const offers = s.commerce.exportOffers ?? [];
  const markets = exportMarketsFor(s.regionId);

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="계약 시장" value={`${opened.length} / ${markets.length}`} hint={offers.length ? `수입사 제안 ${offers.length}건` : '제안은 가끔 들어옵니다'} />
        <Stat label="해외 명성" value={pct(s.commerce.acclaim ?? 0, 0)} hint="품평회·평론으로 오르고 매달 식는다 — 현지 인지도 상한·바닥을 올린다" tone={(s.commerce.acclaim ?? 0) >= 0.2 ? 'good' : undefined} />
        <Stat label="지난달 수출 매출" value={won(last?.exportRevenue ?? 0)} hint="수출가(FOB = 출고가 × 수출가 배수) — 대금은 계약의 지급 기한 뒤 입금" />
        <Stat label="지난달 수출 운임" value={won(last?.expenses.export_freight ?? 0)} />
        <Stat label="월 현지 마케팅 분담" value={won(last?.expenses.export_fixed ?? 0)} hint="많이 낼수록 현지 인지도가 빨리 오른다" />
      </div>

      <ExportShortfallNote s={s} />

      {s.commerce.products.some((p) => p.noExport && p.stockBottles > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
          <span>수출 안 함 (#266) — 국내에만 판다:</span>
          {s.commerce.products.filter((p) => p.noExport && p.stockBottles > 0).map((p) => (
            <Button key={p.id} small onClick={() => dispatch({ type: 'setProductExport', productId: p.id, noExport: false })}>「{p.name}」 다시 수출</Button>
          ))}
        </div>
      )}

      {markets.map((id) => {
        const m = EXPORT_MARKETS[id];
        const entry = opened.find((e) => e.marketId === id);
        const offer = offers.find((o) => o.marketId === id);
        const ready = !!entry && entry.readyMonth <= s.month;
        const sales = last?.exports?.filter((x) => x.marketId === id) ?? [];
        const products = s.commerce.products.filter((p) => p.stockBottles > 0 && !p.dutyFreeOnly && m.categories[p.category]);
        const factor = entry?.priceFactor ?? offer?.priceFactor ?? 1;
        const tariff = effectiveTariff(s, m);
        return (
          <Card
            key={id}
            title={<>{m.nameKo} {entry ? (ready ? <Badge tone="good">판매 중</Badge> : <Badge tone="warn">준비 중 — {entry.readyMonth - s.month}개월</Badge>) : offer ? <Badge tone="info">수입사 제안</Badge> : <Badge>계약 없음</Badge>}</>}
            actions={entry ? <ConfirmButton small variant="danger" armKey={`closeexport-${id}@${s.month}`} armedLabel="한 번 더 누르면 해지" onConfirm={() => dispatch({ type: 'closeExport', marketId: id })}
              preview={() => <>{m.nameKo} 수입사 계약을 해지한다 — 위약금 {won((entry.marketingPerMonth ?? 0) * EXPORT_DEAL.cancelMonths)} · 현금 {won(s.finance.cash)} → {won(s.finance.cash - (entry.marketingPerMonth ?? 0) * EXPORT_DEAL.cancelMonths)}. 현지 인지도 {pct(entry.awareness, 1)}와 낸 시장 개척비는 돌려받지 못하고, 다시 팔려면 새 수입사 제안을 기다려 개척비·준비 기간부터 다시 거친다</>}>해지 (위약금 {won((entry.marketingPerMonth ?? 0) * EXPORT_DEAL.cancelMonths)})</ConfirmButton> : undefined}
          >
            <p className="mb-2 text-xs text-stone-500">{m.descKo}</p>
            <div className="mb-3 grid grid-cols-2 gap-2 text-xs md:grid-cols-6">
              <div>관세 <b>{pct(tariff, 1)}</b>{Math.abs(tariff - m.tariff[s.regionId]) > 1e-9 && <span className="text-amber-700"> (이벤트)</span>}</div>
              <div>현지 주세 {m.adValorem ? <b>{pct(m.adValorem, 1)}</b> : <><b>{won(m.excisePerLPA)}</b>/LPA</>}</div>
              <div>부가세 <b>{pct(m.vat, 0)}</b></div>
              <div>유통 배수 <b>×{m.channelMultiple}</b></div>
              <div>운임 <b>{won(m.freightPerBottle[s.regionId])}</b>/병</div>
              <div>국내 인지도 후광 <b>{m.awareness.domesticSpill ? '있음' : '없음'}</b></div>
              {m.minWhiskyMonths > 0 && <div className="col-span-2">위스키는 <b>{m.minWhiskyMonths / 12}년 숙성 이상</b>만</div>}
              {entry && <div className="col-span-3">현지 인지도 <b>{pct(entry.awareness, 1)}</b> · 누적 {num(entry.totalBottles)}병{entry.minBottlesPerYear != null && <> · 올해 {num(entry.bottlesThisYear ?? 0)} / 최소 {num(entry.minBottlesPerYear)}병</>}</div>}
              {entry && (
                <div className="col-span-3 flex items-center gap-1">
                  수출가 출고가의 ×<b>{(entry.priceFactor ?? 1).toFixed(2)}</b>
                  <Button small onClick={() => dispatch({ type: 'setExportPrice', marketId: id, priceFactor: (entry.priceFactor ?? 1) - 0.1 })}>−</Button>
                  <Button small onClick={() => dispatch({ type: 'setExportPrice', marketId: id, priceFactor: (entry.priceFactor ?? 1) + 0.1 })}>+</Button>
                  <span className="text-stone-500">올리면 적게 팔리고 병당 많이 남는다 — 연 최소 물량 주의</span>
                </div>
              )}
            </div>

            {offer && !entry && (
              <div className="mb-3 rounded-md border border-sky-200 bg-sky-50 p-2 text-xs dark:border-sky-900 dark:bg-sky-950/40">
                <b>{offer.partner}</b> 제안 — 수출가 출고가의 <b>{pct(offer.priceFactor, 0)}</b>(계약 뒤 조정 가능) · 마케팅 분담 월 <b>{won(offer.marketingPerMonth)}</b> · {offer.termMonths}개월 · 연 최소 <b>{num(offer.minBottlesPerYear)}병</b> · 대금 {offer.paymentDelay}개월 뒤
                {offer.entryCost > 0 && <> · 시장 개척비 <b>{won(offer.entryCost)}</b> ({m.entryMonths}개월 준비)</>} · {offerExpiryText(offer.expiresMonth, s.month)}
                <div className="mt-1">{offer.entryCost > 0
                  ? <ConfirmButton small variant="primary" disabled={s.finance.cash < offer.entryCost} armKey={`exportoffer-${offer.id}@${s.month}`} armedLabel="한 번 더 누르면 계약" onConfirm={() => dispatch({ type: 'acceptExportOffer', offerId: offer.id })}
                      preview={() => <>{offer.partner}와 {offer.termMonths}개월 계약한다 — 시장 개척비({won(offer.entryCost)})를 지금 낸다(현금 {won(s.finance.cash)} → {won(s.finance.cash - offer.entryCost)}, 해지해도 돌려받지 못한다) · 마케팅 분담 월 {won(offer.marketingPerMonth)} · 연 최소 {num(offer.minBottlesPerYear)}병, 못 채우면 위약금</>}>계약</ConfirmButton>
                  : <Button small variant="primary" onClick={() => dispatch({ type: 'acceptExportOffer', offerId: offer.id })}>계약</Button>}</div>
              </div>
            )}

            {!products.length ? <Empty>이 시장에 팔 수 있는 재고가 없습니다 ({Object.keys(m.categories).length}개 주종 취급)</Empty> : (
              <Table head={['제품', '출고가', '국내 소비자가', '수출가(FOB)', '현지 소비자가', '병당 순수입 (수출 / 국내)', '지난달 수요', '지난달 판매', '수출']}>
                {products.map((p) => {
                  const ok = exportEligible(p, m);
                  const sale = sales.find((x) => x.productId === p.id);
                  const exNet = exportNetPerBottle(s, p, m, factor);
                  const domNet = domesticNetPerBottle(s, p);
                  return (
                    <tr key={p.id}>
                      <Td className="max-w-56 truncate text-xs font-medium">{p.name}{!ok && <> <Badge tone="bad">숙성 기준 미달</Badge></>}{p.noExport && <> <Badge>수출 안 함</Badge></>}</Td>
                      <Td right>{won(p.price)}</Td>
                      <Td right>{won(productConsumerPrice(s, p))}</Td>
                      <Td right>{wonFull(exportFob(p, factor))}</Td>
                      <Td right>{won(exportShelfPrice(s, p, m, factor))}</Td>
                      <Td right><span className={exNet > domNet ? 'text-emerald-700 dark:text-emerald-400' : ''}>{wonFull(exNet)}</span> / {wonFull(domNet)}</Td>
                      <Td right>{sale ? num(sale.demandBottles) : '—'}</Td>
                      <Td right>{sale ? num(sale.bottles) : '—'}</Td>
                      <Td right>{p.noExport
                        ? <Button small onClick={() => dispatch({ type: 'setProductExport', productId: p.id, noExport: false })}>켜기</Button>
                        : <Button small onClick={() => dispatch({ type: 'setProductExport', productId: p.id, noExport: true })}>끄기</Button>}</Td>
                    </tr>
                  );
                })}
              </Table>
            )}
          </Card>
        );
      })}
      <p className="text-xs text-stone-500">시장마다 수입사 1곳과 계약합니다. 수입사가 제안한 수출가(출고가에 가까움)로 시작하고, 계약 뒤 배수를 조정할 수 있습니다 — 올리면 현지 소비자가가 올라 적게 팔리고 병당 많이 남습니다. 대금은 지급 기한 뒤 들어오고, 1년 판매가 연 최소 물량에 못 미치면 수입사가 계약을 끝내고 우리가 해지할 때와 같은 위약금(마케팅 분담 3개월 치)을 물며 다시 들어가려면 개척비를 새로 내야 하고, 기간이 끝나면 자동 갱신됩니다. 재고가 모자라면 병당 순수입(수출: 수출가 − 운임, 국내: 출고가 − 유통비)이 높은 판로부터 채웁니다(수출분은 국내 소매 처리 역량을 쓰지 않습니다). 제품마다 「끄기」로 수출에서 뺄 수 있습니다 — 국내에만 팔고, 같은 주종의 다른 제품이 수출 몫을 받습니다. 현지 인지도는 0에서 시작해 마케팅 분담만큼 오르며, 공항 면세점만 국내 인지도가 그대로 넘어옵니다.</p>
    </div>
  );
}
