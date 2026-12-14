import { useState } from 'react';
import { AutoFillRow } from './AutoFill';
import { HandfillRow } from './Handfill';
import { AgePolicyRow } from './AgePolicy';
import { FillOutlookLine } from './CaskCare';
import { CASKS, RECHAR_COST, SEASONING_CONTRACT } from '../../sim/content/catalog';
import { canFinishInto, evaluate, FINISH, vesselMaterial, finishCount, finishLabel, finishOf, isLocked, isUnlocked, lotCategory, unlockingNodes, MAX_RECHAR, regionalCaskPrice, topNotes, warehouseCapacity, whiskyMinMonths, type Cask, type CaskTypeId, type SpiritLot, knownReads, TANK_MERGE_KINDS } from '../../sim';
import { CASK_MARKET } from '../../sim/content/catalog';
import { rotationCapacity, slotClimate, slotOccupancy, warehousesOf } from '../../sim/warehouse';
import { usedCaskPrice } from '../../sim/casks';
import { calendar } from '../../sim/util';
import { regionOf } from '../../sim/content/regions';
import { cooperageLeadMonths } from '../../sim/prodKnobs';
import { fillShares, PARTIAL_FILL_HINT } from '../../sim/autoFill';
import { RefillOrderButton } from './RefillOrder';
import { useGame } from '../../store/game';
import { liters, months, num, pct, won } from '../format';
import { Badge, Button, Card, ConfirmButton, Empty, NumberField, Select, Table, Td } from '../kit';
import { flagshipImpact } from '../alerts';
import type { GameState } from '../../sim';

/**
 * 테크 게이트(#174)로 잠긴 행동은 버튼을 숨기고 어떤 연구가 여는지만 알린다 (#174 후속, PROD).
 * 엔진 판정(actions.ts — 테크 게이트 → 시나리오 잠금)과 같은 순서로 본다. 게임 규칙은 바꾸지 않는다
 */
const canUse = (s: GameState, action: string) => isUnlocked(s, `action:${action}`) && !isLocked(s, `action:${action}`);
function ResearchHint({ s, action, what }: { s: GameState; action: string; what: string }) {
  if (canUse(s, action) || isLocked(s, `action:${action}`)) return null;
  const nodes = unlockingNodes(`action:${action}`).map((n) => `${n.id} ${n.nameKo}`).join(' 또는 ');
  return <p className="mt-2 text-xs text-stone-500">🔒 {what} — 연구가 필요하다: <b>{nodes}</b> (직원 탭 → 연구)</p>;
}

function Notes({ lot }: { lot: SpiritLot }) {
  return <span className="text-xs text-stone-600 dark:text-stone-300">{topNotes(lot.flavor).map((n) => `${n.nameKo} ${n.value}`).join(' · ')}</span>;
}

export function Warehouse() {
  return (
    <div className="grid gap-4">
      <Tanks />
      <Warehouses />
      <HandfillRow />
      <Casks />
      <Broker />
    </div>
  );
}

