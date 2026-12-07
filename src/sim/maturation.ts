import { CASKS, NON_WOOD_VESSEL, SEASONING_EXTRACT, WOOD_EXTRACT } from './content/catalog';
import { BOURBON_ESTER, SHERRY_BIND } from './stillShape'; // [결정 #422 (b) · #430]
import { clamp, clampFlavor } from './flavor';
import type { AxisId, Cask, CaskTypeId, Flavor, LossKind, MonthReport, SpiritLot, VesselMaterial } from './types';

// 숙성 모델 (PRD §5.3, flavor-model §4.5). 수치 [튜닝].

/** 레어 캐스크 추출 배수 — blendTable.RARE.extractBoost와 같은 값(순환 참조를 피해 여기 둔다) */
export const RARE_EXTRACT_BOOST = 1.3;

/** 200L 배럴 기준, 10°C에서의 월 증발률 (스코틀랜드형 기후에서 연 약 2%) */
export const R0_EVAP = 0.001684;
/** 숙성(추출·제거) 속도의 온도 민감도 */
const TEMP_K = 0.06;
/** 증발의 온도 민감도 — 스코틀랜드 연 약 2%, 대만(이란) 연 약 12%가 되도록 보정 (v0.8).
 *  대만은 연 10~15%(카발란 관련 보도), 8~12%라는 자료도 있음. 한국은 "연 10% 가까이"라는 2차 자료가 있으나 모델은 약 5~6% [확인 필요] */
const EVAP_TEMP_K = 0.13;

export interface Climate { tempC: number; humidity: number }

export const sizeFactor = (sizeL: number) => Math.cbrt(200 / sizeL);
export const tempFactor = (tempC: number) => Math.exp(TEMP_K * (tempC - 10));
export const evapTempFactor = (tempC: number) => Math.exp(EVAP_TEMP_K * (tempC - 10));

/** 습도에 따른 증발 증기의 알코올 비율 배수: >1이면 도수 하락 (결정 #67)
 *  60% 근처에서 중립. 70%↑ 습하면 알코올이 더 날아가 도수가 빨리 떨어지고, 50%↓ 건조하면 물이 더 날아가 도수가 오른다 */
export const humidityK = (humidity: number) => clamp(1 + 0.012 * (humidity - 60), 0.6, 1.5);

/** 습도에 따른 증발량(액량) 배수: 습하면 덜 줄고 건조하면 더 준다 */
export const humidityVolumeFactor = (humidity: number) => clamp(1 - 0.01 * (humidity - 60), 0.7, 1.3);

/** 통에 남길 수 있는 가장 적은 원액(L) — 이보다 적으면 비운다(병입·핸드필·숙성 틱 공통, C-PROD-1) */
export const MIN_CASK_VOLUME_L = 1;

export function evaporate(volumeL: number, abv: number, rate: number, humidity: number): { volumeL: number; abv: number; lostL: number } {
  // 빈 원액(샘플이 0L까지 깎은 통 등)은 0÷0으로 도수가 NaN이 되어 보관비·현금까지 번졌다(C-PROD-1) — 양이 없으면 그대로 둔다
  if (!(volumeL > 0)) return { volumeL: 0, abv, lostL: 0 };
  const lostL = volumeL * rate * humidityVolumeFactor(humidity);
  const alpha = Math.min(0.97, abv * humidityK(humidity));
  const newVol = volumeL - lostL;
  const newAbv = clamp((volumeL * abv - lostL * alpha) / newVol, 0, 0.97);
  return { volumeL: newVol, abv: newAbv, lostL };
}

export interface MatureOptions {
  /** 숙성고 매니저 환경통제 스탯(0~100) — 증발 최대 20% 감소 */
  control: number;
  /** 이벤트 보정 (폭염 등) */
  evaporationFactor?: number;
}

