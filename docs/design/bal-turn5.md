# 차례 5 — S 문턱 맞추기 · 실행 준비 (BAL · 2026-12-08)

> PM 청(2026-12-08): 「오너 답이 오면 바로 시작할 수 있게 갈래와 명령을 정리해 두되, 수치는 아직 바꾸지 마라」. **수치 변경 없음 · 측정 없음**(아래 확인은 명령이 도는지만 본 2시드).
> 근거: [`bal-plan.md`](bal-plan.md) §4.2 차례 5 · [`bal-s-threshold.md`](bal-s-threshold.md) `[제안 P-BAL-8]` · `[제안 P-BAL-9]` · §6 물음 ⓪ · ⑤ · ⑥ · [`../baseline/2026-12-bal-s`](../baseline/2026-12-bal-s/README.md)(정적 재평가 도구).

## 0. 한눈에

1. **차례 5의 일:** 판정 봇 8종 × 표준 · 마이크로 × 40시드 × 180개월을 최종 main에서 다시 돈다. 그다음 `s_sweep.py`로 문턱만 바꿔 S를 다시 센다. **X0-R이 M3 띠(S 10 ~ 13 / 40)에 드는 문턱 구간의 가운데**를 `[잠정]` 값으로 고르고, `progress.ts GRADE.sNetWorthV16`(`[튜닝]`) 두 값을 바꾸는 PR 하나를 올린다(`[제안 P-BAL-8]`).
2. **지금 main(`14b3f30c`)은 B0 판과 같다.** B0(`a8384d3`) 뒤 `src` 변화(P-PROD-100 자동 납품 목표 · [결정 #490] 고장 카드 · T-a 순수 함수 · 화면)는 판정 봇 출력에 닿지 않았다.
   - 판정 기준 판 X0-R은 40시드 × 2규모에서 `v` · `nwEnd` · `status`가 B0와 같다(`594bbcf5` D0F와 B0 X0-R 대조 · [`../baseline/2026-12-bal-dv`](../baseline/2026-12-bal-dv/README.md)).
   - 아래 10잡을 `14b3f30c`에서 2시드씩 돌렸더니 모두 rc=0이었다. `#G`의 `v` · `nwEnd` · `status`는 B0 · bal-s 원자료와 같았다(X0 계열 2 / 2 · g-X 8 / 8).
   - → **오너가 아무것도 바꾸지 않기로 하면, 차례 5는 지금 [`bal-s-threshold.md`](bal-s-threshold.md) §2의 (나) 값(표준 19.5억 · 마이크로 25.0억 근처)을 다시 확인하는 일이 된다.** 무엇을 바꾸기로 하면, 그 PR이 머지된 뒤 10잡을 다시 돈다.
3. **오너 답이 시작 조건이다.** 무엇이 갈래 · 명령을 바꾸는지는 §1에 있다.

## 1. 시작 조건 — 오너 답과 그 답이 바꾸는 것

| 물음 | 지금 | 답에 따라 차례 5가 바뀌는 것 |
|---|---|---|
| **⓪ #393 「3 ~ 4명 중 1명」을 어느 무리에 맞추나** (bal-s-threshold §6) | 오너 결정 대기 · BAL 권장 (가) 문턱 아래 무리(X0-R) | (가) → 이 장대로(순자산 문턱 · 봇으로 맞춤). (나) 문턱 위 무리(R5 · 사람) → 품질 문턱 몫이라 봇으로 못 맞춘다 → 차례 5는 「문턱 그대로 · 최종 시험 질문」으로 닫는다 |
| **⑤ 무엇으로 맞추나 — 문턱 · 사고 빈도** (§6) | 대기 · BAL 권장 (가) 문턱 | (가) → 이 장대로. (나) · (다) 사고 빈도 → `incidents.eventChance` ×0.75 · ×0.9를 **먼저** 잰다(미측정 — `INCIDENT_CHANCE=<배수>` 갈래 · 차례 2 도구 [`../baseline/2026-12-bal-ev2`](../baseline/2026-12-bal-ev2/README.md)). 그 값을 바꾸는 PR이 머지된 뒤 10잡을 다시 돈다 |
| **⑤-나 정책 D와 S 문턱** (`[제안 P-BAL-10]` · bal-plan §5) | PM이 (다) 중간으로 올림 · 대기 | (가) 정책 없음 → 잣대 = X0-R(`x0r-X0R`). (나) D 판 → 잣대 = X0RD(`x0r-X0RD`). (다) 중간 → 두 잣대의 띠 사이. 어느 답이든 10잡에 X0RD가 들어 있어 갈래는 그대로다 · **고르는 잣대만 바뀐다** |
| **⑥ 방재 설비** (§6) | (가) 그대로 권장 · 대기 | (가) → 영향 없음(봇은 방재를 사지 않는다). (나) 값 · 유지비 내림 → 봇 판 그대로라 차례 5 영향 없음(사람 판만) |
| **T-MKT-7 판정 기준**(P-BAL-11 · [`../baseline/2026-12-bal-dv`](../baseline/2026-12-bal-dv/README.md)) | MKT 소주 값 탄력 답 뒤 PM이 올림 | (가) 파산률만 → 영향 없음. (나) 순자산 · S까지 → MKT가 비지터 몫 · 대안 수입을 손보면 판정 순자산 분포가 옮겨 간다 → **그 PR 뒤에** 차례 5 |
| **T-MKT-11 어린 위스키 바닥**([`../baseline/2026-12-bal-mkt711`](../baseline/2026-12-bal-mkt711/README.md)) | 그대로(통과) | 바꾸면 S가 옮긴다(X0-R 마이크로 0.5 → 7 → 16) → **바꾸면 그 뒤에** 차례 5 |
| **⑦ 자동 납품 순서**(P-PROD-101 · [`../baseline/2026-12-bal-order`](../baseline/2026-12-bal-order/README.md)) | 대기 | 차례 5 잣대는 자동 납품 끔(B0)이라 영향 없음. 오너가 「잣대 봇에 자동 납품을 켠다」를 고르면 잣대 명령에 `AUTORESTOCK=1 AUTORESTOCK_SCOPE=one`을 더한다(지금 켜면 X0-R S 9 → 0 · 순서 바꿈 패치로도 3 — 그 위에서 띠를 맞추면 문턱이 크게 내려간다) |
| **진(#463)** · 바닥 수치(ρ 3 · k 1 — 닫힘) | 진은 오너 몫 · ρ · k 닫힘 | 진을 넣기로 하면 **그 뒤에** 차례 5(bal-plan §5) |
| 고장 대응 기준 | [결정 #490] ③ 일반 수리(`log`) | 닫힘 — 명령에 `XR_BREAKDOWN=log`(봇 기본과 같음 · 적어 둔다) |
| 미룸 계수 k · 품질 80 · `RESERVE_PENALTY_OK` | 봇으로 못 맞춤(봇 미룬 개월 0 · 승리 품질 88.5에 모임) | 차례 5에서 바꾸지 않는다 → 최종 시험 질문 목록(`[제안 P-BAL-8]`) |

## 2. 실행 갈래 · 명령 (10잡)

- 커밋: 그때의 최신 main(오너 답과 앞선 PR이 들어간 뒤). 작업 트리는 `git worktree add --detach <폴더> origin/main`으로 만들고 `node_modules`는 링크로 둔다.
- 명령(B0 `META.txt` · bal-s `raw/META.txt`와 같은 것 — `<tier>` = `standard` · `micro`):

| 잡 | 봇(역할) | 명령 |
|---|---|---|
| `x0r-X0R-<tier>` | X0-R(R2 손 준비 — **M3 잣대**) | `XR=1 ONLY=X0 TIER=<tier> XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 40 180` |
| `x0r-X0-<tier>` | X0(R1 자동 예비 — 보고만, Q5) | `XR=0 ONLY=X0 TIER=<tier> XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 40 180` |
| `x0r-X0Rup-<tier>` | 증산 X0-R(R3) | `XR=1 XR_ORDERS=84:8:2 XR_RACK=84 ONLY=X0 TIER=<tier> XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 40 180` |
| `x0r-X0RD-<tier>` | X0RD(R4 정책 D — ⑤-나 잣대 후보) | `P8_POLICY=D XR=1 ONLY=X0 TIER=<tier> XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 40 180` |
| `g-X-<tier>` | X12F · X13F(R5 증산) · X22F(R6) · X7F(R7 한 제품) | `XR=0 ONLY=X12F,X13F,X22F,X7F TIER=<tier> XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 40 180` |

  - `g-X`의 bal-s 원자료는 `XR_BREAKDOWN` 없이 돌았다. 봇 기본이 `log`라 같은 판이다(2시드 확인 8 / 8 같음). 차례 5에서는 명령을 맞추려고 적는다.
  - 병렬: `xargs -P4`(4코어). 걸린 시간 어림 약 15 ~ 20분(B0 · bal-s 잡당 150 ~ 630초).
  - 기록: 잡마다 rc · 걸린 시간 · 명령을 `raw/META.txt`에, 커밋 · 시작 · 끝 시각을 첫 줄 · 끝 줄에 적는다.
- 재평가: `python3 docs/baseline/2026-12-bal-s/s_sweep.py <새 raw> <새 raw>`. 첫 인자는 X0 계열 4잡, 둘째는 `g-X` 2잡이 있는 폴더다(같은 폴더면 같은 경로 두 번). → 0.25억 단위 표와 (가) ~ (라′) 표.
  - 확인할 것: 지금 문턱(20 · 25.5억)에서 다시 센 S가 `#G v.grade`와 같다(도구 점검).

## 3. 값 고르기 규칙 (`[제안 P-BAL-8]` — 오너 ⓪ · ⑤가 (가)일 때)

1. 잣대 봇(⑤-나 답 — 기본 X0-R)의 S가 10 ~ 13 / 40인 문턱 구간을 0.25억 단위로 찾는다. 규모마다 따로 한다.
2. **구간의 가운데**를 고른다(구간 끝은 칼날 — ±0.25억에 1 ~ 6판, bal-s-threshold §0-5). 구간이 0.25억 한 칸뿐이면 그 값을 쓰고 「칼날」로 적는다. 구간이 비면(띠를 건너뛰면) 띠에 가장 가까운 두 값을 오너께 보인다.
3. ⑤-나가 (다) 중간이면 X0-R 띠와 X0RD 띠의 가운데 사이에서 고른다. 그때 두 봇의 S를 함께 적는다.
4. 같은 문턱에서 다른 봇 S를 함께 보고한다(받아들일 것 — R5 포화 · X0 > X0-R, bal-s-threshold §4 ①②).
5. 보고만 지표 M5(`[제안 P-BAL-9]`): X0-R 판정 순자산 중앙 ÷ 새 문턱을 적는다(지금 띠 1.0 ~ 1.3은 M3와 함께 못 지킴 → 0.9 ~ 1.0으로 고치거나 지우자는 제안 그대로).

## 4. 바꿀 파일 · 검사 (수치 PR — 오너 답 뒤)

- **값:** `src/sim/progress.ts` `GRADE.sNetWorthV16`(`[튜닝]` · BAL이 고치는 파일 — bal-brief §1). `[잠정]`으로 적고 문턱 2에서 오너가 확정한다([결정 #460]).
- **같은 PR에서 고칠 글 · 시험**(값이 적힌 곳 — `rg "25\.5억|2_550_000_000|2_000_000_000"`):
  - 시험: `src/sim/win.test.ts`(문턱 리터럴 10곳 안팎)
  - 화면: `src/ui/MvpHome.tsx` 290행 주석에 「표준 20억 · 마이크로 25.5억」이 있다(동작은 `sNetWorthTarget`을 읽어 그대로). 코어 파일(skeleton §3.1)이라 주석을 고치려면 작은 코어 PR로 따로 낸다(PROCESS §7.3).
  - 문서: `docs/PRD.md` · `docs/design/mvp.md` · `docs/design/mgt-grade-options.md`(값 표) · `bal-plan.md` §4.2 · `bal-s-threshold.md`
- **봇은 문턱을 읽지 않는다**(bal-s README §2). 바꾼 트리에서 X0-R 한 잡을 다시 돌리고, `#G`에서 `v.grade` · `v.sTarget`만 바뀌는지 본다(MGT가 bal-s 대조 때 한 방법).
- PR 전 검사(PROCESS §6): `npm run typecheck` · `npm test` · `npm run build` · `npm run balance -- 2 120 all KR`(김포) · `src/ui`를 바꾸면 `npm run ui:reach`.
- 대조(#467): MGT에 다음 둘을 청한다.
  - `x0r-X0R-standard` 재실행 바이트 비교
  - `s_sweep.py` 재셈

## 5. 위험 · 반론

- **칼날:** M3 띠는 문턱 0.25억 폭에 달렸고, 40시드 잡음(±6판)보다 좁다. 가운데를 골라도 시드가 바뀌면 띠 끝으로 밀릴 수 있다. 오너가 원하면 경계에서 80시드로 한 번 더 잴 수 있다(#486 대안 A · 약 2배 시간).
- **사람에게는 거의 안 바뀐다:** 사람 두 판의 판정 순자산 ÷ 문턱은 1.47 · 1.80이었다(옛 빌드). 0.5억을 내려도 사람 S 비율은 품질이 가른다. 이 문턱은 봇 띠만 맞춘다(bal-s-threshold §3 (나) 반론 3).
- **X0가 늘어난다:** (나) 근처에서 X0 S는 17 → 26 · 27로 는다. #393 「평범하면 거의 못 받는다」와 더 멀어진다. Q5 (가)(X0는 보고만)로 받아들이는 것이 전제다.
- **순서 위험:** §1의 「그 뒤에」 항목 가운데 하나라도 나중에 바뀌면 차례 5를 다시 해야 한다. 그래서 차례 5는 그것들이 모두 닫힌 뒤 한 번만 한다(bal-plan §4.2).
