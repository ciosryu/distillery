# 오너 물음 ⑦ 근거 — 자동 납품 틱 순서 바꿈 40시드 (PROD #1671 재측정)

> BAL · 2026-12-08 · **수치 변경 없음 · 측정**(판정 아님) · **⚠ 순서 바꿈은 로컬 2줄 패치다 — 커밋하지 않았고 게임 코드가 아니다**(§1의 diff로 재현) · 원인 측정: PROD ciosryu/distillery#1671(20시드 · BAL 재현 리뷰 OK) · 기준: [`../2026-12-bal-ar2`](../2026-12-bal-ar2/README.md) · 대조(#467) MGT 요청

## 0. 요약

1. **자동 납품을 소매 납품(4단계) 앞으로 옮기면, 자동 납품 판의 손해 대부분이 사라진다.**
   - 판정 순자산 짝 차: one −2.83 → **−0.82억**(표준) · −2.19 → **−0.40억**(마이크로). label3 −2.56 → −0.24억 · −2.06 → −0.34억.
   - 소매 납품: 납품한 병이 약 4,000 → 13,000 ~ 14,400병으로 돌아온다(끔 13,300 ~ 14,800). 부족 병 · 계약 파기 · 위약금도 끔 판 수준이다.
2. **그러나 0이 되지는 않는다 — 표준 one은 남은 손해가 잡음 밖이다.**
   - 표준 one: S 9 → 3 · 판정 −0.82억(t −2.9) · 180개월 −0.80억(t −2.3).
   - 마이크로 one: S 7 → 6 · −0.40억(t −1.8). label3: S 8 · 8, 판정은 잡음 안이지만 180개월은 −1.05 ~ −1.10억(t −3.4 ~ −4.5).
   - PROD 20시드 「남은 손해 −0.47억(잡음 안)」은 표준 앞 20시드 값이다. 40시드에서는 잡음 밖이다.
3. **못 채운 달은 순서와 무관하다.** one 6 ~ 7% · label3 76 ~ 77%로 순서 그대로일 때와 같다. PROD 기준 ≤5%는 one 표준 11 / 40 · 마이크로 2 / 40뿐이다.
4. **함의(오너 물음 ⑦):** 「순서를 바꾸면 손해의 대부분(−2.8 → −0.8억)이 사라지지만 0은 아니다(40시드 표준 −0.8억 · S 9 → 3)」. 남은 몫의 원인은 이 PR이 답하지 않는다(PROD 추정: 통이 하한에 닿는 달에 다 가져가는 구조 `[미분해]`). 순서를 바꾸면 켠 판의 기준선(BAL)이 바뀐다 — 오너 결정 뒤 코어 구현 PR에서 다시 잰다.

## 1. 명령 · 커밋 · 패치

- 커밋: PROD ciosryu/distillery#1671 head `cefa2367`(main `98bfb1e3` 위 · `XR_SUP` 기록 도구만 더함 — 끄면 바이트 같음 · 그 뒤 main에 머지). `src`는 `c682fbdd`(ar2 측정)와 같고, 이 PR의 시작점 main `25835713`과 `src` · `scripts` 차이 0이다.
- **로컬 패치(커밋 안 함 · 게임 코드 아님 · 측정 전용)** — [`order-patch.diff`](order-patch.diff):

