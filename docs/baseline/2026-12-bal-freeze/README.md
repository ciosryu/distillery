# 단계 T 수치 동결 · 기준선 (문턱 2 뒤 · 2026-12-10)

> BAL · **동결 기준 = main `ecb6623d`**(#1783 · #1785 머지). 값이 든 마지막 커밋은 `e489bd61`(#1781 — 문턱 2 값 PR #1769 · #1770 · #1781)이고, 그 뒤 `ecb6623d`까지 바뀐 파일은 `docs/STATUS.md` · `docs/baseline/2026-12-bal-gatel/README.md` · `scripts/experiments/mvp-human.ts`(#1783 늦은 판 도구 `LC=v16`)뿐이다 — `src/`는 두 커밋이 같다. 원자료는 `e489bd61`에서 쟀고, `ecb6623d`에서 바이트 같은지 §3.3에서 맞대었다. 이 PR은 기록만 한다(코드 · 수치 변경 없음).
> PROCESS §2 표 T 「수치 동결 + README 기준선 갱신」 · `late-game-gate.md` §12.3 순서(목록 고정 → **수치 동결** → 빌드 고정(PM) → …).

## 1. 동결이 뜻하는 것

- 동결 커밋의 `src/sim/` · `src/sim/content/`에 있는 `[튜닝]` 수치를 **기준선 값**으로 둔다. 이 뒤로 `[튜닝]` 값을 바꾸려면 ① 새 결정(오너) ② BAL 다시 재기(이 폴더의 명령 · 같은 시드로 전후 비교)가 함께 있어야 한다.
- 예외: 「명백한 붕괴」 수리(CLAUDE.md)는 만든 파트가 고치되, PR에 이 기준선 명령의 전후를 적는다. 출력이 바뀌면 BAL이 다시 잰다.
- 봇 · 측정 도구(`scripts/`)는 동결 대상이 아니다. 다만 아래 기준선 명령의 **기본 출력이 바뀌는** 도구 변경은 「끄면 바이트 같음」을 지킨다.

## 2. 동결 대상 — 단계 T에서 정한 값 (자리는 `ecb6623d` = `e489bd61` 기준)

| 값 | 동결 값 | 자리 | 결정 |
|---|---|---|---|
| S 순자산 문턱 · 표준 | 20.3억 | `src/sim/progress.ts:35` `GRADE.sNetWorthV16.standard` | [결정 #491] → #516 확정 |
| S 순자산 문턱 · 마이크로 | 26.8억 | 같은 줄 `.micro` | [결정 #517] |
| S 미룬 개월 k | 표준 0.25 · 마이크로 0.32억/월 | `progress.ts:43` `sDelayPerMonthV16` | [결정 #434] |
| S 품질 · 인지도 | 80 · 20% | `progress.ts` `GRADE` | [결정 #393] · #510 |
| 가격 정책 D 바닥 | 기준가 × 0.75 | `src/sim/pricePolicy.ts:68` `PRICE_POLICY.drainMin` | [결정 #505] → #514 확정 |
| Hard 인건비 | `laborMul` 1.05 · `wageDrift` 1.5 | `src/sim/content/difficulty.ts:42` · `:43` | [결정 #498] → #515 확정 |
| 수요 곡선 ρ · k | ρ 3 · `PRICE_CURVE.k` 1 | (지금 값 그대로) | [결정 #488] |
| 샌드박스 시작 현금 | 7억 | `src/sim/newGame.ts:25` `DEFAULT_STARTING_CASH` | [결정 #519] |

- 그 밖의 `[튜닝]` 수치(콘텐츠 · 규칙 상수)는 동결 커밋의 값 그대로가 기준선이다(목록은 코드 검색 `[튜닝]`).
- **`[잠정]` 표시가 남은 자리(BAL 몫 아님 · 1단계 항목 — [결정 #460]으로 오너가 확정 · 되돌림):** 운영 모드 72개월(`src/ui/newChoices.ts:18` · `App.tsx`) · 운영 모드 멈춤 셋(`src/sim/engine.ts:21` · `:62`) · 할 일 줄 수 · 오래된 줄(`src/ui/alerts.ts:385` · `:416`) · 소주 → 나무 통 안내 · 통 수(`AutoFill.tsx:16` · `actions.prod.ts:214`) · 블렌디드 자동 납품 맞춤([결정 #482] `pricePolicy.ts:132`) · VIP 84개월([결정 #462] R2 `content/scenarios.ts:189`) · 레시피 안 통 품질 sd([결정 #481] `productView.ts:17`). 동결은 이 값들도 지금 값으로 묶는다 — 바꾸면 위 §1 규칙.

## 3. 기준선 명령 · 원자료

### 3.1 무엇을 쟀나 (30개 · 모두 rc 0)

- 커밋 `e489bd61c953f48d93c1c843356df7a8fac57723` · 2026-12-10 05:53 ~ 06:33Z · 병렬 4 · 환경 변수는 아래 명령에 적은 것뿐(그 밖 손잡이는 기본값). 명령 · rc · 걸린 시간은 [`raw/META.txt`](raw/META.txt), 다시 돌리는 스크립트는 [`run.sh`](run.sh)(저장소 루트에서 `bash docs/baseline/2026-12-bal-freeze/run.sh`) — 기본값은 이 폴더의 `raw/` · `META.txt`를 제자리에 덮어쓰므로, 다시 재서 맞댈 때는 `R=<다른 폴더> bash …/run.sh`로 돌리고 `cmp`한다.
- 시드 1 ~ 40 하나만 쓴다(기록이지 선택이 아니므로 시드 나눔 규칙 밖 — 뒤에 이 값과 비교해 무엇을 고를 때는 41 ~ 80으로 확인한다).

| 묶음 | 명령(두 규모 `TIER`/`MVP` = standard · micro) | 판정 자리 |
|---|---|---|
| F-MVP 판정 봇 X0-R · X0RD × 난이도 3 | `XR=1 ONLY=X0 XR_BREAKDOWN=log [DIFF=easy\|hard] [P8_POLICY=D] TIER=<t> npx tsx scripts/experiments/mgt-x0r.ts 40 180` | S 문턱 · 방향 · 붕괴 문턱 ㄴ ([결정 #516] · #517 · #518) |
| 참고 R1 · R3 | `XR=0 …` · `XR=1 XR_ORDERS=84:8:2 XR_RACK=84 …` (normal) | 봇 기여 분해 |
| P8 F판 | `P8=1 METRICS=1 TIER=<t> ONLY=X12F,X13F,X7F,X22F` · `P8=1 METRICS=1 DV=1 TIER=<t> ONLY=D0F,D2F` `npx tsx scripts/experiments/mvp-human.ts 40 180` | F-MVP 보조 |
| 생존 | `MVP=<t> npx tsx scripts/experiments/mvp-survival.ts 40 180` | 헤리티지 · 파산 |
| F-SBX 8입지 | `DIAG=1 METRICS=1 npx tsx scripts/balance-sim.ts 40 120 all <지역> [입지]` (KR · 안동 · 제주 · JP · 간사이 · 홋카이도 · TW · 진먼) | 전멸 · 전략 파산 · 1위 분포 |

- 요약은 [`t_fz.py`](t_fz.py) → [`out.txt`](out.txt)(`python3 -I docs/baseline/2026-12-bal-freeze/t_fz.py`). `raw/*.txt` = stdout, `raw/x0r-*.err` = 손잡이 알림 한 줄(그 밖 stderr는 비어 있어 넣지 않음), `raw/sbx-*.diag.jsonl.gz` = `DIAG=1` 진단(gzip -n).

### 3.2 결과 (자세한 표는 `out.txt`)

- **재현:** X0-R · X0RD × 3난이도 × 2규모의 `#G` 줄이 앞 기록 `2026-12-bal-s160`(시드 1 ~ 40)과 — 표준은 줄 전체 40/40, 마이크로는 `sTarget` · `grade`만 다르고 나머지 40/40 — 같다. 그 사이 캠페인 출력에 닿은 변경이 마이크로 S 문턱([결정 #517]) 하나였다는 확인이다.
- **F-MVP 판정 봇(Normal):** X0-R S 표준 7/40 · 마이크로 5/40, X0RD S 20/40 · 20/40, 둘 다 승리 40/40 · 파산 0. 두 봇 평균([결정 #518]) S 표준 13.5/40 = 33.75% · 마이크로 12.5/40 = 31.25%. 문턱은 160판(시드 1 ~ 160)으로 정했고 이것은 그 앞 40판만이라 [결정 #393] 띠(25 ~ 33%)와의 비교는 참고다 — 판정은 하지 않는다.
- **방향 E ≥ N ≥ H:** 4줄(봇 2 × 규모 2) 모두 파산 · S 둘 다 지킴. **붕괴 문턱 ㄴ:** 모두 안(최악 X0RD 표준 Hard 파산 4 · 승리 36).
- **생존:** 4전략 모두 파산 0/40 · 몰트 위주 1위 40/40.
- **F-SBX(시작 현금 7억):** 8입지 모두 전멸 0. 제주 grain 40/40 파산은 앞 기록(`2026-12-bal-cash7c`)과 같이 현금과 무관한 입지 몫이다. 최다 1위 몫은 6입지에서 60%를 넘지만, 우위 판정 · 조정은 [결정 #520]으로 얼리 액세스 뒤로 미뤘다 — **기록만 한다.**

### 3.3 동결 기준 `ecb6623d` — `e489bd61` 원자료와 바이트 맞대기

- `e489bd61 → ecb6623d`에서 바뀐 파일은 `docs/STATUS.md` · `docs/baseline/2026-12-bal-gatel/README.md` · `scripts/experiments/mvp-human.ts` 셋이다. `src/`는 같다.
- `mvp-human.ts`를 실행하거나 불러오는 기준선 명령 — **P8 F판 4개 + `mgt-x0r` 16개**(`mgt-x0r.ts:729` `await import('./mvp-human')`) — 를 `ecb6623d`에서 같은 명령으로 다시 돌려 `raw/`와 stdout · stderr를 `cmp`했다. **20/20 바이트 같음.**
- `mvp-survival`(불러오는 것: `mgtKnobs` · `metrics`) · `balance-sim`(`mgtKnobs` · `mktKnobs`)은 바뀐 파일을 불러오지 않는다. `src/`도 같으므로 다시 돌리지 않았다. 바이트 같음은 **파일 목록으로 판단했다**(재실행으로 확인하지 않음).
- 그래서 **동결 기준은 `ecb6623d`로 둔다.** 값은 `e489bd61`과 같다. 늦은 판 도구(#1783)가 든 커밋이라 다음 측정(늦은 판 L1 · L4)도 같은 커밋에서 잴 수 있다. `raw/META.txt`의 `commit`은 실제로 잰 `e489bd61`로 남긴다.

## 4. 이 기준선을 쓰는 법

- 동결 뒤 PR이 `src/sim/`을 건드리면 §3.1 표에서 그 시스템이 닿는 줄을 같은 명령으로 다시 돌려 `raw/`와 `cmp`한다. 같으면 「기준선 영향 없음」, 다르면 BAL이 다시 재고 이 폴더를 새 폴더로 잇는다(이 폴더는 고치지 않는다).
- 늦은 판 확인(L1 · L4, [결정 #524] · `2026-12-bal-gatel`)은 이 동결 기준 위에서 빌드 고정 뒤 따로 잰다.