function Tanks() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const [fillFor, setFillFor] = useState<string | null>(null);
  const [caskType, setCaskType] = useState<CaskTypeId>('ex_bourbon_barrel');
  const [count, setCount] = useState(5);
  const [entry, setEntry] = useState(63.5);
  const emptyOfType = s.inventory.casks.filter((c) => !c.contents && c.typeId === caskType);
  return (
    <Card title="탱크 원액 (뉴메이크)">
      <AutoFillRow />
      {!s.inventory.lots.length ? <Empty>탱크가 비어 있습니다. 생산 지시를 내리고 한 달을 진행하세요.</Empty> : (
        <Table head={['원액', '액량', '도수', 'LPA', '경과', '주요 향', '품질', '']}>
          {s.inventory.lots.map((l) => (
            <tr key={l.id}>
              <Td className="font-medium">{l.name}</Td>
              <Td right>{liters(l.volumeL)}</Td>
              <Td right>{pct(l.abv)}</Td>
              <Td right>{num(l.volumeL * l.abv, 1)}</Td>
              <Td right>{months(s.month - l.createdMonth)}</Td>
              <Td><Notes lot={l} /></Td>
              <Td right>{evaluate(l.flavor, lotCategory(l)).quality}</Td>
              <Td><Button small onClick={() => setFillFor(fillFor === l.id ? null : l.id)}>캐스크 통입</Button></Td>
            </tr>
          ))}
        </Table>
      )}
      {fillFor && (
        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-lg bg-stone-50 p-3 dark:bg-stone-800/50">
          <Select label="캐스크" value={caskType} options={(Object.keys(CASKS) as CaskTypeId[]).map((k) => ({ value: k, label: `${CASKS[k].nameKo} (빈 통 ${s.inventory.casks.filter((c) => !c.contents && c.typeId === k).length})` }))} onChange={setCaskType} />
          <NumberField label="개수" value={count} min={1} max={200} width="w-16" onCommit={setCount} />
          <NumberField label="통입 도수" value={entry} min={40} max={80} step={0.5} width="w-20" suffix="%" onCommit={setEntry} />
          <Button variant="primary" disabled={!emptyOfType.length} onClick={() => {
            if (dispatch({ type: 'fillCasks', lotId: fillFor, caskIds: emptyOfType.slice(0, count).map((c) => c.id), entryAbv: entry / 100 })) setFillFor(null);
          }}>통입</Button>
          <span className="text-xs text-stone-500">물을 섞어 통입 도수로 낮춥니다. 빈 통이 없으면 아래에서 구매하세요.</span>
          {/* [결정 #410 T1-a] 이 통들에 넣으면 12년 무렵 탄닌 · 감점(PROD FillOutlookLine) */}
          <span className="w-full"><FillOutlookLine caskIds={emptyOfType.slice(0, count).map((c) => c.id)} shape={s.inventory.lots.find((l) => l.id === fillFor)?.stillShape} lotId={fillFor} /></span>
          {(() => {
            // 끝자리 안내 (P-PROD-60) — 마지막 통이 절반도 안 차면 알리고 개수를 하나 줄이는 버튼을 준다(막지 않는다)
            const lot = s.inventory.lots.find((l) => l.id === fillFor);
            if (!lot) return null;
            const picked = emptyOfType.slice(0, count);
            const { shares, leftL } = fillShares(lot.volumeL, lot.abv, picked.map((c) => CASKS[c.typeId].sizeL), entry / 100);
            const last = shares.at(-1);
            if (last == null || shares.length < 1 || last >= PARTIAL_FILL_HINT) return null;
            const spare = (CASKS[caskType].sizeL * last * Math.min(entry / 100, lot.abv)) / lot.abv;
            return (
              <span className="flex w-full flex-wrap items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                마지막 통은 {Math.round(last * 100)}%만 찬다{shares.length < picked.length ? ` (통 ${picked.length - shares.length}개는 원액이 모자라 비어 남는다)` : ''} — 덜 찬 통도 자리·보관비는 같고, 개수를 하나 줄이면 약 {liters(spare + leftL)}는 탱크에 남아 {TANK_MERGE_KINDS.includes(lot.kind) ? '다음 통입 때 합칠 수 있다' : '따로 쉰다(소주 탱크는 합치지 않는다 — 이 샌드박스 칸은 탱크 하나씩 통입한다 · [결정 #536])'}
                {shares.length > 1 && <Button small variant="ghost" onClick={() => setCount(shares.length - 1)}>개수 {shares.length - 1}개로</Button>}
              </span>
            );
          })()}
          {CASKS[caskType].material === 'onggi' && <span className="w-full text-xs text-amber-800 dark:text-amber-300">옹기: 나무 향(바닐라·탄닌) 없이 숨을 쉬며 거친 맛이 풀리고 둥글어진다 — 탱크 보관보다 빠르고, 증발은 나무 캐스크의 절반. 소주·백주 숙성용이다. 옹기에서 보낸 기간은 위스키 숙성(오크) 개월에 들어가지 않는다.</span>}
        </div>
      )}
    </Card>
  );
}

