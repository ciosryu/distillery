import type { CampaignGoal, RegionId, SpiritKind, StaffRole } from '../types';

// 시나리오 정의 (skeleton S-8, PRD §12.2) — 지역·입지·주종·잠금 키·경제 값·규모 티어를 데이터로 둔다.
// 새 게임은 이 정의를 GameState.scenario에 **복사**한다(세이브가 스스로를 설명한다 — 콘텐츠가 바뀌어도 진행 중인 판의 규칙은 그대로).
// 잠금 키는 테크 게이트(isUnlocked)와 같은 규칙: 'action:<Action.type>' · 'facility:<catalogId>' + 시나리오 전용 'system:<틱 시스템>' · 'kind:<주종>'.
// 끈 시스템의 코드는 지우지 않는다 — 키만 잠근다.

/** 틱 안에서 켜고 끄는 시스템 (step.ts가 'system:<이름>' 키로 판정) */
export type ScenarioSystem = 'events' | 'exports' | 'contracts' | 'broker' | 'caskBids' | 'siteDeals' | 'commissions' | 'hr' | 'research';

export interface ScenarioTierDef {
  id: 'micro' | 'standard' | 'commercial';
  nameKo: string;
  tagline: string;
  /** 있으면 고를 수 없다 (자물쇠 + 툴팁) */
  locked?: { reason: string };
  /** 시작 자기자본 — 순자산 목표의 기준 (#141) */
  equity: number;
  /** 월 관리비 (지역 기본값 대신. 입지 관리비 배수는 그대로 곱한다) */
  overheadPerMonth: number;
  /** 시작 숙성고 기본 용량 (통) — #137 공간 압박 */
  warehouseBase: number;
  /** 창업 디스틸러 외에 처음부터 있는 직원 (MVP는 HR이 꺼져 있어 고정 인력이다) */
  staff: { role: StaffRole; stats: { a: number; b: number; c: number }; ageAtHire: number }[];
  /** 시작 때 미리 당겨 받을 수 있는 기존 대출 상품과 그 합계 상한 (#141). 금리가 낮은 상품부터 채운다 */
  funding: { offers: string[]; max: number };
}

export interface ScenarioDef {
  id: string;
  nameKo: string;
  region: RegionId;
  site?: string;
  /** 생산할 수 있는 주종 — 나머지는 'kind:<주종>'으로 잠긴다 */
  kinds: SpiritKind[];
  /** 잠그는 키 (주종 키는 kinds에서 자동으로 더한다) */
  locked: string[];
  goal: {
    /** 목표 기간 (개월) */
    months: number;
    /** 순자산 목표 = 시작 자기자본 × 이 배수 (#141) */
    netWorthMultiple: number;
    /** 플래그십 최소 숙성 (개월) */
    flagshipMinMonths: number;
  };
  /** 캠페인 승리 규칙 (F1, [결정 #308·#309]) — 새 판의 `scenario.campaignGoal`로 복사된다 */
  campaignGoal?: CampaignGoal;
  tiers: ScenarioTierDef[];
  defaultTier: ScenarioTierDef['id'];
  /** 판이 진행되면 차례로 여는 기능 (#215, 4차 MVP 플레이테스트: 중반 이후 쉽고 지루하다) — 옛 판(legacy-v15). **동결** */
  stages?: ScenarioStage[];
  /** 중반 목표 — 기한 안에 이루면 보상 (#216) — 옛 판(legacy-v15). **동결** */
  midGoals?: MidGoalDef[];
  /**
   * 새 캠페인(v16, F5a [결정 #311·#316·#319·#321·#322]) 전용 — 옛 배열은 그대로 두고 여기에 둔다. 읽기는 `scenario.ts stagesOf(s)`·`progress.ts midGoalsOf(s)`가
   * `rulesVersionOf(s)`로 고른다(콘텐츠를 매달 읽는 자리라 옛 세이브·X0L 보존은 이 분리로만 된다 — MKT §7.0). 없으면 옛 배열을 쓴다
   */
  stagesV16?: ScenarioStage[];
  midGoalsV16?: MidGoalDef[];
  /** [#388 ① G3] 후반 목표 사다리(v16 새 캠페인만 — 옛 판은 읽지 않는다). 보상 없음(기록 · 화면만) — 그래서 봇 출력이 같다. 판정 `lateGoals.ts` */
  lateGoalsV16?: LateGoalDef[];
  /** v16 새 판에만 더 잠그는 키 (예: `event:export_inquiry` — #321). 옛 판·X0L은 받지 않는다 */
  lockedV16?: string[];
  /** v16 새 판의 주종 — 없으면 `kinds` (#311·#322: 그레인·기본 블렌드 MVP 포함) */
  kindsV16?: SpiritKind[];
}

