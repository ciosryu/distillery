// [결정 #437 ①] 재고 보충 「자동으로 골라 담기」 — 조건을 고르면 통 · L을 병입 칸에 담는다. 병입은 사람이 지금 「병입」으로 누른다(새 행동 없음 · 화면만)
// [결정 #437 ②] 「이 조건으로 자동 납품」 — 같은 조건(숙성 범위 · 품질 하한 · 향미 방향)을 제품에 기억시켜 자동 납품이 매달 같은 방식으로 채운다(`setAutoRestock`의 `source.flavor`)
import { useState } from 'react';
import type { Product } from '../../sim';
import { CASK_FAMILY_LABEL } from '../../sim/agedCombos';
import { autoRestockFlavor, autoRestockFlavorChoices, autoRestockRangeSelectable, restockFlavorLabel, whiskyRange } from '../../sim/economics';
import { productFamilyShares, restockAutoPick, restockFamilyNote, restockLabelMonths, restockPickDefaultBottles, restockPickFamilies, type RestockFlavor, type RestockPickResult } from '../../sim/restockAutoPick';
import { useGame } from '../../store/game';
import { num } from '../format';
import { Button, NumberField } from '../kit';

const METHOD: Record<RestockPickResult['method'], string> = {
  flavor: '블렌더가 이 제품의 병입 때 추정 향미에 가깝게 비율을 정했다(샘플 기록 기준 어림)',
  mix: '이 제품의 섞은 비율(통 구성 · 레시피 기록)대로 어린 통부터 담았다',
  youngest: '어린 통부터 담았다(이 제품의 추정 향미 기록이 없다)',
};

/** [P-PROD-78] 고른 계열이 이 제품 통 구성 기록의 20% 미만이면 결과 줄 앞에 붙는 알림 */
function familyNoteText(p: Product, flavor: RestockFlavor) {
  if (flavor.kind !== 'family') return null;
  const n = restockFamilyNote(p, flavor.family);
  if (!n) return null;
  return <b className="text-amber-700 dark:text-amber-400">이 제품의 통 구성은 {n.top.label} {Math.round(n.top.share * 100)}% — {CASK_FAMILY_LABEL[flavor.family]}로 채우면 이번 병들의 맛이 지금 제품과 달라질 수 있다(재고와 병 수 가중으로 섞인다). </b>;
}