/** 캐스크 1개월 숙성. 새 Cask를 반환 */
export function matureCask(cask: Cask, climate: Climate, opts: MatureOptions): { cask: Cask; lostL: number } {
  const lot = cask.contents;
  if (!lot) return { cask, lostL: 0 };
  const sf = sizeFactor(cask.sizeL);
  const tf = tempFactor(climate.tempC);
  const rate = R0_EVAP * evapTempFactor(climate.tempC) * sf * (1 - 0.2 * (opts.control / 100)) * (opts.evaporationFactor ?? 1);
  const evap = evaporate(lot.volumeL, lot.abv, rate, climate.humidity);
  const m = sf * tf;
  // 레어 캐스크(결정 #124 P8)는 목재 추출이 남달리 강하다 — 진한 프로파일, 육각형의 꼭짓점
  const act = cask.activity * (cask.rare ? RARE_EXTRACT_BOOST : 1);
  const f: Flavor = { ...lot.flavor };
  const bump = (k: AxisId, amount: number, cap = 100) => {
    const cur = f[k] ?? 0;
    f[k] = cur + amount * Math.max(0, 1 - cur / cap);
  };

  // ① 제거
  const d = 0.012 * m * (0.5 + 0.125 * cask.char) * (0.4 + 0.6 * Math.min(1, act));
  f.sulfur_meaty = (f.sulfur_meaty ?? 0) * (1 - d * 1.5);
  f.harshness = (f.harshness ?? 0) * (1 - d);
  f.cereal = (f.cereal ?? 0) * (1 - d * 0.3);
  f.solvent = (f.solvent ?? 0) * (1 - d * 0.5);
  f.feinty = (f.feinty ?? 0) * (1 - d * 0.2);
  // 습도와 질감: 습하면 부드러워지고(자극 추가 감소), 건조하면 도수가 올라 스파이시한 타격감이 커진다
  if (climate.humidity > 70) f.harshness = (f.harshness ?? 0) * (1 - d * 0.02 * (climate.humidity - 70));
  else if (climate.humidity < 50) {
    f.harshness = (f.harshness ?? 0) + 0.15 * m * (50 - climate.humidity) / 10;
    f.wood_spice = (f.wood_spice ?? 0) + 0.1 * m * (50 - climate.humidity) / 10;
  }

  // ② 추출 (목재 + 시즈닝)
  for (const [k, v] of Object.entries(WOOD_EXTRACT[cask.wood]) as [AxisId, number][]) bump(k, v * act * m);
  const seasoningType = CASKS[cask.typeId].seasoningType;
  // 피니싱 캐스크의 시즈닝 향은 초기에 빠르게 옮겨 오고 이후 둔화한다 (PRD §5.2, #158). 첫 통입은 그대로(×1)
  const fin = finishOf(lot);
  const seasonK = fin ? FINISH.seasoningBoost * Math.exp(-fin.months / FINISH.tauMonths) : 1;
  for (const [k, v] of Object.entries(SEASONING_EXTRACT[seasoningType]) as [AxisId, number][]) bump(k, v * cask.seasoning * m * seasonK);

  // ③ 반응 (시간 비례 — 크기와 무관)
  const months = lot.oakMonths + 1;
  bump('fresh_fruit', 0.12, 80);
  bump('floral', 0.05, 80);
  bump('integration', 0.9);
  if (months > 96) bump('nutty_rancio', 0.15);
  // [결정 #422 (b)] 셰리 × 미티 반응 — 형태를 고른 증류기 원액만(공개 필드 `stillShape`가 있을 때). 세기 ρ는 원액 바디(참값), σ는 통 시즈닝이 남은 몫
  if (lot.stillShape && seasoningType === 'sherry' && months > SHERRY_BIND.fromMonths) {
    const rho = Math.min(1, Math.max(0, ((f.body ?? 0) - SHERRY_BIND.bodyFrom) / SHERRY_BIND.bodySpan));
    const def = CASKS[cask.typeId];
    const sigma = def.seasoning > 0 ? Math.min(1, cask.seasoning / def.seasoning) : 0;
    if (rho > 0 && sigma > 0) {
      f.oak_tannin = Math.max(0, (f.oak_tannin ?? 0) - SHERRY_BIND.tanninPerMonth * rho * sigma);
      bump('integration', SHERRY_BIND.integrationPerMonth * rho * sigma);
    }
  }
  // [결정 #430] 버번 × 에스테르 반응 — 형태를 고른 증류기의 가벼운 원액만(바디가 낮을수록). 버번 시즈닝 통 · 6년 뒤
  if (lot.stillShape && seasoningType === 'bourbon' && months > BOURBON_ESTER.fromMonths) {
    const lam = Math.min(1, Math.max(0, (BOURBON_ESTER.bodyTo - (f.body ?? 0)) / BOURBON_ESTER.bodySpan));
    if (lam > 0) {
      bump('fresh_fruit', BOURBON_ESTER.fruitPerMonth * lam, 80);
      bump('floral', BOURBON_ESTER.floralPerMonth * lam, 80);
      bump('integration', BOURBON_ESTER.integrationPerMonth * lam);
    }
  }
  if ((cask.wood === 'korean_oak' || cask.wood === 'mizunara') && months > 72) bump('incense', cask.wood === 'mizunara' ? 0.18 : 0.12);

  // 증발로 LPA가 줄면 남은 원액의 LPA당 원가가 오른다
  const oldLPA = lot.volumeL * lot.abv;
  const newLPA = evap.volumeL * evap.abv;
  const costPerLPA = newLPA > 0 ? (lot.costPerLPA * oldLPA) / newLPA : lot.costPerLPA;
  const contents: SpiritLot = { ...lot, volumeL: evap.volumeL, abv: evap.abv, flavor: clampFlavor(f), oakMonths: months, costPerLPA };
  return { cask: { ...cask, contents }, lostL: evap.lostL };
}