/** 단계 해금 — 그 달이 되면 잠금 키를 푼다. 진행 중인 판에도 적용된다(정의는 콘텐츠에서 읽는다) */
export interface ScenarioStage {
  id: string;
  /** 이 달(경과 개월)부터 */
  month: number;
  /** 풀 잠금 키 */
  unlock: string[];
  title: string;
  /** 열릴 때 안내 */
  text: string;
}

/** 중반 목표 — 판정은 progress.ts의 midGoalMet(id)가 한다 */
/**
 * [#388 ① G3 · endgame.md §7.2] 후반 목표 — 중반 목표와 달리 **보상이 없고**(기록 · 결과 화면만, 보상은 #390 때), 기한이 없는 목표가 있으며 승리 뒤에도 판정한다.
 * `opens`: 그 달(경과 개월)부터 · 'win' 캠페인 승리 뒤 · { after } 그 후반 목표를 이룬 뒤
 */
export interface LateGoalDef {
  id: 'ladder_mid' | 'lounge_3' | 'flagship_300' | 'aged15_sold' | 'aged18_sold';
  title: string;
  opens: { month: number } | 'win' | { after: LateGoalDef['id'] };
  /** 이 달(경과 개월) 말까지 — 없으면 기한 없음 */
  byMonth?: number;
  /** [결정 #395] 이 달(경과 개월)부터 판정한다 — 그 전에는 보이기만 한다(진척 수치는 보인다). 없으면 열린 달부터 판정 */
  checkFrom?: number;
  /** 할 일 · 결과 화면에 붙이는 짝 행동 한 줄(⑦ — 돈으로 하는 다른 종류의 일) */
  hint: string;
}

/**
 * [결정 #395] 띠 목표 `ladder_mid`의 창 — **72개월째부터 보이고, 120개월째부터 판정하며, 156개월째까지**(이 상수 하나).
 * 봇의 5 ~ 9년 띠는 72 ~ 144개월에 중앙 12통이었다가 144개월째 0통이라 "아무 달이나" 판정이면 저절로 이뤄진다 — 겨누는 것은 12년 출하 무렵에도 허리가 남는가다(MGT).
 * 72에 보이면 84개월까지 넣은 통이 144에 목재 60에 닿는다 `[튜닝]`
 */
export const LADDER_MID_WINDOW = { opens: 72, checkFrom: 120, byMonth: 156 } as const;

export interface MidGoalDef {
  id: 'aged3_sold' | 'commission_done' | 'export_open' | 'revenue_8' | 'reserve_casks';
  /** 이 달(경과 개월) 말까지 */
  byMonth: number;
  title: string;
  /** 보상 — 하우스 브랜드 인지도 +(0~1) */
  rewardAwareness: number;
}

const ALL_KINDS: SpiritKind[] = ['soju', 'gin', 'malt', 'grain', 'baijiu'];

/** 창업 영업 직원 — HR이 꺼진 MVP에서도 유통 커버리지(market.coverage)를 만든다. 스탯 [튜닝] */
const FOUNDING_SALES = { role: 'sales' as const, stats: { a: 55, b: 60, c: 50 }, ageAtHire: 35 };