function Warehouses() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const ws = warehousesOf(s);
  const moy = calendar(s).monthOfYear;
  const canRotate = canUse(s, 'rotateWarehouse');
  return (
    <Card title={canRotate ? `숙성고 공간 — 로테이션 여력 ${Math.max(0, rotationCapacity(s) - s.inventory.rotatedThisMonth)}개/월` : '숙성고 공간'}>
      <Table head={['숙성고', '방식', '단별 적재 (아래 → 위)', '맨 아래 / 맨 위 (이번 달)', '']}>
        {ws.map((w) => {
          const bottom = slotClimate(s, { slot: { w: w.id, tier: 0 } } as never, moy);
          const top = slotClimate(s, { slot: { w: w.id, tier: w.tiers - 1 } } as never, moy);
          return (
            <tr key={w.id}>
              <Td className="text-xs">{w.nameKo}</Td>
              <Td>{w.type === 'dunnage' ? <Badge tone="good">더니지 {w.tiers}단</Badge> : <Badge>랙 {w.tiers}단</Badge>}</Td>
              <Td className="text-xs tabular-nums">{Array.from({ length: w.tiers }, (_, t) => slotOccupancy(s, w.id, t)).join(' · ')} (단당 {w.perTier})</Td>
              <Td className="text-xs tabular-nums">{bottom.tempC.toFixed(1)}°C {Math.round(bottom.humidity)}% / {top.tempC.toFixed(1)}°C {Math.round(top.humidity)}%</Td>
              <Td>{canRotate && <Button small disabled={w.tiers < 2} onClick={() => dispatch({ type: 'rotateWarehouse', warehouseId: w.id })} title="숙성고 매니저가 최상단↔최하단을 바꾼다 (캐스크당 1.5만 원)">로테이션</Button>}</Td>
            </tr>
          );
        })}
      </Table>
      <ResearchHint s={s} action="rotateWarehouse" what="로테이션(최상단↔최하단 교체)" />
      <p className="mt-2 text-xs text-stone-500">더니지는 상하단 온도 차가 거의 없고 습해서 숙성이 안정적이다. 랙은 위로 갈수록 덥고 건조해 숙성·증발이 빨라진다 — 로테이션으로 평준화한다. 원액이 든 캐스크는 월 보관비·보험료가 든다.</p>
    </Card>
  );
}

