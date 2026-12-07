// 자동 통입 설정 (#239, 5차 MVP 플레이테스트 2026-11-10 — 파트 PROD) — 증류소 탭 "탱크 원액 → 빈 통에 통입" 칸과 숙성고 탭에 끼워 쓴다.
// 자동 납품(#206)·자동 샘플(#207)과 같은 한 줄: 켬/끔, 간격, 대상 원액, 빈 통 순서, 통입 도수 + 지금 넣으면 몇 통인지 미리 보기
import { AUTO_FILL, autoFillDue, autoFillPreview, EMPTY_ACTIVITY_FACTOR, type AutoFillSettings } from '../../sim';
import { autoFillCasks, autoFillPick, onggiAutoFillOn, onggiTankReserve, pickTypesLabel, SOJU_WOOD, sojuWoodPick } from '../../sim/autoFill';
import { CASKS } from '../../sim/content/catalog';
import { vesselMaterial } from '../../sim/maturation';
import type { AutoFillCaskPick, CaskTypeId } from '../../sim/types';
import { rulesVersionOf } from '../../sim/rules';
import { caskRunway } from '../../sim/economics';
import { useGame } from '../../store/game';
import { liters } from '../format';
import { Button } from '../kit';

/** 자동 통입 줄의 화면 앵커 — 할 일 "통입 대기"가 이 줄로 바로 데려올 때 쓴다(ARCH alerts.ts target.anchor). 증류소 탭·숙성고 탭은 동시에 그려지지 않는다 */
export const AUTOFILL_ANCHOR = 'autofill-row';
/** 「소주 → 나무 통」 안내를 띄우는 남는 탱크 소주 양(L) — 나무 통 한 개 `[잠정]` */
const SOJU_WOOD_HINT_L = 200;