/**
 * 손실 사건 기록 (F2 R5, [결정 #323]) — 통·구성 원액마다가 아니라 **그달 × 종류 합계**로 `report.lossEvents`에 쌓는다. 기록만(판 결과·난수 불변).
 * `costKRW`는 손실과 함께 나간 원가 — 원가가 남는 손실(증발·누수·이동 보존)은 0. 결산이 있는 틱 안 지점만 부른다(행동 단계 손실은 쌓을 결산이 없다)
 */
export function recordLoss(report: Pick<MonthReport, 'lossEvents'>, kind: LossKind, lpa: number, costKRW = 0): void {
  if (!(lpa > 0)) return;
  const list = report.lossEvents ?? (report.lossEvents = []);
  const e = list.find((x) => x.kind === kind);
  if (e) { e.lpa += lpa; e.costKRW += costKRW; } else list.push({ kind, lpa, costKRW });
}

/** 용기 재질 — 콘텐츠에 없으면 나무 (S-10) */
export const vesselMaterial = (cask: Pick<Cask, 'typeId'>): VesselMaterial => CASKS[cask.typeId]?.material ?? 'wood';

/** 숙성 용기 1개월 (틱 3단계의 입구, S-10) — 나무는 matureCask, 그 밖의 재질은 matureNonWood.
 *  **원장(F2 `components`)은 여기서 갱신하지 않는다** — 이 파일이 ledger.ts를 불러오면 순환(ledger → progress → blending → blendTable → 여기)으로 모듈 초기화 순서가 깨진다.
 *  게임 상태의 통을 숙성시키는 유일한 호출부 `warehouse.ts runMaturation`이 지점 7·8을 맡는다(브로커 매입 전 숙성·경제 미리보기는 원장이 없는 가상 통) */
export function matureVessel(cask: Cask, climate: Climate, opts: MatureOptions): { cask: Cask; lostL: number } {
  const material = vesselMaterial(cask);
  return material === 'wood' ? matureCask(cask, climate, opts) : matureNonWood(cask, material, climate, opts);
}

/**
 * 나무가 아닌 용기(옹기·스테인리스 휴지) 1개월 (#161, flavor-model §4.5.1) — 나무의 ②추출 없이 ①제거·③반응만.
 * 제거는 크기·온도를 타고(m), 반응은 시간 비례다(나무와 같은 구조). 증발은 재질 배수.
 * oakMonths는 늘지 않고 restMonths가 는다 — 위스키 법정 숙성(나무통)에 안 들어간다
 */
export function matureNonWood(cask: Cask, material: Exclude<VesselMaterial, 'wood'>, climate: Climate, opts: MatureOptions): { cask: Cask; lostL: number } {
  const lot = cask.contents;
  if (!lot) return { cask, lostL: 0 };
  const v = NON_WOOD_VESSEL[material];
  const sf = sizeFactor(cask.sizeL);
  const rate = R0_EVAP * evapTempFactor(climate.tempC) * sf * v.evapFactor * (1 - 0.2 * (opts.control / 100)) * (opts.evaporationFactor ?? 1);
  const evap = rate > 0 ? evaporate(lot.volumeL, lot.abv, rate, climate.humidity) : { volumeL: lot.volumeL, abv: lot.abv, lostL: 0 };
  const f: Flavor = { ...lot.flavor };
  const bump = (k: AxisId, amount: number, cap = 100) => {
    const cur = f[k] ?? 0;
    f[k] = cur + amount * Math.max(0, 1 - cur / cap);
  };
  // ① 제거 (숨쉬기·산화 — 나무보다 느리다)
  const d = v.removal * sf * tempFactor(climate.tempC);
  f.sulfur_meaty = (f.sulfur_meaty ?? 0) * (1 - d * 1.5);
  f.harshness = (f.harshness ?? 0) * (1 - d);
  f.solvent = (f.solvent ?? 0) * (1 - d * 0.5);
  f.feinty = (f.feinty ?? 0) * (1 - d * 0.2);
  // ③ 반응 (시간 비례)
  bump('fresh_fruit', v.fruit, 80);
  bump('floral', v.floral, 80);
  bump('integration', v.integration);
  const oldLPA = lot.volumeL * lot.abv;
  const newLPA = evap.volumeL * evap.abv;
  const costPerLPA = newLPA > 0 ? (lot.costPerLPA * oldLPA) / newLPA : lot.costPerLPA;
  const contents: SpiritLot = { ...lot, volumeL: evap.volumeL, abv: evap.abv, flavor: clampFlavor(f), restMonths: (lot.restMonths ?? 0) + 1, costPerLPA };
  return { cask: { ...cask, contents }, lostL: evap.lostL };
}