function Casks() {
  const s = useGame((g) => g.state);
  const known = knownReads(s); // F5c: 통 행은 아는 값만(I1)
  const dispatch = useGame((g) => g.dispatch);
  const [buyType, setBuyType] = useState<CaskTypeId>('ex_bourbon_barrel');
  const [qty, setQty] = useState(10);
  const [filter, setFilter] = useState<'filled' | 'empty'>('filled');
  const [finishFor, setFinishFor] = useState<string | null>(null);
  const list = s.inventory.casks.filter((c) => (filter === 'filled' ? c.contents : !c.contents));
  const finishing = !isLocked(s, 'action:transferCask');
  const canOwn = canUse(s, 'sellCaskOwnership');
  return (
    <Card
      title={`숙성고 — ${s.inventory.casks.length} / ${warehouseCapacity(s)} 캐스크`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Select value={filter} options={[{ value: 'filled', label: `숙성 중 (${s.inventory.casks.filter((c) => c.contents).length})` }, { value: 'empty', label: `빈 통 (${s.inventory.casks.filter((c) => !c.contents).length})` }]} onChange={setFilter} />
          <Select value={buyType} options={(Object.keys(CASKS) as CaskTypeId[]).map((k) => ({ value: k, label: `${CASKS[k].nameKo} — ${won(regionalCaskPrice(s, k))}` }))} onChange={setBuyType} />
          <NumberField value={qty} min={1} max={100} width="w-16" onCommit={setQty} />
          <Button small onClick={() => dispatch({ type: 'buyCasks', caskType: buyType, qty })} title={`카탈로그가, ${cooperageLeadMonths(s)}개월 뒤 도착`}>쿠퍼리지 주문 ({won(regionalCaskPrice(s, buyType) * qty)})</Button>
          <Button small onClick={() => dispatch({ type: 'buySpotCasks', caskType: buyType, qty })} title={`즉시 입고, ×${CASK_MARKET.spotPremium} 웃돈, ${Math.round(CASK_MARKET.spotDudChance * 100)}% 확률로 골빈 통(추출이 약해 3년 위스키엔 손해 · 12년 탄닌은 적다)`}>스팟 즉시 ({won(regionalCaskPrice(s, buyType) * qty * CASK_MARKET.spotPremium)})</Button>
          {/* [결정 #393 N1] 한 번 쓴 통(리필) — ex-버번 · 새 판만. 왜 좋은지는 말하지 않는다(#367) — 활성도만 보인다 */}
          <RefillOrderButton caskType={buyType} qty={qty} />
          {SEASONING_CONTRACT.includes(CASKS[buyType].seasoningType) && <Button small onClick={() => dispatch({ type: 'orderSeasoning', caskType: buyType, qty })} title={`${CASK_MARKET.seasoningMonths}개월 시즈닝 후 최상급 통 도착`}>시즈닝 계약 ({won(regionalCaskPrice(s, buyType) * qty * CASK_MARKET.seasoningCostFactor)})</Button>}
        </div>
      }
    >
      <AgePolicyRow />{/* [결정 #399] 연령 띠 정책(자동 납품) */}
      {!!s.inventory.caskOrders.length && <p className="mb-2 text-xs text-stone-500">도착 예정: {s.inventory.caskOrders.map((o) => `${CASKS[o.typeId].nameKo} ${o.qty}개(${o.source === 'seasoning' ? '시즈닝' : o.source === 'refill' ? '리필 · 한 번 쓴 통' : '쿠퍼리지'}, ${o.arriveMonth - s.month}개월 뒤)`).join(' · ')}</p>}
      {finishFor && filter === 'filled' && (() => {
        const from = s.inventory.casks.find((c) => c.id === finishFor);
        return from?.contents ? <FinishPanel from={from} onDone={() => setFinishFor(null)} /> : null;
      })()}
      {!list.length ? <Empty>{filter === 'filled' ? '숙성 중인 캐스크가 없습니다' : '빈 캐스크가 없습니다'}</Empty> : (
        <Table head={filter === 'filled' ? ['ID', '캐스크', '위치', '회차', '원액', '액량', '도수', '숙성', '주요 향', '지금 품질(샘플)', '표기', ''] : ['ID', '캐스크', '사용 횟수', '활성도', '재탄화', '']}>
          {list.map((c) => {
            const lot = c.contents;
            if (!lot) return (
              <tr key={c.id}>
                <Td>{c.id}</Td><Td>{CASKS[c.typeId].nameKo}{c.contaminationKnown && <> <Badge tone="bad">오염 — 재탄화 필요</Badge></>}</Td><Td right>{c.fills}회</Td>{vesselMaterial(c) !== 'wood' ? <><Td right>—</Td><Td right>—</Td><Td className="text-xs text-stone-500">옹기는 닳지 않는다 — 재탄화·중고 매각 없음</Td></> : <><Td right>{c.activityKnown === false ? '? (스팟 매입)' : c.activity.toFixed(2)}</Td><Td right>{c.recharCount}/{MAX_RECHAR}</Td>
                <Td className="flex gap-1"><Button small disabled={c.recharCount >= MAX_RECHAR || c.fills === 0} onClick={() => dispatch({ type: 'rechar', caskId: c.id })} title="활성도를 0.7까지 회복">재탄화 {won(RECHAR_COST)}</Button>
                  {/* 되돌릴 수 없는 버튼 (#240) — 통이 숙성고에서 사라진다 */}
                  <ConfirmButton small variant="ghost" disabled={c.fills === 0} armKey={`sellused-${c.id}@${s.month}`} armedLabel="한 번 더 누르면 매각" onConfirm={() => dispatch({ type: 'sellUsedCask', caskId: c.id })} title="럼·테킬라·수제 맥주 양조장에 매각"
                    preview={() => <>{c.id}({CASKS[c.typeId].nameKo}, {c.fills}회 사용)를 {won(usedCaskPrice(c))}에 판다 — 통이 숙성고에서 사라진다</>}>중고 매각 {won(usedCaskPrice(c))}</ConfirmButton></Td></>}
              </tr>
            );
            const rules = regionOf(s).whisky;
            const minM = whiskyMinMonths(rules);
            return (
              <tr key={c.id}>
                <Td>{c.id}</Td>
                <Td className="text-xs">{CASKS[c.typeId].nameKo}</Td>
                <Td className="text-xs">{(() => { const w = warehousesOf(s).find((x) => x.id === c.slot?.w); const cl = slotClimate(s, c, calendar(s).monthOfYear); return w ? `${w.type === 'dunnage' ? '더니지' : '랙'} ${c.slot!.tier + 1}/${w.tiers}단 · ${cl.tempC.toFixed(0)}°C ${Math.round(cl.humidity)}%` : '—'; })()}</Td>
                <Td right>{c.fills}필</Td>
                <Td className="max-w-56 truncate text-xs" >{lot.name}{lot.sourced && <> <Badge tone="info">매입</Badge></>}{c.owner && <> <Badge tone="info">고객 소유 · {c.owner.deliverMonth - s.month}개월 뒤 인도</Badge></>}{c.contaminationKnown && <> <Badge tone="bad">{c.contamination === 'tca' ? 'TCA 오염' : '곰팡이 오염'}</Badge></>}</Td>
                <Td right>{liters(lot.volumeL)}</Td>
                <Td right>{pct(lot.abv)}</Td>
                <Td right>{vesselMaterial(c) === 'wood' ? months(lot.oakMonths) : <>옹기 {months(lot.restMonths ?? 0)}{lot.oakMonths > 0 && <div className="text-xs text-stone-500">오크 {months(lot.oakMonths)}</div>}</>}</Td>
                <Td><Notes lot={lot} />{(() => { const f = finishOf(lot); if (!f) return null; const [lo, hi] = FINISH.recommendedMonths; const long = f.months > FINISH.longWarnMonths; return <div><Badge tone={f.months < lo ? 'warn' : long ? 'bad' : f.months > hi ? 'warn' : 'good'}>{finishLabel(f.typeId)} {months(f.months)}{f.months < lo ? ' — 아직 짧다' : long ? ' — 너무 길다' : f.months > hi ? ' — 권장보다 길다' : ''}</Badge></div>; })()}</Td>
                <Td right><span title="지금 품질 — 샘플 기록(가장 최근) 또는 형제 통 기록으로 아는 값. 12년이 되면 품질은 따로다(병입 탭 「12년 전망」). 참 품질은 병입 뒤에 드러난다(#167·#310)">{(() => { const k = known.get(c.id); return k ? <>{Math.round(k.estQuality)}<span className="text-xs text-stone-400">{k.from === 'sibling' ? ' (형제)' : ''}</span></> : <span className="text-stone-400">—</span>; })()}</span></Td>
                <Td>{lot.kind === 'soju' || lot.kind === 'gin' ? <Badge>{vesselMaterial(c) === 'onggi' ? '옹기 ' : ''}숙성 {lot.kind === 'soju' ? '소주' : '진'}</Badge> : vesselMaterial(c) !== 'wood' && lot.oakMonths < minM ? <Badge tone="warn">옹기 — 위스키 숙성(오크)에 안 들어감</Badge> : lot.oakMonths >= minM ? <Badge tone="good">{lot.kind === 'grain' ? '그레인 위스키 가능' : '위스키 가능'}{rules.premiumLabel && lot.oakMonths >= rules.premiumLabel.minMonths && !lot.sourced ? ` · ${rules.premiumLabel.name}` : ''}{lot.oakMonths < 36 ? ' (어린 위스키)' : ''}</Badge> : <Badge tone="warn">{minM - lot.oakMonths}개월 남음</Badge>}</Td>
                <Td className="flex gap-1">
                  {finishing && !c.owner && finishCount(lot) < FINISH.maxFinishes && <Button small variant={finishFor === c.id ? 'secondary' : 'ghost'} onClick={() => setFinishFor(finishFor === c.id ? null : c.id)} title="빈 버번·셰리 시즈닝 캐스크로 옮겨 마무리한다 — 손실 0.75%, 숙성 연수는 그대로">피니싱</Button>}
                  {canOwn && !c.owner && !lot.sourced && (lot.kind === 'malt' || lot.kind === 'grain') && <ConfirmButton small variant="ghost" armKey={`own-${c.id}@${s.month}`} armedLabel="한 번 더 누르면 판매" onConfirm={() => dispatch({ type: 'sellCaskOwnership', caskId: c.id })} title="개인 고객에게 선도 판매 — 지금 현금, 8년 숙성 시점에 인도"
                    preview={() => { const f = flagshipImpact(s, [c.id]); return <>{c.id}의 원액 {liters(lot.volumeL)}(숙성 {months(lot.oakMonths)})가 고객 소유가 된다 — 지금 현금을 받고, 인도 때까지 병입·판매에 쓸 수 없다{f.using ? <b className="block">⚠ 12년 플래그십 후보 통이다 — 남은 후보 {f.before} → {f.left}통</b> : null}</>; }}>오너십 판매</ConfirmButton>}
                  {!c.owner && (c.filledMonth === s.month && !c.samples && !c.sampleLog?.length
                    // 같은 달 통입 취소는 손실이 없어 한 번(MvpHome과 같은 조건)
                    ? <Button small variant="ghost" onClick={() => dispatch({ type: 'unfillCask', caskId: c.id })} title="통입 취소 — 원액을 탱크로 되돌리고 통은 넣기 전 그대로">통입 취소</Button>
                    // [원액 빼기] — 손실 0.75%·통은 한 번 쓴 통 (#226 → #240 공통 부품, MvpHome과 같은 미리보기)
                    : <ConfirmButton small variant="ghost" armKey={`unfill-${c.id}@${s.month}`} armedLabel="한 번 더 누르면 빼기" onConfirm={() => dispatch({ type: 'unfillCask', caskId: c.id })}
                        title="원액을 빼 탱크로 옮긴다 — 손실 0.75%, 숙성 개월은 원액에 남고 통은 한 번 쓴 통이 된다"
                        preview={() => { const f = flagshipImpact(s, [c.id]); return <>{c.id} 원액 {num(lot.volumeL * 0.9925)}L를 탱크로(손실 {num(lot.volumeL * 0.0075, 1)}L) · 숙성 {months(lot.oakMonths)}은 원액에 남지만 탱크에서는 숙성이 멈춘다 · 통은 한 번 쓴 통이 된다{f.using ? <b className="block">⚠ 12년 플래그십 후보 통 — 다시 통에 넣기 전까지 후보에서 빠진다(남은 후보 {f.before} → {f.left}통)</b> : null}</>; }}>원액 빼기</ConfirmButton>)}
                  {c.contaminationKnown && !c.owner && (
                    // 오염 통 폐기 (#240) — MvpHome과 같은 부품·미리보기
                    <ConfirmButton small variant="ghost" armKey={`dump-${c.id}@${s.month}`} armedLabel="한 번 더 누르면 폐기" onConfirm={() => dispatch({ type: 'dumpCask', caskId: c.id })}
                      preview={() => { const f = flagshipImpact(s, [c.id]); return <>{c.id}의 오염된 원액 {liters(lot.volumeL)}를 버린다(숙성 {months(lot.oakMonths)}){f.using ? <b className="block">⚠ 12년 플래그십 후보 통이다 — 남은 후보 {f.before} → {f.left}통</b> : null}</>; }}>폐기</ConfirmButton>
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
      {filter === 'filled' && list.length > 0 && <ResearchHint s={s} action="sellCaskOwnership" what="캐스크 오너십 판매(개인 고객 선도 판매)" />}
    </Card>
  );
}

/** 피니싱 (PRD §5.2, #158) — 옮길 빈 시즈닝 캐스크를 고른다. 종류별로 가장 활성도 높은 빈 통을 쓴다 */
function FinishPanel({ from, onDone }: { from: Cask; onDone: () => void }) {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const lot = from.contents!;
  const need = lot.volumeL * (1 - FINISH.lossShare);
  const options = (Object.keys(CASKS) as CaskTypeId[]).filter((k) => canFinishInto(k) && k !== from.typeId).map((k) => {
    const empties = s.inventory.casks.filter((c) => !c.contents && c.typeId === k && !c.contaminationKnown).sort((a, b) => b.seasoning - a.seasoning || b.activity - a.activity);
    return { k, best: empties[0], count: empties.length, fits: CASKS[k].sizeL >= need };
  });
  const [lo, hi] = FINISH.recommendedMonths;
  return (
    <div className="mb-3 grid gap-2 rounded-lg bg-stone-50 p-3 text-sm dark:bg-stone-800/50">
      <div><b>{from.id} 피니싱</b> — {lot.name} · {liters(lot.volumeL)} · 숙성 {months(lot.oakMonths)}</div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          // 피니싱은 한 번만·손실 0.75% — 되돌릴 수 없다 (#240)
          <ConfirmButton key={o.k} small disabled={!o.best || !o.fits} armKey={`finish-${from.id}-${o.k}@${s.month}`} armedLabel="한 번 더 누르면 옮긴다"
            title={!o.fits ? `원액 ${Math.round(need)}L가 들어가지 않는다` : !o.best ? '빈 통이 없다 — 위에서 구매' : `시즈닝 ${o.best.seasoning.toFixed(2)} · 활성도 ${o.best.activity.toFixed(2)} (${o.best.fills}필)`}
            onConfirm={() => { if (o.best && dispatch({ type: 'transferCask', fromCaskId: from.id, toCaskId: o.best.id })) onDone(); }}
            preview={() => <>{from.id}의 원액 {liters(lot.volumeL)}를 {o.best?.id ?? '빈 통'}({CASKS[o.k].nameKo})로 옮긴다 — 손실 {num(lot.volumeL * FINISH.lossShare, 1)}L, 피니싱은 한 번만 할 수 있고 되돌릴 수 없다. 숙성 연수는 그대로</>}>
            {finishLabel(o.k)} — {CASKS[o.k].nameKo} (빈 통 {o.count}){!o.fits ? ' · 용량 부족' : ''}
          </ConfirmButton>
        ))}
        <Button small variant="ghost" onClick={onDone}>닫기</Button>
      </div>
      <p className="text-xs text-stone-500">시즈닝 향은 처음 몇 달에 빠르게 옮겨 오고 점점 느려진다. 권장 {lo}~{hi}개월({lo}개월부터 피니시 표기 효과) — {FINISH.longWarnMonths}개월을 넘기면 시즈닝 향이 원래 성격을 덮어 품질이 내려간다. 숙성 연수는 처음 통입한 날부터 그대로 센다. 옮길 때 원액 {(FINISH.lossShare * 100).toFixed(2)}%를 잃는다. 피니싱은 한 번만(더블 캐스크는 다음 단계).</p>
    </div>
  );
}

function Broker() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  return (
    <Card title="원액 브로커 — 숙성 몰트 캐스크 매입 (자체 원액이 숙성되는 동안 블렌딩·병입용)">
      {!s.b2b.brokerOffers.length ? <Empty>매물이 없습니다</Empty> : (
        <Table head={['매물', '액량', '도수', '주요 향', '품질(위스키 기준)', 'LPA당', '가격', '']}>
          {s.b2b.brokerOffers.map((o) => {
            const lot = o.cask.contents!;
            const lpa = lot.volumeL * lot.abv;
            return (
              <tr key={o.id}>
                <Td className="text-xs">{o.description}</Td>
                <Td right>{liters(lot.volumeL)}</Td>
                <Td right>{pct(lot.abv)}</Td>
                <Td><Notes lot={lot} /></Td>
                <Td right>{evaluate(lot.flavor, 'whisky').quality}</Td>
                <Td right>{won(o.price / lpa)}</Td>
                <Td right>{won(o.price)}</Td>
                <Td><Button small disabled={s.finance.cash < o.price} onClick={() => dispatch({ type: 'buyBrokerCask', offerId: o.id })}>매입</Button></Td>
              </tr>
            );
          })}
        </Table>
      )}
      <p className="mt-2 text-xs text-stone-500">매입 원액 비중이 높은 제품은 매니아 선호가 다소 낮아집니다. 매물은 매달 바뀝니다.</p>
    </Card>
  );
}