/** MVP — 한국 경기, 증류식 소주 + 싱글 몰트 (결정 #129~#138, #139~3) */
export const MVP_KR: ScenarioDef = {
  id: 'mvp_kr',
  nameKo: 'MVP — 한국 경기, 소주와 싱글 몰트',
  region: 'KR',
  kinds: ['soju', 'malt'],
  locked: [
    // 틱 시스템 (mvp.md §2 OUT)
    'system:events', 'system:exports', 'system:contracts', 'system:broker', 'system:caskBids', 'system:siteDeals', 'system:commissions', 'system:hr', 'system:research',
    // 행동 — 직원·투자·캐스크 오너십·숙성고 로테이션(테크 MAT-3a 게이트 — 연구가 잠긴 MVP에서 풀 길이 없다)·원액 계약·수출·브로커·입지 대표 거래·IB 입찰·블렌딩 테이블 의뢰
    'action:hire', 'action:fire', 'action:takeInvestment', 'action:sellCaskOwnership', 'action:rotateWarehouse', 'action:acceptContract', 'action:cancelContract',
    'action:acceptExportOffer', 'action:setExportPrice', 'action:closeExport', 'action:buyBrokerCask', 'action:acceptRetail', 'action:cancelRetail',
    'action:acceptOem', 'action:acceptCaskBid', 'action:delegateBlend', 'action:labAnalyze', 'action:transferCask', 'action:openBrand', 'action:setProductBrand', 'action:startResearch', 'action:setResearch', 'action:cancelResearch', 'action:signForward', 'action:buyInsurance', 'action:cancelInsurance',
    // 설비 — 비지터 센터는 베이직 투어만(#139), 방재 설비 OUT, 증류기 추가는 다음 단계(§1.2 — 소주 감압 증류기만 연다)
    'facility:visitor_vip', 'facility:visitor_restaurant',
    'facility:facility_storm', 'facility:facility_snow', 'facility:facility_heating', 'facility:facility_dehumid', 'facility:facility_seismic',
    'facility:pot_onion_1000', 'facility:pot_lantern_1000', 'facility:pot_worm_1000', 'facility:hybrid_600', 'facility:pot_large_5000', 'facility:column_2',
  ],
  goal: { months: 180, netWorthMultiple: 3, flagshipMinMonths: 144 },
  // [결정 #308·#309] 승리 = 자가 증류 싱글 몰트 적격 로트(구성 원액 모두 목재 숙성 ≥ 144개월)의 최초 정상 유상 출하. 판정 함수·판매 사건은 F2~F4 — F1은 값만 싣는다
  campaignGoal: { minOakMonths: 144, event: 'paid_shipment', product: 'single_malt', origin: 'self_distilled_same_site' },
  // 중반 콘텐츠 (4차 MVP 플레이테스트 2026-11-09: 6년 차 흑자 뒤 "너무 쉽고 지루하다" — 오너 승인 1·2·3·4)
  stages: [
    { id: 'y5_market', month: 60, title: '6년 차 — 시장이 움직이고, 의뢰가 들어온다',
      unlock: ['system:events', 'system:commissions', 'action:delegateBlend', 'action:labAnalyze', 'facility:facility_storm', 'facility:facility_snow', 'facility:facility_heating', 'facility:facility_dehumid'],
      text: '랜덤 이벤트(재해·원재료 값·트렌드·평론가 방문)가 시작되고, 블렌딩 테이블 탭에서 평론가·바이어의 블렌딩 의뢰를 받을 수 있다. 재해에 대비한 방재 설비(배수·제설·난방·제습)도 지을 수 있다' },
    { id: 'y7_export', month: 84, title: '8년 차 — 수출 문이 열린다',
      unlock: ['system:exports', 'action:acceptExportOffer', 'action:setExportPrice', 'action:closeExport'],
      text: '수출 탭에서 해외 수입사의 제안을 받아 시장에 진출할 수 있다. 인지도가 낮은 시장은 마케팅 분담이 크다' },
    // 10년 차 두 번째 브랜드는 뺐다 ([결정 #219], 오너 승인 2026-11-09): 세컨드 브랜드의 장점(럭셔리·브랜드별 수요 나눔)이
    // 아직 없어 열면 손해만 보는 선택지다 — 4차 판 세이브 36개월 비교로 어떻게 나눠도 현금 −1.5억~−2.6억. 장점 설계는 단계 T 안건
    // 대신 10년 차에는 IB 캐스크 입찰 + VIP 테이스팅 라운지 (#224, 오너 선택 "A + B 함께" 2026-11-09) — 둘 다 이미 구현된 기능이다.
    // 입찰은 "남는 통을 지금 팔까, 12년 플래그십(144개월)용으로 남길까"를 묻는다(4차 세이브: 제안가 ≈ 병입 공헌의 28% — 남는 통에만 낫다).
    // VIP 라운지는 2억·월 400만, 회수 약 4~5년이라 15년 차 전에 겨우 본전 — 인지도·평판(버즈)을 사는 선택이다
    { id: 'y9_casks', month: 108, title: '10년 차 — 숙성 통을 사려는 곳이 생기고, VIP 라운지를 지을 수 있다',
      unlock: ['system:caskBids', 'action:acceptCaskBid', 'facility:visitor_vip'],
      text: '독립 병입자(IB)가 3년 이상·품질 65 이상 통을 현물가의 1.35배에 사겠다고 가끔 제안한다(원액 B2B 탭, 2개월 안에 답). 병입해 팔 때보다는 싸서 다 못 팔 통에만 이득이고, 팔면 12년 플래그십 후보가 준다. 설비에서 VIP 테이스팅 라운지(2억, 월 유지비 400만)도 지을 수 있다 — 방문객·입소문이 늘지만 본전까지 4~5년 걸린다' },
    // 11년 차 직원 관리 (#232, 오너 "A안, 연봉 협상 포함" 2026-11-09) — 채용·해고·교육·헤드헌팅·사기·연봉 협상(#222·#225)을 연다.
    // 10년 차는 #224가 차지해 한 해 뒤로 뒀다(오너 선택). 열린 달에 채용 후보를 바로 채운다(hr.ts runStaffLifecycle)
    { id: 'y11_people', month: 120, title: '11년 차 — 직원을 뽑고 키울 수 있다',
      unlock: ['system:hr', 'action:hire', 'action:fire'],
      text: '직원 탭에서 채용·헤드헌팅·교육·해고를 할 수 있다. 직원마다 사기가 있어 30 아래로 떨어지면 나갈 수 있다(하나뿐인 디스틸러는 남는다). 해마다 1월 연봉 협상이 열린다 — 지난 1년 영업 현금흐름이 적자면 열리지 않는다. 경쟁사 스카우트 제안 같은 직원 이벤트도 생긴다' },
  ],
  midGoals: [
    { id: 'aged3_sold', byMonth: 72, title: '3년 숙성 위스키를 판다', rewardAwareness: 0.03 },
    { id: 'commission_done', byMonth: 108, title: '블렌딩 의뢰 1건 성사', rewardAwareness: 0.03 },
    { id: 'export_open', byMonth: 132, title: '수출 시장 1곳 진출', rewardAwareness: 0.03 },
    { id: 'revenue_8', byMonth: 156, title: '연 매출 8억(최근 12개월)', rewardAwareness: 0.03 },
  ],
  // ───── 새 캠페인(v16, F5a — [결정 #311·#316·#319·#321·#322], 명세 architecture §10.10 P-ARCH-57 · MKT mkt-stage-t §7) ─────
  // 수출(84개월)·상세 HR(120개월) 해금은 1.0으로(#311): 시작 잠금을 단계가 풀지 않는다 — 코드 삭제 0. 치환 #319: 대형 유통 납품 · 12년 후보 통 3개. #316: 핵심 전문가 1인
  // 입지: `site`를 비워 지역 기본 입지(경기)로 시작한다 — 사업 계획서 화면에 입지 선택이 없어 사실상 고정이다(y7_retail은 경기 `deals: ['retail']`에서만 뜻이 있다 — F5a 확인 ③)
  stagesV16: [
    // [결정 #412] 직원 상호작용(#409 · 오너 "(나) 교육·해고 / (다) 직원마다 분기에 한 번 맡길 일") — 채용 · 사기(`system:hr`)는 잠근 채, 교육 · 해고 · 맡길 일만 연다.
    // 12개월 `[튜닝]` — 첫해는 배우는 해. 새 id라 이미 지난 세이브도 다음 틱에 열린다(y5_finish와 같은 방식). 하나뿐인 디스틸러는 해고할 수 없다(actions.mgt fire)
    { id: 'y1_staff', month: 12, title: '2년 차 — 직원에게 일을 맡기고, 가르치고, 내보낼 수 있다',
      unlock: ['action:trainStaff', 'action:fire', 'action:assignStaffTask'],
      text: '직원 탭에서 사람마다 이번 분기에 맡길 일을 고른다(분기에 한 번, 고르지 않으면 지난 일을 이어 한다). 교육은 가르칠 능력치를 골라 월급 2개월 치를 낸다(같은 사람은 1년에 한 번). 내보내면 위로금 1개월 치 — 새 판에서는 다시 뽑을 수 없다' },
    { id: 'y5_market', month: 60, title: '6년 차 — 시장이 움직이고, 의뢰가 들어온다',
      unlock: ['system:events', 'system:commissions', 'action:delegateBlend', 'action:labAnalyze', 'facility:facility_storm', 'facility:facility_snow', 'facility:facility_heating', 'facility:facility_dehumid'],
      text: '랜덤 이벤트(재해·원재료 값·트렌드·평론가 방문)가 시작되고, 블렌딩 테이블 탭에서 평론가·바이어의 블렌딩 의뢰를 받을 수 있다. 재해에 대비한 방재 설비(배수·제설·난방·제습)도 지을 수 있다' },
    // [결정 #345 ②] 피니싱(GAP-PROD-4) — 시작 잠금 `action:transferCask`를 연다. **새 id**인 까닭: 잠금은 세이브(`scenario.locked`)에 복사돼 있고,
    // 이미 지난 단계(y5_market)에 키를 더해도 `stagesDone`에 있어 열리지 않는다 → 새 id면 그 달이 지난 세이브도 다음 달 틱에 열린다(마이그레이션 없음).
    // 여는 달 60 = 실험실 분석(y5_market)과 함께 — 피니싱하면 샘플 기록이 비워진다 `[결정 #354]`. 옛 판(`stages`)에는 없다(X0L 바이트 동일)
    { id: 'y5_finish', month: 60, title: '6년 차 — 익은 원액을 시즈닝 통으로 옮겨 마무리할 수 있다(피니싱)',
      unlock: ['action:transferCask'],
      text: '증류소 탭 「숙성 중인 캐스크」에서 통마다 [피니싱]을 누르면 익은 위스키를 빈 셰리 · 버번 시즈닝 통으로 옮겨 "셰리 캐스크 피니시"처럼 표기해 팔 수 있다. 권장 3~24개월, 한 번만. 옮긴 통은 샘플 기록이 비워진다 — 병입 전에 다시 떠야 품질을 안다. 셰리 벗은 나무가 강해 오래 두면 12년 탄닌 감점이 커진다' },
    // #319 치환: 옛 y7_export(수출) 자리 — 대형 유통 납품(경기 입지 대표 거래, deals.ts). 수치는 RETAIL_DEAL 그대로 [튜닝]. "늘 받기" 지배 여부는 F7
    { id: 'y7_retail', month: 84, title: '8년 차 — 대형 유통이 납품을 제안한다',
      unlock: ['system:siteDeals', 'action:acceptRetail', 'action:cancelRetail'],
      text: '원액 B2B 탭에서 대형 유통의 납품 제안을 받을 수 있다. 출고가의 80%에 매달 정해진 병 수를 보내고 대금은 2개월 뒤에 받는다. 매대 노출로 인지도는 빨리 오르지만 계약 중에는 숙성 위스키의 프리미엄 매력이 깎이고, 못 채우면 병당 위약금을 문다 — 보상이 아니라 맞바꿈이다' },
    // [결정 #462 R2 `[잠정]` — midgame.md M2 · 측정 docs/design/mgt-r1r2.md] VIP 라운지 해금 108 → 84(옛 y9_casks에서 뗌). **새 id**인 까닭은 y5_finish와 같다 — 84 ~ 108개월 세이브도 다음 달 틱에 열린다.
    // 108개월이 지난 세이브는 이미 열려 있어 잠금은 그대로이고, 다음 틱에 「새 기능 열림」 메모 한 줄만 붙는다. 값 · 효과는 market.ts visitor_vip 그대로 [튜닝]
    { id: 'y7_vip', month: 84, title: '8년 차 — VIP 라운지를 지을 수 있다',
      unlock: ['facility:visitor_vip'],
      text: 'VIP 테이스팅 라운지(2억 · 월 400만, 짓는 데 6개월)는 비지터 센터 베이직이 있어야 짓는다. 관광 매출과 인지도 · 입소문을 산다 — 후반 목표 「최근 12개월 관광 매출 3억」도 이때부터 보인다' },
    { id: 'y9_casks', month: 108, title: '10년 차 — 숙성 통을 사려는 곳이 생긴다',
      unlock: ['system:caskBids', 'action:acceptCaskBid'],
      text: '독립 병입자(IB)가 3년 이상·품질 65 이상 통을 현물가의 1.35배에 사겠다고 가끔 제안한다(원액 B2B 탭, 2개월 안에 답). 병입해 팔 때보다는 싸서 다 못 팔 통에만 이득이고, 팔면 12년 승리 후보 통이 줄 수 있다' },
    // #316 핵심 전문가 1인: 옛 y11_people(상세 HR) 자리 — 후보 3명 중 1명을 1회 고른다(안 고를 수도). 행동 `pickSpecialist`·후보 생성은 MGT(actions.mgt·hr.ts). system:hr·hire·fire는 잠긴 채
    { id: 'y11_specialist', month: 120, title: '11년 차 — 핵심 전문가 한 사람을 들일 수 있다',
      unlock: ['action:pickSpecialist'],
      text: '직원 탭에서 숙성고 매니저·마스터 블렌더·영업 중 한 사람을 고른다(한 번만, 안 고를 수도 있다). 숙성고 매니저는 누수·오염을 줄여 12년 후보 통을 지키고, 마스터 블렌더는 샘플링과 원액 읽기를, 영업은 국내 판로를 넓힌다' },
  ],
  midGoalsV16: [
    { id: 'aged3_sold', byMonth: 72, title: '3년 숙성 위스키를 판다', rewardAwareness: 0.03 },
    { id: 'commission_done', byMonth: 108, title: '블렌딩 의뢰 1건 성사', rewardAwareness: 0.03 },
    // #319 치환: 옛 export_open 자리 — 12년 후보 통 3개(자가 몰트, 목재 108개월↑ = 안내 지평 36). 판정 progress.ts midGoalMet('reserve_casks')
    { id: 'reserve_casks', byMonth: 132, title: '12년 후보 통 3개 확보 — 자가 몰트, 목재 숙성 9년 넘게', rewardAwareness: 0.03 },
    { id: 'revenue_8', byMonth: 156, title: '연 매출 8억(최근 12개월)', rewardAwareness: 0.03 },
  ],
  // [#388 ① G3] 후반 목표 사다리 — ARCH · MGT 맞춤 목록(endgame.md §7.2, 2026-11-24). 문턱 [튜닝 — 단계 T]. 판정 MGT(lateGoals.ts lateGoalMet)
  lateGoalsV16: [
    { id: 'ladder_mid', opens: { month: LADDER_MID_WINDOW.opens }, checkFrom: LADDER_MID_WINDOW.checkFrom, byMonth: LADDER_MID_WINDOW.byMonth, title: '숙성고 5 ~ 9년 띠 6통 — 12년 뒤를 이을 원액', hint: '12년만 보고 통을 비우지 말고 지금 넣은 통을 남겨 둔다(통입 · 통 사기)' },
    { id: 'lounge_3', opens: { month: 84 }, byMonth: 168, title: 'VIP 라운지 — 최근 12개월 관광 매출 3억', hint: 'VIP 테이스팅 라운지(설비)를 짓는다' },
    { id: 'flagship_300', opens: 'win', title: '12년 싱글 몰트 누적 300병 출하', hint: '12년 후보 통을 지키고 자동 채우기 연수 보호를 쓴다' },
    { id: 'aged15_sold', opens: 'win', title: '15년 싱글 몰트 첫 출하', hint: '15년까지 묵힐 통을 보호 태그로 묶는다' },
    { id: 'aged18_sold', opens: { after: 'aged15_sold' }, title: '18년 싱글 몰트 첫 출하', hint: '18년까지 묵힐 통을 남긴다' },
  ],
  // #321 대안 ⓐ: 「해외 바이어 문의」(수출 주문 300병)는 새 캠페인에서 잠근다 — events.ts eligibleAt가 `event:<id>` 키를 본다. 옛 판·샌드박스는 키가 없어 불변
  // P-MGT-63 (b): 「대형 블렌더 장기 계약 제안」도 잠근다 — 계약 받기(`action:acceptContract` · `system:contracts`)가 v16 내내 잠겨 있어 [계약] 버튼이 늘 실패했다(9차 81 · 110개월째). 이벤트별 난수 스트림이라 다른 이벤트의 확률은 그대로 — 다만 월 상한 안의 빈 자리를 다른 이벤트가 받고 nid가 당겨져 결과는 달라진다
  // [결정 #412] 직원 교육 · 맡길 일은 2년 차 단계(y1_staff)가 연다 — 옛 판은 키가 없어 불변(교육은 옛 판에서 `system:hr`이 막는다). 해고(`action:fire`)는 공통 잠금에 있다
  lockedV16: ['event:export_inquiry', 'event:mega_contract', 'action:trainStaff', 'action:assignStaffTask'],
  // #311·#322: 그레인(기본 블렌드 재료) 포함 — 그레인 프리셋(PROD P-PROD-57)은 v16 새 판에만 뒤에 이어 붙인다(옛 레시피 id 보존)
  kindsV16: ['soju', 'malt', 'grain'],
  defaultTier: 'micro',
  tiers: [
    {
      // #139(A1+C): 관리비 절반 → #190(2차 MVP 플레이테스트 2026-11-08, 오너 선택): 500만 → 300만. 숙성고 용량은 #137 압박용 [튜닝]
      id: 'micro', nameKo: '소규모 크래프트', tagline: '고정비가 가장 낮다. 대신 숙성고가 작아 중반부터 공간이 모자란다',
      equity: 500_000_000, overheadPerMonth: 3_000_000, warehouseBase: 90,
      staff: [FOUNDING_SALES],
      funding: { offers: ['kr_regional', 'kr_startup', 'facility'], max: 500_000_000 },
    },
    {
      // 값은 생존 실험으로 정한 임시값 [튜닝] — mvp.md §6.3
      id: 'standard', nameKo: '중소형 표준', tagline: '표준 숙성고·보통 고정비. 거치 기간이 끝날 때쯤 위스키 매출로 상환을 버텨야 한다',
      equity: 800_000_000, overheadPerMonth: 10_000_000, warehouseBase: 150,
      staff: [FOUNDING_SALES],
      funding: { offers: ['kr_regional', 'kr_startup', 'facility'], max: 1_000_000_000 },
    },
    {
      // 국내 점유 상한 때문에 MVP에서는 함정이다 → 수출·대형 원액 계약 업데이트 때 연다 (#140). 값은 자리표시
      id: 'commercial', nameKo: '대규모 상업', tagline: '막대한 자본과 고정비 — 글로벌 시장에 물량을 밀어내는 스케일업',
      locked: { reason: '글로벌 수출 업데이트 때 해금' },
      equity: 5_000_000_000, overheadPerMonth: 30_000_000, warehouseBase: 600,
      staff: [FOUNDING_SALES],
      funding: { offers: ['kr_regional', 'kr_startup', 'facility'], max: 1_500_000_000 },
    },
  ],
};