/** 스테인리스 탱크 보관 원액: 천천히 안정화 */
export function restLot(lot: SpiritLot): SpiritLot {
  const f: Flavor = { ...lot.flavor };
  f.integration = Math.min(25, (f.integration ?? 0) + 0.5);
  f.harshness = (f.harshness ?? 0) * 0.985;
  return { ...lot, flavor: clampFlavor(f) };
}

/** 캐스크를 비울 때: 재사용 시 활성도·시즈닝 감소 */
/** 통을 비울 때 활성도·시즈닝에 곱하는 값 — 다시 채운 통은 추출이 약해진다(1.0 → 0.6 → 0.36 …). 12년 탄닌 전망(warehouse.ts tanninOutlook)·화면 설명이 함께 쓴다 (P-PROD-66, 결정 #339) */
export const EMPTY_ACTIVITY_FACTOR = 0.6;
export const EMPTY_SEASONING_FACTOR = 0.35;
export function emptyCask(cask: Cask): Cask {
  // 오염 통은 비우면서 오염이 드러난다(재탄화로 제거). 숙성고 자리도 비운다
  return { ...cask, contents: undefined, filledMonth: undefined, slot: undefined, samples: undefined, sampleLog: undefined, labAnalyzed: undefined, rare: undefined, rareKnown: undefined, handfill: undefined, activity: cask.activity * EMPTY_ACTIVITY_FACTOR, seasoning: cask.seasoning * EMPTY_SEASONING_FACTOR, ...(cask.contamination ? { contaminationKnown: true } : {}) };
}

/** [결정 #393 N1] 리필(한 번 쓴 통)로 도착한 새 통의 상태 — 채웠다 뺀 통(`emptyCask`)과 같은 계수 · 1회 사용 */
export const refillState = (c: Pick<Cask, 'activity' | 'seasoning'>): Pick<Cask, 'activity' | 'seasoning' | 'fills'> =>
  ({ activity: c.activity * EMPTY_ACTIVITY_FACTOR, seasoning: c.seasoning * EMPTY_SEASONING_FACTOR, fills: 1 });

/** 재탄화: 활성도 0.7까지 회복 (시즈닝은 회복 안 됨). 최대 2회 */
export const MAX_RECHAR = 2;
export function recharCask(cask: Cask): Cask {
  // 재탄화는 내벽을 다시 태워 TCA·곰팡이 오염층도 없앤다
  if (cask.contamination) cask = { ...cask, contamination: undefined, contaminationKnown: undefined };
  return { ...cask, activity: Math.max(cask.activity, 0.7), char: 4, recharCount: cask.recharCount + 1 };
}

// ───────────── 피니싱 (PRD §5.2, 결정 #49·#143 자리 → 규칙 #158) ─────────────
// 숙성 중인 원액을 시즈닝 캐스크(버번·셰리)로 옮겨 마무리한다. 원액이 이력(caskHistory)을 들고 다니고, 숙성 연수는 최초 통입 기준(oakMonths 그대로).
// 과하게 오래 두면 시즈닝 향이 한 축을 덮어 복합성·축 상한 감점으로 품질이 내려간다 — 따로 감점 규칙을 두지 않는다(오너 결정 2026-11-06)