export function RestockAutoPick({ p, onPick }: { p: Product; onPick: (picked: Record<string, number>) => void }) {
  const s = useGame((g) => g.state);
  const dispatch = useGame((g) => g.dispatch);
  const label = restockLabelMonths(s, p);
  // [결정 #437 ②] 자동 납품에 기억된 조건이 있으면 그 값에서 시작한다(손으로 담아 보는 것 = 자동 납품이 담는 것). 없으면 지금처럼 표기 연수 · 조건 없음 · 지금 맛 유지
  const saved = whiskyRange(s, p);
  const savedFlavor = autoRestockFlavor(s, p);
  const [open, setOpen] = useState(false);
  const [minY, setMinY] = useState(saved ? saved.months / 12 : label / 12);
  const [maxY, setMaxY] = useState(saved?.maxMonths != null ? saved.maxMonths / 12 : 0); // 0 = 상한 없음
  const [minQ, setMinQ] = useState(saved?.minKnownQuality ?? 0); // 0 = 품질 조건 없음
  const [flavorKey, setFlavorKey] = useState<string>(savedFlavor?.kind === 'family' ? savedFlavor.family : 'keep');
  const [bottles, setBottles] = useState(() => restockPickDefaultBottles(s, p));
  const [last, setLast] = useState<(RestockPickResult & { flavor: RestockFlavor }) | null>(null);
  const minMonths = Math.round(minY * 12);
  const maxMonths = maxY > 0 ? Math.round(maxY * 12) : undefined;
  const families = restockPickFamilies(s, p, { minMonths, maxMonths });
  // [P-PROD-78] 계열마다 이 제품 통 구성 기록 몫(공개) — 선택지 옆에 보이고, 20% 미만 계열로 채우면 결과 줄에 알린다(막지 않는다)
  const shares = productFamilyShares(p);
  const flavor: RestockFlavor = flavorKey === 'keep' || !families.some((f) => f.family === flavorKey) ? { kind: 'keep' } : { kind: 'family', family: flavorKey as Extract<RestockFlavor, { kind: 'family' }>['family'] };
  const yr = (m: number) => (m % 12 ? `${num(m / 12, 1)}년` : `${m / 12}년`);
  const pick = () => {
    const r = restockAutoPick(s, p, { minMonths, maxMonths, minKnownQuality: minQ > 0 ? minQ : undefined, flavor, bottles });
    setLast({ ...r, flavor });
    if (r.components.length) onPick(Object.fromEntries(r.components.map((x) => [`cask:${x.caskId}`, x.liters])));
  };
  // [결정 #437 ②] 이 칸의 조건을 그대로 자동 납품에 — 꺼져 있으면 3개월분으로 켠다. 판매 탭에서 고른 통 종류 조건은 이 칸에 없으므로 지워진다(보이는 조건 = 기억되는 조건)
  const autoOk = autoRestockRangeSelectable(s, p);
  const hadTypes = !!saved?.caskTypes?.length;
  const applyAuto = () => dispatch({ type: 'setAutoRestock', productId: p.id, months: p.autoRestock ?? 3,
    source: { vessel: 'oak', months: minMonths, ...(maxMonths != null ? { maxMonths } : {}), ...(minQ > 0 ? { minKnownQuality: minQ } : {}), flavor } });
  const clearFlavor = () => dispatch({ type: 'setAutoRestock', productId: p.id, months: p.autoRestock ?? 3, source: autoRestockFlavorChoices(s, p)[0]?.source ?? null });
  const heldText = (r: RestockPickResult) => [
    r.held.reserve ? `보호 · 플래그십 예비 ${r.held.reserve}통` : '',
    r.held.policy ? `띠 정책 ${r.held.policy}통` : '',
    r.held.lowQuality ? `품질 하한 미달 ${r.held.lowQuality}통` : '',
    r.held.noRead ? `샘플 기록 없음 ${r.held.noRead}통` : '',
    r.held.family ? `다른 계열 ${r.held.family}통` : '',
  ].filter(Boolean).join(' · ');

  return (
    <div className="rounded-md border border-stone-200 p-2 text-xs dark:border-stone-700">
      <button type="button" className="text-left font-medium text-amber-800 dark:text-amber-300" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? '▾' : '▸'} 자동으로 골라 담기 — 숙성 · 품질 · 향미 방향을 고르면 쓸 통과 양을 아래 병입 칸에 담는다
      </button>
      {open && (
        <div className="mt-2 grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <NumberField label="숙성 최저(년)" value={minY} min={0} max={30} step={1} width="w-16" onCommit={setMinY} />
            <NumberField label="상한(년 · 0 = 없음)" value={maxY} min={0} max={30} step={1} width="w-16" onCommit={setMaxY} />
            <NumberField label="품질 하한(0 = 없음)" value={minQ} min={0} max={100} step={1} width="w-16" onCommit={setMinQ} />
            <NumberField label="병 수" value={bottles} min={10} max={20000} step={10} width="w-20" onCommit={setBottles} />
          </div>
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="향미 방향">
            <span className="text-stone-600 dark:text-stone-300">향미 방향</span>
            <label className="inline-flex items-center gap-1"><input type="radio" name={`rap-${p.id}`} className="accent-amber-700" checked={flavor.kind === 'keep'} onChange={() => setFlavorKey('keep')} />지금 제품 맛과 가장 비슷하게</label>
            {families.map((f) => (
              <label key={f.family} className="inline-flex items-center gap-1"><input type="radio" name={`rap-${p.id}`} className="accent-amber-700" checked={flavor.kind === 'family' && flavor.family === f.family} onChange={() => setFlavorKey(f.family)} />{f.label}만({f.casks}통{shares ? ` · 이 제품 기록 ${Math.round((shares.get(f.family) ?? 0) * 100)}%` : ''})</label>
            ))}
            {p.finish && <span className="text-stone-500">피니시 제품 — 같은 피니시 통만 보충된다(계열은 고르지 않는다)</span>}
          </div>
          {minMonths < label && <p className="text-amber-700 dark:text-amber-400">숙성 최저 {yr(minMonths)}가 표기({yr(label)})보다 짧다 — 더 어린 통이 담기면 보충할 때 제품 표기가 내려간다</p>}
          <p className="text-stone-500">보호 태그 · 플래그십 예비(12년 후보) · 판매 탭 띠 정책 · 같은 레시피는 자동 납품과 같이 지킨다. 품질 하한은 샘플 기록의 아는 품질 — 기록 없는 통은 쓰지 않는다. 계열을 골라도 그 안에서는 지금 제품 맛에 가깝게 섞는다.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button small variant="primary" onClick={pick}>자동으로 골라 담기</Button>
            {last && (last.error
              ? <span className="text-red-700 dark:text-red-400">{last.error}{heldText(last) ? ` — 뺀 통: ${heldText(last)}` : ''}</span>
              : <span className="text-stone-600 dark:text-stone-300">{familyNoteText(p, last.flavor)}{last.components.length}통 · 약 {num(last.bottles)}병{last.bottles < bottles * 0.97 ? `(원한 ${num(bottles)}병보다 적다 — 조건에 맞는 통이 모자란다)` : ''} 담음 — {METHOD[last.method]}{heldText(last) ? ` · 뺀 통: ${heldText(last)}` : ''}. 아래 미리보기를 보고 「병입」을 누른다</span>)}
          </div>
          {autoOk && (
            <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-2 dark:border-stone-700">
              <span className="text-stone-600 dark:text-stone-300">자동 납품: {p.autoRestock ? <>켜짐({p.autoRestock}개월분) · 섞는 법 <b>{savedFlavor ? restockFlavorLabel(savedFlavor) : '어린 통부터'}</b></> : '꺼짐'}</span>
              <Button small onClick={applyAuto} title="위 조건(숙성 최저 · 상한 · 품질 하한 · 향미 방향)을 이 제품의 자동 납품에 기억시킨다. 매달 판매 직전에 재고가 모자라면 「자동으로 골라 담기」와 같은 방식으로 통을 골라 채운다 — 병 수는 자동 납품 목표(판매 속도 × 개월분)를 따른다. 샘플 기록이 있는 통이 없는 달은 어린 통부터 채운다(멈추지 않는다)">{p.autoRestock ? '이 조건으로 자동 납품 바꾸기' : '이 조건으로 자동 납품 켜기(3개월분)'}</Button>
              {savedFlavor && <Button small variant="secondary" onClick={clearFlavor} title="향미 방향만 지운다 — 숙성 범위 · 품질 하한은 그대로, 다시 어린 통부터 채운다">어린 통부터로 되돌리기</Button>}
              <span className="basis-full text-stone-500">자동 납품도 보호 태그 · 플래그십 예비 · 띠 정책을 지킨다. 그 계열에 쓸 통이 없는 달은 다른 계열로 대신하지 않고 못 채운다(결산 메모가 까닭을 말한다). 블렌더는 샘플 기록(오차가 있다)으로 맞추므로 기록이 거칠면 맛이 어긋날 수 있다.{hadTypes ? ' 판매 탭에서 고른 「통 종류」 조건은 이 버튼을 누르면 지워진다(향미 방향의 계열이 그 자리를 맡는다).' : ''}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