```diff
--- a/src/sim/step.ts
+++ b/src/sim/step.ts
@@ -52,7 +52,6 @@ const phaseSales: typeof settleSales = (s, report, ctx) => {
   // 자동 납품이 플래그십 후보 통을 쓰면 메모 (#261 — 기록만)
   const cand = candidateVolumes(s);
   const notesFrom = report.notes.length;
-  applyAutoRestock(s, report, ctx.monthOfYear);
   noteCandidateUse(s, report, cand, notesFrom);
   runPricePolicies(s, report, ctx.monthOfYear); // 자동 가격 3정책 ([결정 #291] — 형제 동시 결정 S6)
   return settleSales(s, report, ctx);
@@ -193,6 +192,7 @@ export function advanceMonth(prev: GameState): GameState {
   applyAutoFill(s, report);                                  // 2 앞: 자동 통입 (#239) — 진행 전에 통입한 것과 같은 때
   const { runsUsed, mashKg } = runProduction(s, report, ctx); // 2
   runMaturation(s, report, ctx);                             // 3 엔젤스 셰어·도수·향미
+  applyAutoRestock(s, report, ctx.monthOfYear);             // BAL 재현 패치: 자동 납품을 4단계 앞으로
   phaseContracts(s, report);                                 // 4
   const sales = phaseSales(s, report, ctx);                  // 5
```

  - 재현: `git checkout cefa2367 && git apply docs/baseline/2026-12-bal-order/order-patch.diff` 뒤 아래 명령. 측정이 끝나면 `git checkout src/sim/step.ts`로 되돌린다.
  - 패치 판에서 자동 납품을 끈 판은 `#G`가 패치 없는 판과 20 / 20 같다(표준 · 20시드 — 자동 납품이 아무것도 안 하면 순서가 무관).
  - **이 재현 패치는 플래그십 후보 메모(`candidateVolumes` · `noteCandidateUse`)를 옮기지 않았다.** 그래서 순서 바꿈 판에서는 자동 납품이 끝난 뒤 앞뒤를 비교하게 되어 후보 메모가 나오지 않는다. 메모(기록)만 바뀌고 상태 · 숫자는 그대로라 이 표는 유효하다(MGT 대조 · tags.ts 「기록만」). 실제 구현(P-PROD-101)에서는 함께 옮겨야 한다(PROD 리스크 ②).
  - PROD의 패치는 「4단계 `phaseContracts` 바로 앞」으로 같은 자리다. PROD 20시드 표(끔 · 켬 · 켬 + 순서 바꿈)를 이 패치로 BAL이 그대로 재현했다(#1671 리뷰).
- 명령(4잡 rc=0 · [`raw/META.txt`](raw/META.txt)): `AUTORESTOCK=1 AUTORESTOCK_SCOPE=<one|label3> XR_AR=1 XR_RD=1 XR=1 ONLY=X0 TIER=<standard|micro> XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 40 180`
- 기준 ①과 순서 그대로 ② · ③은 [`../2026-12-bal-ar2/raw`](../2026-12-bal-ar2/raw/)(main `c682fbdd` · 같은 명령 · 패치 없음)를 쓴다.
- 표: `python3 order_pair.py` → [`pair-out.txt`](pair-out.txt)

## 2. 표

| 규모 | 갈래 | 승리 판 | S | 파산 | 판정 순자산 짝 차(억 · t) | 180개월 짝 차(억 · t) | 못 채운 달 중앙 · ≤5% 판 | 소매 납품 매출 180개월(억) | 납품한 병 | 납품 부족 병 | 위약금(억) | 계약 파기(건) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| standard | ① 끔(기준) | 40 | 9 | 0 | — | — | — | 11.40 | 14848 | 1652 | 0.13 | 1.1 |
| standard | ② 켬 one · 순서 그대로 | 40 | 0 | 0 | -2.83 (-11.0) | -4.07 (-11.2) | 5% · 11/40 | 2.35 | 4231 | 5594 | 0.43 | 6.2 |
| standard | 켬 one · **순서 바꿈** | 40 | 3 | 0 | -0.82 (-2.9) | -0.80 (-2.3) | 6% · 11/40 | 10.75 | 14385 | 2028 | 0.16 | 1.4 |
| standard | ③ 켬 label3 · 순서 그대로 | 40 | 0 | 0 | -2.56 (-9.7) | -4.49 (-12.3) | 75% · 0/40 | 1.75 | 3284 | 5011 | 0.38 | 5.7 |
| standard | 켬 label3 · **순서 바꿈** | 40 | 8 | 0 | -0.24 (-0.9) | -1.10 (-3.4) | 76% · 0/40 | 9.60 | 12682 | 1775 | 0.14 | 1.4 |
| micro | ① 끔(기준) | 40 | 7 | 0 | — | — | — | 10.18 | 13306 | 1789 | 0.14 | 1.2 |
| micro | ② 켬 one · 순서 그대로 | 40 | 1 | 0 | -2.19 (-9.3) | -3.28 (-12.2) | 7% · 2/40 | 2.24 | 4038 | 4970 | 0.38 | 5.9 |
| micro | 켬 one · **순서 바꿈** | 40 | 6 | 0 | -0.40 (-1.8) | -0.41 (-1.5) | 7% · 2/40 | 9.66 | 13156 | 2174 | 0.17 | 1.7 |
| micro | ③ 켬 label3 · 순서 그대로 | 40 | 3 | 0 | -2.06 (-8.7) | -3.98 (-16.5) | 76% · 0/40 | 1.58 | 2958 | 4819 | 0.37 | 5.7 |
| micro | 켬 label3 · **순서 바꿈** | 40 | 8 | 0 | -0.34 (-1.5) | -1.05 (-4.5) | 77% · 0/40 | 8.45 | 11445 | 1922 | 0.15 | 1.4 |

- 판정 순자산 짝 차는 두 갈래 모두 이긴 시드만, 180개월 짝 차는 모든 시드를 쓴다. 기준은 모든 줄이 ① 끔이다.
- 못 채운 달 = 자동 납품 제품이 「쓸 원액이 없어 못 채움」이던 달 ÷ 자동 납품 제품이 있던 달(ar2 · tp1과 같음).

## 3. 한계 · 반론

- 순서 바꿈은 실험 패치 하나다. 실제 구현(P-PROD-101 (가))은 자리를 `fulfillContracts` 뒤 · `fulfillRetail` 앞으로 할 수 있다(PROD 리스크 ① — 소주 · 진 자동 납품이 탱크 원액을 써서 원액 공급 계약과 맞물린다). X0-R은 위스키만 자동 납품하므로 이 리스크에 닿지 않는다 → **이 표의 결론은 위스키 자동 납품에 한정된다.** 구현 PR에서 다시 잰다.
- 판정 봇 X0-R만 쟀다.
- 남은 손해(표준 one −0.8억)의 원인은 나누지 않았다.
- 반론(PROD): PRD 「납품은 일반 판매보다 먼저」가 「이미 있던 병」에만 뜻이 있었다면 지금 순서는 결함이 아니라 설계다. 그래도 켠 판의 손해는 사람이 자동 납품을 켜는 순간 생긴다 — 오너 판단 몫이다.

## 4. 다음

- 오너 물음 ⑦(PM이 올림): P-PROD-101 (가) 순서 바꿈 · (나) 그대로 + 화면 알림.
- (가)가 되면 코어 구현 PR 뒤 같은 갈래를 다시 재고, T-PROD-1(예비 통 수)의 「자동 납품 판」 판정을 그 위에서 한다.
- 대조(#467) **OK — MGT 2026-12-08:** `cefa2367` + `order-patch.diff`(git apply 깨끗)에서 `raw/x0r-X0R-ar1one-order-standard` 재실행 stdout 바이트 같음(`#G` 40 / 40), `order_pair.py` 재셈 = `pair-out.txt` diff 0, 패치 자리 = PROD #1671 「`phaseContracts` 바로 앞」과 같음. 짚은 것(후보 메모 · 위스키 한정)은 §1 · §3에 넣었다.
