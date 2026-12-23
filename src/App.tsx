import { useEffect, useRef, useState, type ReactElement } from 'react';
import { BANKRUPT_AFTER_MONTHS, blockingChoice, blockingChoiceText, campaignWon, isLocked, monthLabel, type GameState, type RegionId, rulesVersionOf } from './sim';

import { OPS_MODE_FROM } from './ui/newChoices'; // [#388 ① A1] 운영 모드를 켤 수 있는 달 — 맨 위 「새로 열림」(#416)과 같은 값
import { REGIONS, siteOf } from './sim/content/regions';
import { SCENARIOS } from './sim/content/scenarios';

const stars = (n?: number) => (n ? ` ${'★'.repeat(n)}` : '');
import { startedFresh, useGame } from './store/game';
import { loadIssue, preRepairSave } from './store/persist';
import { BusinessPlan } from './ui/BusinessPlan';
import { ackBuild, buildDrift, exportPlayFile, getPlaylog, recordBuild, setPlayTab, startPlayClock } from './store/playlog';
import { BUILD_ID } from './build';
import { MvpHome } from './ui/MvpHome';
import { useUnseenFacilities } from './ui/seenFacilities';
import { CashBanner, SkipBanner } from './ui/AlertsView';
import { Verdict } from './ui/Verdict';
import { useUi } from './store/ui';
import { won } from './ui/format';
import { Button } from './ui/kit';
import { B2B } from './ui/panels/B2B';
import { Bottling } from './ui/panels/Bottling';
import { BlendLab } from './ui/panels/BlendLab';
import { Dashboard } from './ui/panels/Dashboard';
import { Exports } from './ui/panels/Exports';
import { Finance } from './ui/panels/Finance';
import { Production } from './ui/panels/Production';
import { Sales } from './ui/panels/Sales';
import { Staff } from './ui/panels/Staff';
import { Warehouse } from './ui/panels/Warehouse';
import { TurnBrief } from './ui/TurnBrief';
import { winDelayButtonNote } from './ui/alerts'; // [결정 #538]

/**
 * 시나리오가 끈 시스템의 탭은 숨긴다 (S-8) — 키가 없으면 늘 보인다.
 * mode: 'scenario' = 시나리오 게임에서만(MVP 단일 화면), 'sandbox' = 샌드박스에서만(참값을 보여 주는 개발자 숙성고 — #136)
 */
const TABS: readonly { id: string; label: string; el: ReactElement; lockKey?: string; mode?: 'scenario' | 'sandbox' }[] = [
  { id: 'home', label: '증류소', el: <MvpHome />, mode: 'scenario' },
  { id: 'dashboard', label: '대시보드', el: <Dashboard /> },
  { id: 'production', label: '생산', el: <Production /> },
  { id: 'warehouse', label: '숙성고', el: <Warehouse />, mode: 'sandbox' },
  { id: 'bottling', label: '블렌딩·병입', el: <Bottling /> },
  { id: 'blendlab', label: '블렌딩 테이블', el: <BlendLab />, lockKey: 'system:commissions' },
  { id: 'sales', label: '판매', el: <Sales /> },
  { id: 'b2b', label: '원액 B2B', el: <B2B /> },
  { id: 'exports', label: '수출', el: <Exports />, lockKey: 'system:exports' },
  { id: 'staff', label: '직원', el: <Staff /> },
  { id: 'finance', label: '재무', el: <Finance /> },
];
const visibleTabs = (s: GameState) => TABS.filter((t) => (!t.lockKey || !isLocked(s, t.lockKey)) && (!t.mode || (t.mode === 'scenario') === !!s.scenario));

// 받침이 있으면 「을」([결정 #490] 최종판 점검: 「증류기 고장」를 → 을)
const objParticle = (w: string): string => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 !== 0 ? '을' : '를'; };

