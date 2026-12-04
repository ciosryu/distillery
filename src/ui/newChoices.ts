// [결정 #416] 새 시설 · 새 선택을 첫 화면 맨 위에 — 무엇이 "새로 열렸나"를 고르는 순수 함수(화면은 NewChoicesBanner.tsx).
// 오너(9차 판 뒤): "못봤다. VIP라운지나 어떤 시설을 지을수있게 되거나 새로운 선택이 가능하면 첫화면 가장 위에 강조표시되도록 해줘".
// 9차 판: 새 시설 띠는 페이지 맨 아래 접힌 설비 칸 머리(y ≈ 5,940), 운영 모드는 머리글의 12px 회색 체크박스였다(arch.md 「159개월」).
// 공개 정보(단계 · 잠금 · 보유 설비 · 목표 기록 · 달)만 읽는다 — sim · 세이브에 닿지 않는다. "본 적 있음"은 화면 쪽(seenChoices.ts, 세이브 밖)
import { campaignWon, rulesVersionOf, stagesOf, visibleLateGoals, type GameState } from '../sim';
import { refillBlocker } from '../sim/actions.prod';
import { onggiAutoFillOn } from '../sim/autoFill';
import { ibAgedCaskCount } from '../sim/bulk';
import { fillOutlookQuality } from '../sim/agedOutlook';
import { CASK_MARKET, CASKS, EQUIPMENT } from '../sim/content/catalog';
import { CATEGORY } from '../sim/content/categories';
import { isLocked } from '../sim/scenario';
import { shapeable } from '../sim/stillShape';
import type { Cask, SpiritLot } from '../sim/types';
import { newFacilities, stageTarget, type TodoTarget } from './alerts';

/** 운영 모드를 켤 수 있는 달(#388 ① A1) — 머리글 체크박스와 같은 값. 승리하면 그 전에도 열린다 */
export const OPS_MODE_FROM = 120;
/** 열린 뒤 이만큼 지나면 "새로" 아니다 — 옛 세이브를 불러와도 지난 단계가 맨 위를 채우지 않게 `[튜닝]` */
export const NEW_CHOICE_MONTHS = 12;
/** 맨 위에 한 번에 펼쳐 보이는 수 — 나머지는 「외 n개」로 접는다 */
export const NEW_CHOICE_SHOWN = 3;
/** [제안 midgame.md M1] 중반 소식의 달 `[튜닝]` — G(12년 후보 통을 무엇으로 채울까) 72 · I(증류기 개조) 66. D(대형 유통 받을 제안)는 단계 y7_retail(84)이 연 뒤 제안이 올 때마다 */
export const MID_NEWS = { refill12: 72, stillRefit: 66 } as const;
/** 대형 유통 제안이 오고 만료되기까지 개월 — deals.ts `expiresMonth: s.month + 3`과 같은 값(newChoices.test가 맞춰 본다) */
export const RETAIL_OFFER_MONTHS = 3;

export interface NewChoice {
  /** 본 적 있음 기록 키(판마다) */
  key: string;
  openedMonth: number;
  title: string;
  text: string;
  /** 주 버튼 — 그 탭 · 카드로 간다 */
  go?: { target: TodoTarget; label: string };
  /** 이 단계로 지을 수 있게 된 시설(아직 안 산 것) — 설비 칸으로 가는 버튼 */
  facilities?: { id: string; name: string }[];
  /** 운영 모드 — 버튼이 이동 대신 켜기 */
  ops?: true;
}

/** 운영 모드가 열린 달 — 시나리오 판에서 120개월 또는 승리한 달 중 이른 쪽. 안 열렸으면 null */
export function opsOpenedMonth(s: GameState): number | null {
  if (!s.scenario) return null;
  const win = campaignWon(s) ? (s.progress.win?.month ?? s.month) : null;
  const at = Math.min(OPS_MODE_FROM, win ?? Infinity);
  return s.month >= at ? at : null;
}

/** 후반 목표가 보이기 시작한 달(`lateGoalOpen`과 같은 기준) — 알 수 없으면 null */
function lateOpenedMonth(s: GameState, opens: { month: number } | 'win' | { after: string }): number | null {
  if (opens === 'win') return s.progress.win?.month ?? null;
  if ('month' in opens) return opens.month;
  return (s.progress.lateGoals ?? []).find((g) => g.id === opens.after && g.result === 'done')?.month ?? null;
}

