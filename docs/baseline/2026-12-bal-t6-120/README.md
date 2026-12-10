# 차례 6 확인 — 안 (4) Hard 인건비 후보를 확인 시드 81 ~ 120에서 (측정만)

> BAL · 2026-12-10 · main 001af5b4 · **측정만이고 수치는 바꾸지 않는다**(값은 문턱 2에서 오너가 정한다)
> - PM OK(2026-12-10 · BAL 남은 일 C-9) · 대조(#467): MGT
> - 앞 기록: [`../2026-12-bal-t6-80`](../2026-12-bal-t6-80/README.md)
>   - §4 규칙: 「후보를 고른 시드로 그 후보를 판정하지 않는다」
>   - 안 (4)는 시드 1 ~ 80의 결과를 본 뒤 나온 후보다. 그래서 확인 시드 81 ~ 120은 아직 재지 않았다.

## 읽는 법 (측정 전에 고정)

- **대상:** X0RD 표준 Hard, **안 (4)** `finance.laborMul` Hard 1.0 + `finance.wageDrift` Hard 1.5(`hard5-labor1.0-wage1.5.json`)
- **판정 시드:** 확인 반쪽 **81 ~ 120**(40판). 비교 기준은 같은 시드의 Normal X0RD 표준이다.
- **문턱(t6-80 반쪽 문턱 그대로):** 파산 ≤ Normal(81 ~ 120) + 6 **그리고** 승리 도달 ≥ 32 / 40
  - **둘 다 맞으면:** 「안 (4)는 확인 시드에서 선다」
  - **하나라도 어기면:** 「안 (4)도 확인 시드에서 못 넘는다」
- **덧붙여 보고하는 것(판정 아님):**
  - 1 ~ 120 합계와 같은 비율 문턱(파산 ≤ Normal + 18 · 승리 ≥ 96)
  - 지금 Hard(#498 값 = 안 (3))의 81 ~ 120
  - 같은 시드에서 지금 Hard 대비 살린 판 · 새 파산
- **어느 결과든 값은 바꾸지 않는다.** 결과는 문턱 2 물음(#498 `[잠정]` 확정 · 안 (4)로 바꿀지)의 재료다.
- **재현 확인:** 120시드 판의 시드 1 ~ 80이 t6-80 raw와 같아야 한다.
  - Normal · 안 (4)는 `#G` 결과가 같아야 한다.
  - 지금 Hard는 #498 값 = 안 (3)이므로 `x0r-X0RD-hard3-standard-80.txt`와 견준다.

## 명령 (3잡 · 120시드 × 180개월 · 4병렬)

```
XR=1 P8_POLICY=D ONLY=X0 TIER=standard XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 120 180                     # Normal
DIFF=hard XR=1 P8_POLICY=D ONLY=X0 TIER=standard XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 120 180           # 지금 Hard (#498)
DIFF=hard KNOB_CAND=docs/baseline/2026-12-bal-t6-120/hard5-labor1.0-wage1.5.json XR=1 P8_POLICY=D ONLY=X0 TIER=standard XR_BREAKDOWN=log npx tsx scripts/experiments/mgt-x0r.ts 120 180   # 안 (4)
```

## 결과

(측정 뒤 채운다)
