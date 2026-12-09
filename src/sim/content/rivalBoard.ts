// 업계 순위 — 가상의 국내 크래프트 증류소 ([결정 #468] · P-REV-5, 파트 META — 검토 세션 초안 #1342 `abdc47c`에서 옮김)
// 화면 · 문구만이다: 시장 몫은 rivals.ts rivalShare()가 그대로 0을 돌려준다 → 수요 · 판매 · 봇 결과에 닿지 않는다.
// 이름은 모두 가상이다(실명 정책 #44의 바깥). 실존 상표와 겹치는지는 따로 확인하지 않는다(오너 2026-12-07, 검토 세션 — 번호는 PM).
// 달(month)은 게임 시작부터 센 개월 · 매출은 「최근 12개월 매출」(억 원)의 기준점이다 — 사이 달은 직선으로 잇는다 `[튜닝]`.
// 기준점은 10차 사람 판(표준 · 경기) 연 매출(6년 차 7.6억 · 12년 차 14.4억)을 가운데에 두도록 잡았다.

export interface RivalNews {
  /** 이 달부터 보인다 */
  month: number;
  text: string;
}

export interface RivalDef {
  id: string;
  nameKo: string;
  /** 어디 · 어떤 곳인가 — 한 줄 */
  place: string;
  /** 게임 시작 해 기준 창업 해 차이(음수 = 먼저 시작) */
  foundedOffsetYears: number;
  /** [달, 최근 12개월 매출(억 원)] — 달 오름차순 */
  revenue: [number, number][];
  news: RivalNews[];
  /** 이 달부터 순위에서 빠진다(인수 · 폐업) */
  leavesAt?: number;
}

export const RIVALS: RivalDef[] = [
  {
    id: 'cheongram',
    nameKo: '청람 증류소',
    place: '강원 산골 · 업계 맏형',
    foundedOffsetYears: -8,
    revenue: [[0, 9], [36, 14], [72, 20], [120, 28], [180, 34]],
    news: [
      { month: 0, text: '8년 숙성 싱글 몰트를 정규 제품으로 냈다' },
      { month: 26, text: '10년 숙성 첫 출시 — 한정 2천 병이 사흘 만에 다 팔렸다' },
      { month: 50, text: '12년 숙성을 냈다 — 국내 크래프트 증류소 가운데 가장 먼저' },
      { month: 98, text: '두 번째 증류동을 지었다' },
      { month: 152, text: '18년 숙성 한정판 — 병당 120만 원' },
    ],
  },
  {
    id: 'saltijae',
    nameKo: '솔티재 증류소',
    place: '충남 · 같은 해 문을 연 이웃',
    foundedOffsetYears: 0,
    revenue: [[0, 0], [12, 0.3], [24, 1], [36, 2.5], [60, 5], [84, 7], [120, 8], [144, 9], [156, 13], [180, 15]],
    news: [
      { month: 3, text: '첫 증류를 시작했다' },
      { month: 38, text: '첫 3년 숙성 위스키를 냈다' },
      { month: 76, text: '6년 숙성을 냈다 — 「다음은 12년」이라고 밝혔다' },
      { month: 122, text: '10년 숙성을 냈다' },
      { month: 148, text: '12년 숙성 첫 출하' },
    ],
  },
  {
    id: 'seohaebaram',
    nameKo: '서해바람 몰트',
    place: '인천 섬 · 빠르게 큰 곳',
    foundedOffsetYears: -2,
    revenue: [[0, 1], [24, 4], [48, 9], [72, 12], [96, 10], [108, 6], [120, 3]],
    leavesAt: 126,
    news: [
      { month: 30, text: '2년 숙성 위스키로 편의점에 들어갔다' },
      { month: 60, text: '제2 증류소 착공을 발표했다' },
      { month: 100, text: '재고가 쌓여 반값 할인에 나섰다' },
      { month: 112, text: '직원 절반을 내보냈다' },
      { month: 126, text: '대형 주류 회사에 팔렸다' },
    ],
  },
  {
    id: 'dume',
    nameKo: '두메 증류소',
    place: '경북 산골 · 작은 농가 증류소',
    foundedOffsetYears: -3,
    revenue: [[0, 1.5], [60, 2.5], [120, 3.5], [180, 4.5]],
    news: [
      { month: 40, text: '마을 농가와 보리 계약 재배를 시작했다' },
      { month: 90, text: '증류소 견학이 주말마다 매진이다' },
      { month: 140, text: '10년 숙성 300병을 냈고 하루 만에 다 팔렸다' },
    ],
  },
  {
    id: 'hangyeol',
    nameKo: '한결 블렌디드',
    place: '경기 남부 · 원액을 사서 섞는 곳',
    foundedOffsetYears: -1,
    revenue: [[0, 3], [36, 5], [72, 7], [120, 8], [180, 9]],
    news: [
      { month: 20, text: '수입 원액 블렌디드를 냈다' },
      { month: 70, text: '「자체 증류기를 들일지 검토한다」고 밝혔다' },
      { month: 130, text: '국산 원액만 쓴 블렌디드를 냈다' },
    ],
  },
];

/** 매출 흔들림 `[튜닝]` — 판마다 고정 배수(±) · 해마다 배수(±). 시드에서 정해진다(세이브 필드 없음) */
export const RIVAL_NOISE = { perGame: 0.1, perYear: 0.05 };