/** G의 비교에 쓸 원액 — 가장 최근에 채운 자가 몰트 통의 레시피(증류기 형태 포함), 없으면 몰트 레시피 첫째. 없으면 null */
function midMaltLot(s: GameState): { recipeId: string; name: string; stillShape?: SpiritLot['stillShape'] } | null {
  const filled = s.inventory.casks
    .filter((c) => c.contents?.kind === 'malt' && !c.contents.sourced && c.contents.recipeId)
    .sort((a, b) => (b.filledMonth ?? -1) - (a.filledMonth ?? -1))[0]?.contents;
  const recipeId = filled?.recipeId ?? s.production.recipes.find((r) => r.kind === 'malt')?.id;
  const recipe = recipeId ? s.production.recipes.find((r) => r.id === recipeId) : undefined;
  if (!recipe) return null;
  return { recipeId: recipe.id, name: recipe.name, ...(filled?.stillShape ? { stillShape: filled.stillShape } : {}) };
}

/**
 * [제안 midgame.md M1 G] 72개월 — 12년 후보 통을 무엇으로 채울까. 같은 몰트 원액을 **새 ex-버번 배럴(첫 채움)**과 **리필(한 번 쓴) 통**에 지금 채웠을 때의 12년 품질 어림만 견준다.
 * 숫자는 통입 칸 · 빈 통 사기와 같은 식(PROD fillOutlookQuality — 평년 기후 · 첫 숙성고 칸). 권고 문구는 넣지 않는다(#367 · #411 · 오너 2026-11-26) ·
 * 「기다리면 n개월 뒤 S」 꼴도 아니다(#439 — 오너 2026-12-02: 채울 때의 비교만이면 괜찮다)
 */
export function refill12Outlook(s: GameState): { name: string; first: { q: number; woodLoss: number }; refill: { q: number; woodLoss: number } } | null {
  const lot = midMaltLot(s);
  if (!lot) return null;
  const def = CASKS[CASK_MARKET.refill.typeId];
  // 합성 빈 통 — emptyCaskOf는 id 카운터를 올리므로(상태 변경) 같은 값으로 직접 만든다(economics.ts ageStandard와 같은 방식)
  const blank: Cask = { id: '__mid', typeId: def.id, sizeL: def.sizeL, wood: def.wood, activity: def.activity, seasoning: def.seasoning, fills: 0, recharCount: 0, char: def.char };
  const o = fillOutlookQuality(s, [blank], { recipeId: lot.recipeId, kind: 'malt', sourced: false, ...(lot.stillShape ? { stillShape: lot.stillShape } : {}) });
  if (!o || o.unknown || !o.refill) return null;
  return { name: lot.name, first: { q: o.qMin, woodLoss: o.lossMin }, refill: o.refill };
}

/** 「약 75점 — 나무 맛이 넘쳐 약 15점 깎인다」 — #1211 통 줄과 같은 꼴 */
const outlookText = (o: { q: number; woodLoss: number }) => `약 ${Math.round(o.q)}점${o.woodLoss >= 1 ? ` — 나무 맛이 넘쳐 약 ${Math.round(o.woodLoss)}점 깎인다` : ''}`;

/**
 * 지금 "새로 열린" 선택 — 열린 달이 최근 `NEW_CHOICE_MONTHS` 안이고, 이미 한 것(시설을 샀다 · 운영 모드를 켰다 · 목표 결과가 났다)은 뺀다. 시설 → 운영 모드 → 단계 → 목표 → 리필 순, 같은 무리는 최근 것 먼저.
 * `opsOn`은 화면 설정(localStorage)이라 인자로 받는다
 */