export function AutoFillRow() {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const cfg = s.inventory.autoFill;
  const on = !!cfg;
  const set = (patch: Partial<AutoFillSettings>) => dispatch({ type: 'setAutoFill', settings: { ...(cfg ?? {}), ...patch } });
  const sel = 'rounded border border-stone-300 bg-white px-1 py-0.5 text-xs dark:border-stone-700 dark:bg-stone-800';
  const every = cfg?.everyMonths ?? 1;
  // [결정 #425] 원액 고르기는 몰트 · 그레인 몫만 — 소주 → 옹기는 따로 켠다(v16)
  const wk = (cfg?.kinds ?? []).filter((k): k is 'malt' | 'grain' => k === 'malt' || k === 'grain');
  const kinds: readonly ('malt' | 'grain')[] = !cfg?.kinds?.length ? ['malt', 'grain'] : wk;
  const v16 = rulesVersionOf(s) !== 'legacy-v15';
  const sojuOn = onggiAutoFillOn(s, cfg ?? null);
  const setKinds = (whisky: readonly ('malt' | 'grain')[], soju: boolean) =>
    set({ kinds: soju ? [...whisky, 'soju'] : whisky.length === 1 ? [...whisky] : undefined });
  // [결정 #462 R3] 원액별 통 고르기 — 가진 나무 통 종류(찬 통 포함) + 이미 고른 종류를 고를 수 있다. 화면은 접어 둔다(고른 것이 있으면 요약이 보인다)
  const woodTypes = [...new Set<CaskTypeId>([
    ...s.inventory.casks.filter((c) => vesselMaterial(c) === 'wood').map((c) => c.typeId),
    ...(['malt', 'grain', 'soju'] as const).flatMap((k) => cfg?.casksFor?.[k]?.types ?? []),
  ])].sort((a, b) => (CASKS[a]?.nameKo ?? a).localeCompare(CASKS[b]?.nameKo ?? b, 'ko'));
  const setPick = (kind: 'malt' | 'grain' | 'soju', patch: Partial<AutoFillCaskPick>) =>
    set({ casksFor: { ...(cfg?.casksFor ?? {}), [kind]: { ...(cfg?.casksFor?.[kind] ?? {}), ...patch } } });
  const pickSummary = (kind: 'malt' | 'grain') => {
    const p = autoFillPick(s, cfg ?? {}, kind);
    return p ? `${pickTypesLabel(p.types)}${p.prefer ? ` · ${p.prefer === 'used' ? '재사용 통 먼저' : '새 통 먼저'}` : ''}` : '아무 통';
  };
  // [결정 #470 R8] 「소주 → 나무 통」 — 켜야 동작(`casksFor.soju` 키). 켜고 끄기 · 한 번에 n통은 윗줄, 통 종류 · 순서는 「원액별 통」 안
  const sw = v16 ? sojuWoodPick(s, cfg ?? null) : null;
  const setSojuWood = (onNow: boolean) => {
    const { soju: _drop, ...rest } = cfg?.casksFor ?? {};
    set({ casksFor: onNow ? { ...rest, soju: { maxCasks: SOJU_WOOD.defaultMaxCasks } } : Object.keys(rest).length ? rest : undefined });
  };
  const emptyJars = v16 ? autoFillCasks(s, cfg ?? {}, 'onggi').length : 0;
  const tankSojuL = s.inventory.lots.filter((l) => l.kind === 'soju' && !l.sourced).reduce((t, l) => t + l.volumeL, 0);
  // [결정 #470 R8] 스위치는 기본 꺼짐이다 — 나무 통에 소주를 넣어 온 사람에게만, 탱크 소주가 제품 몫 밖으로 한 통(200L) 넘게 남으면 한 줄로 알린다(12차 판: 탱크 소주 3,091L · 손 통입 10통)
  const sojuFreeL = v16 && !sw ? tankSojuL - [...onggiTankReserve(s, s.inventory.lots).values()].reduce((t, x) => t + x, 0) : 0;
  const sojuWoodHint = sojuFreeL >= SOJU_WOOD_HINT_L && s.inventory.casks.some((c) => c.contents?.kind === 'soju' && vesselMaterial(c) === 'wood') && s.inventory.casks.some((c) => !c.contents && vesselMaterial(c) === 'wood');
  const entry = cfg?.entryAbv ?? AUTO_FILL.defaultEntryAbv;
  const pv = autoFillPreview(s, cfg ?? {});
  const nextIn = on ? (every - (s.month % every)) % every : 0;
  // 빈 통이 떨어지는 때 (A4) — 자동 통입을 켜도 통은 저절로 사지 않는다. 몇 달 치가 남았는지 설정 줄에서 늘 보인다
  const rw = caskRunway(s);
  // 7차 판 오너 답(2026-11-20): 자동 통입을 "어딨는지 못찾았다" — 스위치가 회색 작은 [끔] 버튼이라 상태 표시로 읽혔다.
  // 꺼져 있고 탱크 몰트·그레인이 기다리면 줄을 노랗게 하고, 버튼은 할 일(켜기/끄기)을 말한다
  const waitingL = s.inventory.lots.filter((l) => (l.kind === 'malt' || l.kind === 'grain') && !l.sourced).reduce((t, l) => t + l.volumeL, 0);
  const nudge = !on && waitingL >= 50;
  return (
    <div id={AUTOFILL_ANCHOR} className={`mb-2 scroll-mt-28 rounded-md border px-3 py-2 text-xs ${nudge ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40' : 'border-stone-200 bg-stone-50 dark:border-stone-700 dark:bg-stone-800/50'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="font-medium text-stone-700 dark:text-stone-200">자동 통입</span>
        <span className={on ? 'font-medium text-emerald-700 dark:text-emerald-400' : 'text-stone-500'}>{on ? '켜짐' : '꺼짐'}</span>
        <Button small variant={on ? 'secondary' : 'primary'} onClick={() => dispatch({ type: 'setAutoFill', settings: on ? null : {} })} title="켜 두면 정한 달마다, 진행을 누를 때 탱크의 자사 몰트·그레인을 빈 나무 통에 넣는다(수동 통입과 같은 처리, 현금은 들지 않는다)">{on ? '끄기' : '자동 통입 켜기'}</Button>
        {on && (
          <>
            <label className="inline-flex items-center gap-1">간격
              <select className={sel} aria-label="자동 통입 간격" value={every} onChange={(e) => set({ everyMonths: Number(e.target.value) })}>
                {AUTO_FILL.everyMonths.map((m) => <option key={m} value={m}>{m === 1 ? '매달' : `${m}개월마다`}</option>)}
              </select>
            </label>
            <label className="inline-flex items-center gap-1">원액
              <select className={sel} aria-label="자동 통입 원액" value={kinds.length === 2 ? 'both' : kinds.length === 0 ? 'none' : kinds[0]} onChange={(e) => setKinds(e.target.value === 'both' ? ['malt', 'grain'] : e.target.value === 'none' ? [] : [e.target.value as 'malt' | 'grain'], sojuOn)}>
                <option value="both">몰트·그레인</option>
                <option value="malt">몰트만</option>
                <option value="grain">그레인만</option>
                {sojuOn && <option value="none">넣지 않음(소주만)</option>}
              </select>
            </label>
            {v16 && (
              <label className="inline-flex items-center gap-1" title="[결정 #425] 켜면 진행할 때 탱크의 자사 소주를 빈 옹기에 넣는다(옹기에만 — 나무 통은 옆의 「소주 → 나무 통」을 따로 켠다). 탱크 소주로 파는 제품(옹기 · 오크 표기 없는 소주)의 자동 납품 목표 개월분(꺼져 있으면 2개월분)은 탱크에 남긴다">
                <input type="checkbox" checked={sojuOn} onChange={(e) => setKinds(kinds.length ? kinds : ['malt', 'grain'], e.target.checked)} aria-label="소주 → 옹기 자동 통입" />
                소주 → 옹기
              </label>
            )}
            {v16 && (
              <label className="inline-flex items-center gap-1" title="[결정 #470] 켜면 진행할 때 탱크의 자사 소주를 빈 나무 통에 넣는다(오크 소주). 몰트 · 그레인이 통을 먼저 잡고, 남은 빈 나무 통에 오래된 소주부터, 꽉 차는 통만, 한 번에 정한 통 수까지 넣는다. 탱크 소주로 파는 제품의 몫(자동 납품 목표 개월분 · 꺼져 있으면 2개월분)은 탱크에 남긴다. 「소주 → 옹기」와 같이 켜면 옹기에 먼저 넣는다. 쓸 통 종류 · 순서는 아래 「원액별 통」에서 고른다">
                <input type="checkbox" checked={!!sw} onChange={(e) => setSojuWood(e.target.checked)} aria-label="소주 → 나무 통 자동 통입" />
                소주 → 나무 통
                {sw && (
                  <select className={sel} aria-label="소주 → 나무 통 한 번에 채울 통 수" value={sw.maxCasks} onChange={(e) => setPick('soju', { maxCasks: Number(e.target.value) })}>
                    {[...new Set<number>([...SOJU_WOOD.maxCasksChoices, sw.maxCasks])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>한 번에 {n}통까지</option>)}
                  </select>
                )}
              </label>
            )}
            <label className="inline-flex items-center gap-1" title={`빈 나무 통 중 어느 쪽부터 쓸지 — 새 통은 추출이 강하고, 재사용 통은 순하다(같은 순서 안에서는 활성도 높은 통부터). 통은 비울 때마다 활성도가 ×${EMPTY_ACTIVITY_FACTOR}이 된다 — 3년 위스키는 새 통이 빨리 익고, 12년처럼 오래 둘 원액은 재사용 통이 오크·탄닌을 위스키 상한(45) 근처로 둔다(12년 품질 감점이 훨씬 작다)`}>빈 통
              <select className={sel} aria-label="자동 통입 빈 통 순서" value={cfg?.prefer ?? 'new'} onChange={(e) => set({ prefer: e.target.value as 'new' | 'used' })}>
                <option value="new">새 통 먼저</option>
                <option value="used">재사용 통 먼저 (오래 숙성용)</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1" title="원액 도수가 이보다 낮으면 원액 그대로 넣는다">통입 도수
              <select className={sel} aria-label="자동 통입 도수" value={entry} onChange={(e) => set({ entryAbv: Number(e.target.value) })}>
                {[0.6, 0.625, 0.635, 0.65, 0.7].map((v) => <option key={v} value={v}>{(v * 100).toFixed(1)}%</option>)}
              </select>
            </label>
          </>
        )}
      </div>
      {on && v16 && (kinds.length > 0 || !!sw) && woodTypes.length > 0 && (
        <details className="mt-1 text-stone-600 dark:text-stone-400">
          <summary className="cursor-pointer select-none" title="원액마다 쓸 나무 통 종류와 빈 통 순서를 한 번 정해 두면 자동 통입이 그대로 채운다. 고르지 않은 원액은 아무 빈 나무 통에 위 순서대로 넣는다. 통 종류를 고른 원액이 그 통을 먼저 잡는다">
            원액별 통 — {[...kinds.map((k) => `${k === 'malt' ? '몰트' : '그레인'}: ${pickSummary(k)}`), ...(sw ? [`소주: ${pickTypesLabel(sw.types ?? undefined)}${cfg?.casksFor?.soju?.prefer ? ` · ${sw.prefer === 'used' ? '재사용 통 먼저' : '새 통 먼저'}` : ''}`] : [])].join(' / ')}
          </summary>
          <div className="mt-1 space-y-1">
            {[...kinds, ...(sw ? (['soju'] as const) : [])].map((k) => {
              const p = cfg?.casksFor?.[k];
              const chosen = new Set<CaskTypeId>(p?.types ?? []);
              const name = k === 'malt' ? '몰트' : k === 'grain' ? '그레인' : '소주';
              return (
                <div key={k} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium text-stone-700 dark:text-stone-200">{name}</span>
                  {woodTypes.map((t) => (
                    <label key={t} className="inline-flex items-center gap-1">
                      <input type="checkbox" checked={chosen.has(t)} aria-label={`자동 통입 ${name} 통 종류 ${CASKS[t]?.nameKo ?? t}`}
                        onChange={(e) => setPick(k, { types: woodTypes.filter((x) => (x === t ? e.target.checked : chosen.has(x))) })} />
                      {CASKS[t]?.nameKo ?? t}
                    </label>
                  ))}
                  <select className={sel} aria-label={`자동 통입 ${name} 빈 통 순서`} value={p?.prefer ?? ''} onChange={(e) => setPick(k, { prefer: (e.target.value || undefined) as AutoFillCaskPick['prefer'] })}>
                    <option value="">순서: 위 설정대로</option>
                    <option value="new">새 통 먼저</option>
                    <option value="used">재사용 통 먼저</option>
                  </select>
                  {chosen.size === 0 && <span className="text-stone-500">(고르지 않으면 아무 통)</span>}
                </div>
              );
            })}
          </div>
        </details>
      )}
      <div className="mt-1 text-stone-600 dark:text-stone-400">
        {!on ? (nudge ? <>탱크 몰트·그레인 <b>{liters(waitingL)}</b>가 통입을 기다린다 — [자동 통입 켜기]를 누르면 진행할 때 꽉 차는 통만큼 알아서 넣는다(끝자리는 탱크에 두고 다음 통입 때 합친다). 아래에서 직접 넣어도 된다.</> : '꺼져 있다 — 아래에서 직접 통입한다. 켜면 진행할 때 탱크 몰트·그레인을 빈 통에 자동으로 넣는다.')
          : pv.tankL < 1 ? `탱크에 넣을 원액이 없다 — ${nextIn === 0 && autoFillDue(s, cfg!) ? '이번' : `${nextIn}개월 뒤`} 진행 때 다시 본다.`
            : <>{nextIn === 0 && autoFillDue(s, cfg!) ? '이번 진행 때' : `${nextIn}개월 뒤 진행 때`} 넣는다: 탱크 {liters(pv.tankL)} → 빈 통 <b>{pv.casks}통</b>{pv.heldL >= 1 ? <span className="text-stone-500"> · 꽉 차지 않는 끝자리 {liters(pv.heldL)}는 탱크에 두고 다음 통입 때 합친다</span> : null}{pv.leftL - (pv.pickLeftL ?? 0) >= 1 ? <span className="text-amber-700 dark:text-amber-400"> · 빈 통이 모자라 {liters(pv.leftL - (pv.pickLeftL ?? 0))} 남는다 — 통을 사세요</span> : ''}{(pv.pickLeftL ?? 0) >= 1 ? <span className="text-amber-700 dark:text-amber-400"> · 고른 통 종류의 빈 통이 없어 {liters(pv.pickLeftL!)} 남는다(다른 빈 나무 통은 있다 — 「원액별 통」)</span> : ''}</>}
      </div>
      {sojuOn && pv.onggi && (
        <div className="mt-1 text-stone-600 dark:text-stone-400">
          소주 → 옹기: 탱크 소주 {liters(pv.onggi.tankL)}{pv.onggi.reservedL >= 1 ? ` 중 탱크 소주 제품 몫 ${liters(pv.onggi.reservedL)}는 남기고` : ''} → 이번에 채울 옹기 <b>{pv.onggi.casks}개</b>(빈 옹기 {pv.onggi.emptyJars}개 중){pv.onggi.leftL >= 1 ? <span className="text-amber-700 dark:text-amber-400"> · 빈 옹기가 모자라 {liters(pv.onggi.leftL)} 남는다</span> : ''}
          {/* [P10-4] 빈 옹기가 있는데 0개 — 까닭을 말한다(10차 판 61 ~ 64개월: 탱크 소주가 모두 탱크 제품 몫이라 옹기가 비어도 결산에 아무 말이 없었다). 화면 전용 */}
          {pv.onggi.casks === 0 && pv.onggi.emptyJars > 0 && (
            <div className="text-amber-700 dark:text-amber-400">
              {pv.onggi.tankL < 1
                ? '→ 탱크에 소주가 없어 이번에 옹기에 넣지 못한다 — 소주 생산 지시를 확인한다'
                : '→ 탱크 소주가 모두 탱크 소주 제품 몫이라 이번에 옹기에 넣지 못한다 — 소주 지시를 늘리면 남는 몫이 옹기로 간다'}
            </div>
          )}
        </div>
      )}
      {sw && pv.sojuWood && (
        <div className="mt-1 text-stone-600 dark:text-stone-400">
          소주 → 나무 통: 탱크 소주 {liters(pv.sojuWood.tankL)}{pv.sojuWood.reservedL >= 1 ? ` 중 탱크 소주 제품 몫 ${liters(pv.sojuWood.reservedL)}는 남기고` : ''} → 빈 나무 통 <b>{pv.sojuWood.casks}개</b>
          <span className="text-stone-500"> (한 번에 {pv.sojuWood.maxCasks}통까지 · 몰트 · 그레인이 통을 먼저 잡는다)</span>
          {pv.sojuWood.casks === 0 && (
            <div className="text-amber-700 dark:text-amber-400">
              {pv.sojuWood.tankL < 1
                ? '→ 탱크에 소주가 없어 이번에 나무 통에 넣지 못한다 — 소주 생산 지시를 확인한다'
                : pv.sojuWood.tankL - pv.sojuWood.reservedL < 1
                  ? '→ 탱크 소주가 모두 탱크 소주 제품 몫이라 이번에 나무 통에 넣지 못한다 — 소주 지시를 늘리면 남는 몫이 나무 통으로 간다'
                  : '→ 이번에는 넣지 못한다 — 몰트 · 그레인이 쓰고 남은 빈 나무 통(고른 종류)이 없거나, 남는 소주가 한 통을 꽉 채우지 못한다(탱크에 두고 다음 통입 때 합친다)'}
            </div>
          )}
        </div>
      )}
      {v16 && !sojuOn && emptyJars > 0 && tankSojuL >= 1 && (
        <div className="mt-1 text-amber-700 dark:text-amber-400">빈 옹기 {emptyJars}개가 놀고 있다 — {on ? '「소주 → 옹기」를 켜면' : '자동 통입을 켜고 「소주 → 옹기」를 고르면'} 진행할 때 탱크 소주를 옹기에 넣는다(탱크 소주 제품 몫은 남긴다)</div>
      )}
      {sojuWoodHint && (
        <div className="mt-1 text-stone-600 dark:text-stone-400">탱크 소주 {liters(sojuFreeL)}가 제품 몫 밖에 남아 있다 — {on ? '「소주 → 나무 통」을 켜면' : '자동 통입을 켜고 「소주 → 나무 통」을 고르면'} 진행할 때 빈 나무 통에 넣는다(한 번에 {SOJU_WOOD.defaultMaxCasks}통부터 · 몰트 · 그레인이 통을 먼저 잡는다)</div>
      )}
      {rw && rw.casksPerMonth > 0 && (
        <div className={`mt-1 ${rw.months <= rw.leadMonths + 1 ? 'font-medium text-rose-700 dark:text-rose-400' : 'text-stone-600 dark:text-stone-400'}`}>
          빈 나무 통 {rw.empty}개{rw.onOrder ? ` + 도착 예정 ${rw.onOrder}개` : ''} · 지금 생산이면 매달 약 {rw.casksPerMonth.toFixed(1)}개가 든다{rw.sojuWoodPerMonth != null && rw.sojuWoodPerMonth >= 0.05 ? ` + 소주 → 나무 통 약 ${rw.sojuWoodPerMonth.toFixed(1)}개` : ''} →{' '}
          {rw.months === 0 ? (rw.empty + rw.onOrder < rw.tankCasks ? '이미 모자란다' : '한 달 안에 떨어진다') : Number.isFinite(rw.months) ? `약 ${rw.months}개월 뒤 떨어진다` : '모자라지 않는다'}
          {rw.months <= rw.leadMonths + 1 && ` — 쿠퍼리지 주문은 ${rw.leadMonths}개월 뒤에 온다(통은 저절로 사지 않는다). 아래 숙성고 공간에서 주문하세요`}
        </div>
      )}
    </div>
  );
}