export const FINISH = {
  /** 옮길 때 원액 손실 비율 — 0.75% (#158, PRD §5.2) `[튜닝]` */
  lossShare: 0.0075,
  /** 피니싱 첫 달의 시즈닝 전이 배수와 감쇠 시간(개월) — 배수 × exp(−지난 개월/τ). 합계는 약 배수 × τ개월치 `[튜닝]` */
  seasoningBoost: 2.5,
  tauMonths: 6,
  /**
   * 권장 기간 (화면 안내 전용 — 규칙은 읽지 않는다). [결정 #448] 3 ~ 24 → 3 ~ 6개월: 표기(×1.08)는 3개월부터 붙고 시즈닝 향은 처음 몇 달에 대부분 옮겨 온다.
   * 품질은 4년 넘은 원액이면 3 ~ 6개월이 꼭대기, 더 어린 원액도 12개월을 넘기면 내려간다(`docs/design/prod-finishing.md` §2.4 · `scripts/experiments/prod-finish-sweep.ts`)
   */
  recommendedMonths: [3, 6] as const,
  /** [결정 #448] 「너무 길다」 경고(할 일 `finish-long` · 통 표 붉은 표시) 문턱 — 권장 상한(6)과 따로 둔다. 6 ~ 12개월은 「권장 밖」 표시만 */
  longWarnMonths: 12,
  /** 기본 = 1회 피니싱. 더블·트리플 캐스크는 테크 WHI-3 해금 후 (#49) */
  maxFinishes: 1,
};

/** 피니싱에 쓸 수 있는 캐스크 — 버번·셰리 시즈닝 통 (#49). 시즈닝 없는 신품 참나무·미즈나라·이국 시즈닝은 테크 WHI-3 뒤 */
export const canFinishInto = (typeId: CaskTypeId): boolean => CASKS[typeId]?.seasoningType !== 'none';

/** 라벨 문구 — "셰리 캐스크 피니시" */
/** 피니시 표기의 술 이름 — 통이 전에 담았던 술(#355: 셰리 · 버번 둘만이던 것을 종류별로. 그대로 두면 와인 통 피니시가 "버번"으로 찍힌다) */
const FINISH_NAME: Record<string, string> = { bourbon: '버번', sherry: '셰리', wine: '와인', port: '포트' };
export const finishLabel = (typeId: CaskTypeId): string => `${FINISH_NAME[CASKS[typeId].seasoningType] ?? CASKS[typeId].nameKo} 캐스크 피니시`;

/** 피니싱 중(또는 마친) 원액의 마지막 구간 — 캐스크 종류와 그 통에서 지난 개월. 피니싱하지 않았으면 null */
export function finishOf(lot: Pick<SpiritLot, 'caskHistory' | 'oakMonths'>): { typeId: CaskTypeId; months: number } | null {
  const h = lot.caskHistory;
  if (!h || h.length < 2) return null;
  const closed = h.slice(0, -1).reduce((t, x) => t + x.months, 0);
  return { typeId: h.at(-1)!.typeId, months: Math.max(0, lot.oakMonths - closed) };
}

/** 지금까지 한 피니싱 횟수 */
export const finishCount = (lot: Pick<SpiritLot, 'caskHistory'>): number => Math.max(0, (lot.caskHistory?.length ?? 1) - 1);

/**
 * 옮긴 뒤의 이력 — 지금 구간을 닫고(개월 확정) 새 구간을 연다. 이력이 없으면 첫 통입 구간부터 만든다
 * (첫 구간의 시작 달 = 지금 달 − 숙성 개월, 매입 원액처럼 통입 달을 모르는 경우도 같은 식)
 */
export function historyAfterTransfer(lot: Pick<SpiritLot, 'caskHistory' | 'oakMonths'>, fromType: CaskTypeId, toType: CaskTypeId, month: number, fromId?: string, toId?: string): NonNullable<SpiritLot['caskHistory']> {
  // [결정 #391] 구간마다 통 id를 남긴다(선택 필드 — 없으면 옛 이력 그대로). 첫 구간은 이력이 없을 때만 만들므로 그때만 fromId를 적는다
  const h = lot.caskHistory?.length ? lot.caskHistory.map((x) => ({ ...x })) : [{ typeId: fromType, fromMonth: month - lot.oakMonths, months: 0, ...(fromId ? { caskId: fromId } : {}) }];
  const closed = h.slice(0, -1).reduce((t, x) => t + x.months, 0);
  h[h.length - 1]!.months = Math.max(0, lot.oakMonths - closed);
  h.push({ typeId: toType, fromMonth: month, months: 0, ...(toId ? { caskId: toId } : {}) });
  return h;
}