export function newChoices(s: GameState, opsOn: boolean): NewChoice[] {
  if (!s.scenario) return [];
  const recent = (m: number) => m <= s.month && m >= s.month - NEW_CHOICE_MONTHS;
  const out: NewChoice[] = [];
  const done = new Set(s.scenario.stagesDone ?? []);
  const facs = newFacilities(s);
  // ① 단계 — 열린 시설은 그 단계 줄에 붙인다(VIP 라운지는 「IB 입찰 · VIP 라운지」 단계 한 줄로)
  for (const st of stagesOf(s)) {
    if (!done.has(st.id) || !recent(st.month)) continue;
    const mine = facs.filter((f) => st.unlock.includes(`facility:${f.id}`)).map((f) => ({ id: f.id, name: f.name }));
    const onlyFacilities = st.unlock.every((k) => k.startsWith('facility:'));
    // 시설만 여는 단계(방재 설비 등)는 다 사면 더 보일 것이 없다
    if (onlyFacilities && !mine.length) continue;
    const t = stageTarget(st);
    // #259: IB 입찰 해금에 나이 조건(3년↑)을 채운 통 수 — 0이면 제안이 오지 않는다(할 일 「새로 열림」에 있던 것을 옮김)
    const ibNote = st.unlock.includes('system:caskBids') ? (() => { const n = ibAgedCaskCount(s); return n ? ` 지금 3년 이상 통 ${n}개.` : ' 지금 3년 이상 통이 없어 제안이 오지 않는다 — 통 일부를 남겨 두라.'; })() : '';
    out.push({ key: `stage:${st.id}`, openedMonth: st.month, title: st.title, text: `${st.text}${ibNote}`, ...(onlyFacilities ? {} : { go: { target: { tab: t.tab }, label: `${t.label} 탭` } }), ...(mine.length ? { facilities: mine } : {}) });
  }
  // ② 운영 모드 — 켜면 빠진다
  const opsAt = opsOpenedMonth(s);
  if (opsAt != null && !opsOn && recent(opsAt)) {
    out.push({ key: 'ops', openedMonth: opsAt, title: '운영 모드', text: '켜면 기본 버튼이 「분기 진행」이 되고, 분기 · 1년 진행이 현금 경고 · 12년 적격에 더해 선택 이벤트 · 블렌딩 의뢰 · IB 입찰 제안 · 목표 달성에서도 멈춘다. 머리글 「운영 모드」 칸으로 끄고 켠다', ops: true });
  }
  // ③ 후반 목표 — 결과가 나면 빠진다
  for (const g of visibleLateGoals(s)) {
    if (g.result) continue;
    const at = lateOpenedMonth(s, g.def.opens);
    if (at == null || !recent(at)) continue;
    out.push({ key: `late:${g.def.id}`, openedMonth: at, title: `후반 목표 — ${g.def.title}`, text: `${g.def.hint}${g.def.byMonth != null ? ` · ${Math.floor((g.def.byMonth - 1) / 12) + 1}년 차까지` : ''} (보상 없음 · 기록만)`, go: { target: { anchor: 'mvp-journey' }, label: '목표 보기' } });
  }
  // ⑤ [결정 #425] 옹기 자동 통입 — 빈 옹기가 생겨 놀기 시작한 달(PROD `onggiIdleSince`)부터. 오너가 놓친 자리가 「옹기를 산 뒤」였다(PROD 권장). 켜면 · 옹기가 차면 빠진다
  if (rulesVersionOf(s) !== 'legacy-v15' && s.inventory.onggiIdleSince != null && recent(s.inventory.onggiIdleSince) && !onggiAutoFillOn(s)) {
    out.push({ key: 'onggi-auto', openedMonth: s.inventory.onggiIdleSince, title: '자동 통입 — 소주 → 옹기', text: '옹기는 자동 통입이 저절로 채우지 않는다 — 통입 칸 자동 통입에서 「소주 → 옹기」를 켜면 진행할 때 탱크 소주를 빈 옹기에 넣는다(탱크 소주로 파는 제품의 몫은 남긴다)', go: { target: { anchor: 'mvp-fill' }, label: '통입 칸' } });
  }
  // ④ 리필 통 주문(#408) — 새 판 처음부터. 판 첫 해에만
  if (rulesVersionOf(s) !== 'legacy-v15' && !refillBlocker(s) && recent(CASK_MARKET.refill.fromMonth)) {
    out.push({ key: 'refill', openedMonth: CASK_MARKET.refill.fromMonth, title: '리필(한 번 쓴 통) 주문', text: '빈 통을 살 때 새 통 대신 한 번 쓴 ex-버번 배럴을 새 통 값의 65%에 주문할 수 있다 — 통 줄의 활성도 · 「12년 감점」 숫자로 새 통과 견준다', go: { target: { anchor: 'mvp-space' }, label: '빈 통 사기' } });
  }
  // ⑥ [제안 midgame.md M1] 중반 소식 — 이미 있는 기능을 그 시기에 한 번 보인다(화면만 · 규칙 · 봇 · 세이브 그대로). 새 판(v16)만
  if (rulesVersionOf(s) !== 'legacy-v15') {
    // G 72개월 — 12년 후보 통을 무엇으로 채울까(첫 채움 vs 리필 12년 어림 비교만)
    const g = !refillBlocker(s) && recent(MID_NEWS.refill12) ? refill12Outlook(s) : null;
    if (g) {
      out.push({ key: 'mid:refill12', openedMonth: MID_NEWS.refill12, title: '12년 후보 통을 무엇으로 채울까',
        text: `지금 채우는 통이 12년 뒤 후보다. 「${g.name}」 원액을 새 ex-버번 배럴에 채우면 12년에 ${outlookText(g.first)} · 리필(한 번 쓴) 통이면 약 ${Math.round(g.refill.q)}점(평년 기후 어림). 빈 통 사기 · 통입 칸에서 통마다 같은 어림을 본다`,
        go: { target: { anchor: 'mvp-space' }, label: '빈 통 사기' } });
    }
    // I 66개월 — 증류기 개조(#418 · #421: 처음부터 열려 있었지만 10차 판에서 0번 썼다 — prod-midgame.md). 단식 증류기가 있고 공사 중이 아니면
    const pots = s.production.equipment.filter((e) => { const d = EQUIPMENT[e.catalogId]; return d?.kind === 'still' && shapeable(d); });
    if (recent(MID_NEWS.stillRefit) && pots.length && !pots.some((e) => e.refitUntil != null)) {
      out.push({ key: 'mid:still-refit', openedMonth: MID_NEWS.stillRefit, title: '증류기를 개조할 수 있다',
        text: '설비 칸 증류기 아래 「개조」에서 본체 · 라인 암 · 옵션 · 응축기를 바꾸면 원액 성격(환류 · 구리 접촉)이 바뀐다. 견적(값 · 공사 개월)을 먼저 보이고, 공사 동안(1 ~ 3개월) 그 증류기는 멈춘다. 개조 뒤 원액은 새 레시피 기록으로 잡힌다',
        go: { target: { anchor: 'mvp-equipment' }, label: '설비 칸' } });
    }
  }
  // D [제안 midgame.md M1] 대형 유통 — 받을 제안이 와 있으면 한 줄(제안마다 키 · 받거나 만료되면 빠진다). 계약이 이미 돌고 있으면 띄우지 않는다(원액 B2B 탭에 있다)
  if (!isLocked(s, 'action:acceptRetail') && !s.commerce.retailContracts.length && s.commerce.retailOffers.length) {
    const o = s.commerce.retailOffers[0]!;
    const more = s.commerce.retailOffers.length - 1;
    out.push({ key: `mid:retail:${o.id}`, openedMonth: o.expiresMonth - RETAIL_OFFER_MONTHS, title: '받을 제안 — 대형 유통 납품',
      text: `${o.partner} · ${CATEGORY[o.category].nameKo} 월 ${o.bottlesPerMonth.toLocaleString()}병 · 출고가 × ${Math.round(o.priceFactor * 100)}% · ${o.termMonths}개월 · 못 채우면 병당 ${o.penaltyPerBottle.toLocaleString()}원 위약금 — ${Math.max(0, o.expiresMonth - s.month)}개월 후 만료${more ? ` (외 ${more}건)` : ''}. 받기 전에 원액 B2B 탭에서 지금 재고로 몇 개월 채우는지 본다`,
      go: { target: { tab: 'b2b' }, label: '원액 B2B 탭' } });
  }
  // 지을 수 있는 시설이 붙은 줄을 맨 앞에(오너: "VIP라운지나 어떤 시설을 지을수있게 되거나") → 운영 모드 → 단계 · 중반 소식 → 후반 목표 → 옹기 · 리필. 같은 무리는 최근 것 먼저
  const rank = (c: NewChoice) => (c.facilities?.length ? 0 : c.ops ? 1 : c.key.startsWith('stage:') || c.key.startsWith('mid:') ? 2 : c.key.startsWith('late:') ? 3 : 4);
  return out.sort((a, b) => rank(a) - rank(b) || b.openedMonth - a.openedMonth || a.key.localeCompare(b.key));
}