export default function App() {
  const s = useGame((g) => g.state);
  const loadFile = useGame((g) => g.loadFile);
  // 플레이 기록 (mvp.md §7.2) — 실제 플레이 시간을 재고, 세이브와 함께 파일로 내보낸다
  const [, setClockTick] = useState(0);
  useEffect(() => {
    startPlayClock();
    recordBuild(useGame.getState().state.month); // 이 빌드로 연 달 (#227)
    const t = setInterval(() => setClockTick((v) => v + 1), 15_000);
    return () => clearInterval(t);
  }, []);
  const playMin = Math.floor(getPlaylog().activeMs / 60_000);
  // 판 도중 빌드가 바뀌었나 (#241) — 4·5차 모두 판 도중 바뀌었다(#231은 머지만 막는다). 확인하면 그 빌드를 기준으로 삼는다
  const [, setAckTick] = useState(0);
  const drift = s.scenario ? buildDrift(getPlaylog(), s.scenario.startBuild, BUILD_ID) : null;
  const advance = useGame((g) => g.advance);
  const block = blockingChoice(s); // [결정 #490] ① 증류기 1대의 고장 카드 — 고르기 전에는 모든 진행 버튼이 꺼진다
  const blockTitle = block ? blockingChoiceText(block) : undefined;
  const delayNote = winDelayButtonNote(s); // [결정 #538] 12년 적격 통이 있고 병입 전 — 여러 달 진행 버튼 옆 한 줄 · title(막지 않는다)
  const advanceUntil = useGame((g) => g.advanceUntil);
  const undo = useGame((g) => g.undo);
  const undoInfo = useGame((g) => g.undoInfo);
  const cancelAdvance = useGame((g) => g.cancelAdvance);
  const advancing = useUi((u) => u.advancing);
  const restart = useGame((g) => g.restart);
  const toast = useUi((u) => u.toast);
  const clearToast = useUi((u) => u.clearToast);
  const rawTab = useUi((u) => u.tab);
  const setTab = useUi((u) => u.setTab);
  const tabs = visibleTabs(s);
  const opsMode = useUi((u) => u.opsMode);
  const setOpsMode = useUi((u) => u.setOpsMode);
  // [#388 ① A1 · 통합 목록 S4 · 잠정] 운영 모드는 시나리오 판의 72개월(`OPS_MODE_FROM`) 또는 승리 뒤에만 — 켜 둔 채 새 판을 열면 초반에는 꺼진 것으로 본다
  const opsOffered = !!s.scenario && (s.month >= OPS_MODE_FROM || campaignWon(s));
  const opsOn = opsOffered && opsMode;
  const unseenFacilities = useUnseenFacilities(s); // #388 ① A3 — 증류소 탭 점
  const tab = tabs.some((x) => x.id === rawTab) ? rawTab : tabs[0]!.id;
  useEffect(() => { setPlayTab(tab); }, [tab]); // [P-ARCH-98] 플레이 기록 — 탭별 머문 시간
  const [planOpen, setPlanOpen] = useState(startedFresh);
  const [newGameOpen, setNewGameOpen] = useState(false);
  // [제안 P-REV-11 ②] 처음 들어온 사람에게는 사업 계획서만 보인다 — 아직 판을 시작하지 않았고(샌드박스 0개월) 계획서가 열려 있는 동안, 그 아래 개발자 샌드박스 화면 · 경고 · 「샌드박스」 딱지를 가린다. 계획서를 닫거나 진행하면 예전대로다(화면만)
  const welcome = planOpen && !s.scenario && s.month === 0 && s.status === 'running';
  const [ngName, setNgName] = useState('');
  const [ngRegion, setNgRegion] = useState<RegionId>('KR');
  const [ngSite, setNgSite] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, 4000);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  const running = s.status === 'running';
  // 고정 머리글 높이를 CSS 변수(--hdr-h)로 — 바로가기 이동(scrollIntoView)의 위 여백(.scroll-mt-28, index.css)이 머리글 아래에 멈추게.
  // 「판 도중 빌드가 바뀌었다」 띠 · 현금 경고가 뜨면 머리글이 190px까지 커져 112px 고정 여백으로는 이동한 줄의 머리가 가려졌다(PM 2026-11-24 · 1,440 × 900)
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const set = () => document.documentElement.style.setProperty('--hdr-h', `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="min-h-screen">
      <header ref={headerRef} className="sticky top-0 z-10 border-b border-stone-200 bg-white/90 backdrop-blur dark:border-stone-800 dark:bg-stone-900/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-base font-bold">{welcome ? 'Distillery Tycoon' : s.distilleryName} {welcome ? <span className="ml-1 inline-flex items-center rounded-full bg-stone-100 px-2 py-0.5 align-middle text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-200">새 판 — 사업 계획서</span> : <ModeBadge s={s} />} <span className="text-xs font-normal text-stone-500">Distillery Tycoon · {s.siteId ? `${REGIONS[s.regionId].nameKo.replace(/\s*\(.*\)$/, '')} (${siteOf(s).nameKo})` : REGIONS[s.regionId].nameKo}</span></h1>
            <div className="text-sm text-stone-600 dark:text-stone-300">
              <span className="font-semibold">{monthLabel(s.startYear, s.month)}</span> · 현금 <span className={`font-semibold tabular-nums ${s.finance.cash < 0 ? 'text-rose-700 dark:text-rose-400' : ''}`}>{won(s.finance.cash)}</span>
              {s.scenario && !s.progress.verdict && (rulesVersionOf(s) === 'legacy-v15'
                ? <> · 15년 목표까지 <span className="tabular-nums">{s.scenario.goal.months - s.month}개월</span></>
                : <> · <span title="캠페인 승리 = 이 증류소에서 만든 12년 숙성 싱글 몰트의 첫 유상 출하(결정 #308·#309). 기한은 없다 — 승리 뒤에도 계속 운영한다">캠페인 {s.month}개월째 · 목표: 12년 싱글 몰트 첫 출하</span></>)}
              {s.scenario && <> · <span className="tabular-nums text-stone-500" title="화면이 보이고 최근 2분 안에 입력이 있었던 시간만 센다 — 플레이테스트 기록(기록 내보내기)">플레이 {Math.floor(playMin / 60)}:{String(playMin % 60).padStart(2, '0')}</span></>}
              <> · <span className="tabular-nums text-stone-400" title="이 화면의 빌드(커밋). 페이지를 다시 열면 새 빌드로 바뀔 수 있다 — 바뀐 달은 플레이 기록에 남는다">빌드 {BUILD_ID}</span></>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* [#388 ① A1 · 통합 목록 S4 · 잠정] 운영 모드 — 72개월 또는 승리 뒤에 켤 수 있다. 켜면 기본 버튼이 「분기 진행」이고, 분기 · 1년 진행이 선택 이벤트 · 의뢰 · IB 입찰 · 대형 유통 제안 · 목표 달성 · 진열이 통째로 빈 달 · 자동 납품이 처음 못 채운 달에서도 멈춘다(OPS_STOPS) */}
            {opsOffered && (
              <label className="flex items-center gap-1 text-xs text-stone-600 dark:text-stone-300" title="운영 모드 — 분기 단위로 굴린다. 분기 · 1년 진행이 현금 경고 · 판정 · 12년 적격에 더해 선택 이벤트 · 블렌딩 의뢰 · IB 입찰 · 대형 유통 제안 · 목표 달성 · 팔 제품이 하나도 안 남은 달 · 자동 납품이 처음 못 채운 달에서 멈춘다. 자동 채우기 · 자동 통입은 따로 켠다(설정은 이 브라우저에만 남는다)">
                <input type="checkbox" checked={opsMode} onChange={(e) => setOpsMode(e.target.checked)} className="accent-amber-700" /> 운영 모드
              </label>
            )}
            <Button variant={opsOn ? undefined : 'primary'} disabled={!running || !!advancing || !!block} title={blockTitle} onClick={() => advance(1)}>1개월 진행</Button>
            <Button variant={opsOn ? 'primary' : undefined} disabled={!running || !!advancing || !!block} title={blockTitle ?? delayNote ?? undefined} onClick={() => advance(3, opsOn)}>분기 진행</Button>
            <Button disabled={!running || !!advancing || !!block} title={blockTitle ?? delayNote ?? undefined} onClick={() => advance(12, opsOn)}>1년 진행</Button>
            {advancing
              ? <Button variant="ghost" onClick={cancelAdvance}>자동 진행 중 {advancing.done}/{advancing.total} — 멈춤</Button>
              : <Button disabled={!running || !!block} onClick={() => void advanceUntil(24)} title={blockTitle ?? delayNote ?? "선택 이벤트·예보·현금 경고·설비 가동 시작·블렌딩 의뢰·12년 적격 통 중 하나가 생기면 멈춘다 (최대 24개월)"}>다음 알림까지</Button>}
            {!block && delayNote && <span role="note" className="text-xs font-medium text-amber-800 dark:text-amber-300">{delayNote}</span>}
            {block && <span role="status" className="text-xs font-medium text-rose-700 dark:text-rose-400">「{block.title}」{objParticle(block.title)} 먼저 고른다(증류소 탭 맨 위)</span>}
            {/* 한 턴 되돌리기 (3차 MVP 플레이테스트 오너 요청 — 실수로 분기 진행을 누를 때) */}
            <Button variant="ghost" disabled={!undoInfo || !!advancing} onClick={undo} title={undoInfo ? `${monthLabel(s.startYear, undoInfo.month)}로 되돌린다 — 직전 진행 ${undoInfo.months}개월과 그 뒤에 한 행동이 사라진다(한 번만)` : '되돌릴 진행이 없다'}>↶ 되돌리기{undoInfo && undoInfo.months > 1 ? ` (${undoInfo.months}개월)` : ''}</Button>
            <Button variant="ghost" onClick={() => { setPlanOpen((v) => !v); setNewGameOpen(false); }}>새 게임</Button>
            <Button variant="ghost" onClick={() => exportPlayFile(s)} title="세이브 + 플레이 기록(턴별 시간·행동 수)을 한 파일로 내려받는다 — 플레이테스트 피드백에 붙이면 그 판을 그대로 재현한다">기록 내보내기</Button>
            <label className="inline-flex cursor-pointer items-center rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700" title="내보낸 기록 파일이나 세이브 JSON을 불러온다 (지금 진행은 사라진다)">
              {/* 4차 오너 답변 5: "불러오기 기능을 찾지 못했다" — 글자 링크처럼 보여서 테두리 버튼으로 */}
              기록 파일 불러오기
              <input type="file" accept="application/json,.json" className="hidden" aria-label="기록 파일 불러오기" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then((t) => { if (loadFile(t)) { setPlanOpen(false); setNewGameOpen(false); } }); }} /* 불러오면 처음 열린 사업 계획서를 닫는다 — 열린 채로 두면 [사업 시작]을 눌러 불러온 판을 덮을 수 있었다(4차 전 점검) */ />
            </label>
          </div>
        </div>
        {newGameOpen && (
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 pb-3 text-sm">
            <span className="text-stone-600 dark:text-stone-300"><b className="text-amber-800 dark:text-amber-300">개발자 샌드박스</b> — 모든 시스템 켬, MVP 경제 설정 없음 · <b>플레이테스트용이 아니다</b>(플레이테스트는 사업 계획서의 "사업 시작") · 현재 진행은 사라진다:</span>
            <input className="rounded-md border border-stone-300 bg-white px-2 py-1 dark:border-stone-700 dark:bg-stone-800" placeholder="증류소 이름(비우면 기본값)" value={ngName} onChange={(e) => setNgName(e.target.value)} aria-label="증류소 이름" />
            <select className="rounded-md border border-stone-300 bg-white px-2 py-1 dark:border-stone-700 dark:bg-stone-800" value={ngRegion} onChange={(e) => { setNgRegion(e.target.value as RegionId); setNgSite(''); }} aria-label="시작 지역">
              {(Object.keys(REGIONS) as RegionId[]).map((r) => <option key={r} value={r}>{REGIONS[r].nameKo}</option>)}
            </select>
            {!!REGIONS[ngRegion].sites?.length && (
              <select className="rounded-md border border-stone-300 bg-white px-2 py-1 dark:border-stone-700 dark:bg-stone-800" value={ngSite} onChange={(e) => setNgSite(e.target.value)} aria-label="입지">
                <option value="">{siteOf({ regionId: ngRegion }).nameKo} (기본){stars(siteOf({ regionId: ngRegion }).difficulty)}</option>
                {REGIONS[ngRegion].sites!.map((x) => <option key={x.id} value={x.id}>{x.nameKo}{stars(x.difficulty)}</option>)}
              </select>
            )}
            <Button variant="primary" small onClick={() => { restart(ngName, ngRegion, ngSite); setNewGameOpen(false); setNgName(''); }}>시작</Button>
            <Button variant="ghost" small onClick={() => setNewGameOpen(false)}>취소</Button>
            {(() => {
              // 입지 특성 미리보기 (결정 #86)
              const site = siteOf({ regionId: ngRegion, siteId: ngSite || undefined });
              if (!site.traits?.length) return null;
              return (
                <div className="w-full text-xs">
                  {site.tagline && <div className="text-stone-600 dark:text-stone-300">{site.tagline}</div>}
                  <ul className="mt-1 grid gap-x-4 sm:grid-cols-2">
                    {site.traits.map((t) => <li key={t.text} className={t.tone === 'good' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>{t.tone === 'good' ? '+' : '−'} {t.text}</li>)}
                  </ul>
                </div>
              );
            })()}
          </div>
        )}
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4" aria-label="메뉴">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === t.id ? 'border-amber-700 font-semibold text-amber-800 dark:border-amber-400 dark:text-amber-300' : 'border-transparent text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100'}`}>
              {t.label}
              {t.id === 'home' && unseenFacilities.length > 0 && <span className="ml-1 inline-block h-2 w-2 rounded-full bg-amber-500 align-middle" title={`새로 열린 시설 ${unseenFacilities.length} — 증류소 탭 「설비」 묶음`} aria-label={`새로 열린 시설 ${unseenFacilities.length}`} />}
            </button>
          ))}
        </nav>
        {drift && (
          // 판 도중 빌드가 바뀌었다 (#241) — 옛 빌드로 돌아갈 길은 없다. 알리고, 기록(플레이 기록 builds)은 그대로 남긴다
          <div role="status" className="border-t border-amber-300 bg-amber-50 px-4 py-1.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2">
              <span>⚠ <b>판 도중 빌드가 바뀌었다</b> — 시작 {drift.from} → 지금 {drift.to}{drift.sinceMonth != null ? `(${drift.sinceMonth}개월째부터)` : ''}. 플레이테스트 판이면 판이 끝날 때까지 새 버전을 받지 않는다(#231)</span>
              <Button small variant="ghost" onClick={() => { ackBuild(BUILD_ID); setAckTick((n) => n + 1); }}>이 빌드로 계속</Button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-4">
        {/* 이번 달 소식 창(고정 겹창) — 진행 뒤 고를 것 · 이벤트 · 새 기능이 있으면(5차 오너 요청). 증류소 탭에만 있어 다른 탭에서 진행하면 증류소로 갈 때까지 안 떴다([결정 #525] 대리 판 막힘 ①) — 탭과 무관하게 여기서 그린다. 시나리오 판이 아니면 스스로 아무것도 그리지 않는다 */}
        {!planOpen && <TurnBrief />}
        {/* [결정 #433] 「명작」 칭호를 받은 달에도 결과 화면을 다시 띄운다(오너 선택 #422 그대로) — 닫기는 같은 버튼(acknowledgeVerdict가 명작을 먼저 닫는다) */}
        {s.progress.verdict && (!s.progress.verdict.acknowledged || (s.progress.masterpiece != null && !s.progress.masterpiece.acknowledged)) && !planOpen && (
          <div className="mb-4">
            <Verdict s={s} onNewGame={() => setPlanOpen(true)} />
          </div>
        )}
        {planOpen && (
          <div className="mb-4">
            <BusinessPlan onClose={() => setPlanOpen(false)} onSandbox={() => { setPlanOpen(false); setNewGameOpen(true); }} />
          </div>
        )}
        {!running && (
          <div className="mb-4 rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
            {s.status === 'bankrupt' ? `파산했습니다 — 월말 현금 부족이 ${BANKRUPT_AFTER_MONTHS}개월 이어졌습니다.` : '게임이 끝났습니다.'} "새 게임"으로 다시 시작하세요.
          </div>
        )}
        <LoadIssueBanner />
        {/* 파산 카운트다운 (1차 MVP 플레이테스트 대응 ①) — 모든 탭 맨 위 */}
        <SkipBanner />
        <CashBanner />
        {running && s.events.pending.length > 0 && tab !== 'dashboard' && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            선택이 필요한 이벤트 {s.events.pending.length}건 — <button className="font-semibold underline" onClick={() => setTab('dashboard')}>대시보드에서 결정하기</button> (고르지 않으면 다음 달 기본값 적용)
          </div>
        )}
        {running && s.month === 0 && s.scenario && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <b>시작 가이드</b> — 모든 일은 <b>증류소</b> 화면에서 한다. ① <b>생산 지시</b>에서 소주·몰트 월 배치 수를 정한다 ② 한 달을 진행하면 원액이 탱크에 쌓인다 ③ 소주는 <b>블렌딩·병입</b> 탭에서 바로 병입해 팔고(가격은 증류소 화면의 <b>가격과 수요</b>), 몰트는 <b>숙성고 공간</b>에서 빈 통에 통입한다({REGIONS[s.regionId].whisky.minMonths}개월부터 위스키). 소주를 옹기에 숙성할 수도 있다 ④ 비지터 센터 베이직 투어는 화면 아래 <b>설비</b>를 펼쳐 짓는다 ⑤ 현금이 위급하면 <b>원액 B2B</b>에서 뉴메이크를 현물로 팔거나 <b>재무</b>에서 대출·급전을 받는다.</div>
        )}
        {running && s.month === 0 && !s.scenario && !welcome && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <p className="mb-1 font-semibold">⚠ 지금은 개발자 샌드박스입니다 — 모든 시스템이 켜져 있고 MVP 경제 설정이 없어 MVP 플레이테스트 판정에 쓰지 않습니다. 플레이테스트라면 머리글의 <b>새 게임</b> → 사업 계획서 → <b>사업 시작</b>으로 여세요.</p>
            <b>시작 가이드</b> — ① <b>생산</b>에서 월 배치 수를 정하고 ② 한 달을 진행하면 원액이 탱크에 쌓입니다. ③ 소주·진 같은 비숙성 주종은 <b>블렌딩·병입</b>에서 바로 병입해 팔고, 몰트는 <b>숙성고</b>에서 캐스크에 통입해 숙성하세요({REGIONS[s.regionId].whisky.minMonths > 0 ? `${REGIONS[s.regionId].whisky.minMonths}개월부터 위스키` : '이 나라는 법정 최소 숙성이 없어 바로 위스키 표기 가능 — 단 3년 미만은 값을 덜 받는다'}). 그동안은 <b>숙성고</b>의 브로커에게 숙성 원액을 사서 병입하거나 <b>원액 B2B</b> 계약으로 현금을 만들 수 있습니다. ④ <b>직원</b>에서 영업 직원을 뽑으면 유통이 넓어집니다. 자금이 모자라면 <b>재무</b>의 대출을 쓰세요.
          </div>
        )}
        {!welcome && tabs.find((t) => t.id === tab)!.el}
      </main>

      {toast && (
        <div role="status" className={`fixed bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-lg px-4 py-2 text-sm shadow-lg ${toast.kind === 'error' ? 'bg-rose-700 text-white' : 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

/**
 * 지금 어느 모드인지 (1차 플레이테스트 할 일 ⓪, mvp.md §7.3) — 첫 사람 플레이테스트가 개발자 샌드박스로 진행됐는데 오너도 몰랐다.
 * 시나리오 게임 = "MVP · 티어", 샌드박스 = "개발자 샌드박스". 화면만 — 게임 상태와 무관
 */
function ModeBadge({ s }: { s: GameState }) {
  if (s.scenario) {
    const def = SCENARIOS[s.scenario.id];
    const tier = def?.tiers.find((x) => x.id === s.scenario!.tierId);
    return (
      <span className="ml-1 inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 align-middle text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" title={`${def?.nameKo ?? s.scenario.id} — 사업 계획서로 시작한 판. 플레이테스트는 이 모드로 한다`}>
        MVP{tier ? ` · ${tier.nameKo}` : ''}
      </span>
    );
  }
  return (
    <span className="ml-1 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200" title="모든 시스템이 켜지고 MVP 경제 설정(#139)이 없는 개발용 판 — MVP 플레이테스트 판정에 쓰지 않는다. 플레이테스트는 새 게임 → 사업 계획서 → 사업 시작">
      개발자 샌드박스 — 플레이테스트용 아님
    </span>
  );
}

/**
 * 불러올 때 세이브를 고쳤거나 고치지 못한 값이 남았을 때의 알림 ([결정 #295] — 불러오기를 거부하지 않고 명확한 오류 + 원본 보존).
 * 남은 오류가 있으면 빨강(판은 계속할 수 있지만 계산이 틀릴 수 있다), 고치기만 했으면 노랑. 수리 전 원본을 내려받을 수 있다
 */
function LoadIssueBanner(): ReactElement | null {
  const [open, setOpen] = useState(true);
  if (!loadIssue || !open) return null;
  const bad = loadIssue.errors.length > 0;
  const download = () => {
    const raw = preRepairSave();
    if (!raw) return;
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'distillery-save-before-repair.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div role={bad ? 'alert' : 'status'} className={`mb-4 rounded-lg border p-3 text-sm ${bad ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200' : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100'}`}>
      <div className="font-semibold">{bad ? '세이브에 고치지 못한 값이 남아 있다 — 판은 계속할 수 있지만 계산이 틀릴 수 있다' : '세이브를 불러오며 망가진 값을 고쳤다'}</div>
      {loadIssue.fixes.length > 0 && <div className="mt-1">고친 것: {loadIssue.fixes.join(' · ')}</div>}
      {bad && <div className="mt-1 break-all text-xs">남은 오류 {loadIssue.errors.length}건: {loadIssue.errors.slice(0, 5).join(' · ')}{loadIssue.errors.length > 5 ? ' …' : ''}</div>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {loadIssue.preserved
          ? <Button small onClick={download}>고치기 전 세이브 내려받기</Button>
          : <span className="text-xs">고치기 전 세이브는 저장 공간이 모자라 남기지 못했다</span>}
        <span className="text-xs">버그 신고에 이 파일과 "기록 내보내기" 파일을 붙여 주세요</span>
        <Button small variant="ghost" onClick={() => setOpen(false)}>닫기</Button>
      </div>
    </div>
  );
}