export const SCENARIOS: Record<string, ScenarioDef> = { [MVP_KR.id]: MVP_KR };

/** 시나리오의 잠금 키 전체 (주종 키 포함). v16 새 판은 `kindsV16`(있으면)으로 주종 키를 만들고 `lockedV16`을 더한다 — 옛 판(`legacy-v15`)은 옛 값 그대로 */
export const scenarioLockedKeys = (d: ScenarioDef, rules: 'legacy-v15' | 'v16' = 'v16'): string[] => {
  const v16 = rules !== 'legacy-v15';
  const kinds = (v16 && d.kindsV16) || d.kinds;
  return [...d.locked, ...((v16 && d.lockedV16) || []), ...ALL_KINDS.filter((k) => !kinds.includes(k)).map((k) => `kind:${k}`)];
};
/** 이 규칙 묶음이 쓰는 단계·중반 목표 (v16은 `*V16`이 있으면 그것, 없으면 옛 배열) */
export const stagesForRules = (d: ScenarioDef, rules: 'legacy-v15' | 'v16'): ScenarioStage[] => (rules !== 'legacy-v15' && d.stagesV16) || d.stages || [];
export const midGoalsForRules = (d: ScenarioDef, rules: 'legacy-v15' | 'v16'): MidGoalDef[] => (rules !== 'legacy-v15' && d.midGoalsV16) || d.midGoals || [];
