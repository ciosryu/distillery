# Distillery Tycoon — 모든 세션이 지킬 것

이 저장소는 여러 Claude 세션이 나눠서 개발한다. 시작하면 먼저 아래를 읽는다:

1. [`docs/PROCESS.md`](docs/PROCESS.md) — 개발 공정 (단계·브랜치·번호·검사·세션 역할)
2. [`docs/STATUS.md`](docs/STATUS.md) — 지금 단계, 누가 무엇을 하는지, 오너 결정 대기
3. 자기 역할의 문서 — 설계 세션은 [`docs/design/skeleton.md`](docs/design/skeleton.md), 파트 세션은 skeleton.md §3의 자기 파트

## 반드시 지킬 규칙

- **정본은 `main`이다.** 작업 브랜치는 최신 `main`에서 시작하고, PR은 `main`으로 보낸다. `claude/dazzling-mccarthy-40er1r`는 동결(커밋·머지 금지)
- **결정 번호를 스스로 매기지 않는다.** 새 결정은 임시 ID `P-<파트>-<n>`(예: `P-MKT-2`)로 쓰고, 정식 번호(#554~)는 머지할 때 공정관리 세션이 [`docs/DECISIONS.md`](docs/DECISIONS.md)에서 발급한다. PRD 새 절도 `§NEW-<파트>-<n>`으로 둔다
- **지금은 단계 P(파트 개발)다** (#153, 2026-11-06). **사람 판 없이 개발하고 최종판(웹 완성판 · Godot 이식 전)에서 시험한다**([결정 #458] ~ #461, 2026-12-07 — 순서 · 범위 · 결정 방식은 PROCESS §2.1). **지금은 4단계(최종 시험 — 오너 재시험 중, 2026-12-22~ · 시험 동안 `docs/playtest/PLAY_BUILD.txt`를 바꾸지 않고, `src/` · `scripts/`를 건드리는 PR은 PM에게 먼저 묻는다) — 3단계(최종판 점검)는 끝났고, 2단계(맞추기 · 단계 T)는 문턱 2([결정 #505] ~ #523)와 수치 동결로 끝났다(기준선 `docs/baseline/2026-12-bal-b550/` — main `865c14f7` · [결정 #547] · #548 · #550 뒤, 동결 `2026-12-bal-freeze/`를 이음 · 동결 뒤 `[튜닝]` 값은 새 오너 결정 + BAL 재측정 없이는 바꾸지 않는다) · 1단계(채우기)도 끝났다(범위 [결정 #462] ~ #465 · #468 ~ #474 · #480 ~ #484 · 통합 목록 `docs/design/stage1-backlog.md`).** 40시드 판정 · `[튜닝]` 수치 조정 · 기준선 기록은 **새 BAL 세션만** 한다([결정 #265] · 시작 안내 `docs/design/bal-brief.md`). 파트 세션은 예비 측정 · 원인 분해 · BAL 판정 PR 대조만 하고, 수치를 바꾸지 않는다. 명백한 붕괴만 고친다. `[잠정]` 항목은 문턱 2에서 오너가 확정한다
- **자기 역할의 파일만 고친다.** 파트별 소유 파일은 skeleton.md §3.2. 코어 파일(§3.1)은 설계 세션 소유이고, 파트가 코어를 바꿔야 하면 작은 **코어 PR**을 따로 올린다(PROCESS §7.3)
- **PR 전 검사:** `npm run typecheck` · `npm test` · `npm run build` · 바꾼 시스템이 닿는 입지에서 `npm run balance -- 2 120 all <지역> [입지]`가 오류 없이 끝나는지 · `src/ui`를 바꿨으면 `npm run ui:reach`(가려진 버튼 · 화면 넘침 0, PROCESS §6)
- 규칙을 바꾸면 해당 PRD 절·설계 문서를 같은 PR에서 고친다. 결정은 오너만 한다 — 세션은 근거·대안·리스크와 함께 `[제안]`한다

## 코드 요약

- `src/sim/` 순수 TypeScript 시뮬레이션(React 의존 없음) — 상태 `GameState` v16(도메인 슬라이스 + 시나리오 + 숙성 용기 + 진행 + 브랜드 + 연구 + 재무 확장·경쟁 자리 + 제품 피니싱 표기·통 구성 기록 + 캠페인 규칙 묶음 `rulesVersion`·`campaignGoal` #308 + 구성 원액 원장 `components` #323 + 병입 로트 `commerce.lots`·판매 사건 `MonthReport.saleEvents` F3 + 난이도 시작 스냅샷 `difficulty` F6a — 읽기는 `rules.ts knob(s, id)` 하나, Normal = ×1), 월 틱 `step.ts`, 행동 `actions.ts`, 엔진 계약 `engine.ts`, 세이브 마이그레이션 `migrate.ts`
- `src/sim/content/` 콘텐츠 데이터 · `src/store/` Zustand · `src/ui/` React 웹 프로토타입(최종은 Godot 4 + C#)
- `scripts/balance-sim.ts` 헤드리스 밸런스 시뮬레이션 · `scripts/codemods/v6-slices.mjs` 옛 평면 상태 코드를 슬라이스로 바꾸는 코드모드 · `scripts/experiments/mvp-survival.ts` MVP 생존 실험
