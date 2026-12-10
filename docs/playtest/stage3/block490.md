# [결정 #490] 고장 카드 진행 막음 — 최종판 탭별 점검

> ARCH · 2026-12-10 · 빌드 `c461c55`(PLAY_BUILD) · 폭 1280 · Playwright. 목적: #1802로 「이번 달 소식」 창이 `App.tsx`로 옮겨진 뒤에도 「증류기 1대의 고장 카드가 진행을 막고, 고르면 풀린다」가 모든 탭에서 그대로인지 본다.

## 세이브

[`block490/proxy-standard-m024-still-breakdown.json`](block490/proxy-standard-m024-still-breakdown.json) — 대리 판 1판 24개월 세이브(표준 · 가동 증류기 1대)에 `still_breakdown` 카드를 얹었다. 이 세이브는 24개월이라 이벤트 시스템이 아직 잠겨 있었다. 실제 판에서는 이벤트가 풀린 뒤에만 고장 카드가 뜨므로 `system:events` 잠금을 풀어 실제 상황과 맞췄다. 시험 `src/ui/block490Save.test.ts`가 이 세이브를 읽는다(막힘 · 헤드리스 진행은 기본값으로 풀림).

## 결과 — 막힘 없음

카드를 고르지 않고 소식 창만 닫은 뒤 탭을 돌았다(캠페인에서 보이는 탭 8개 전부). 버튼 순서: 1개월 진행 · 분기 진행 · 1년 진행 · 다음 알림까지.

| 탭 | 진행 버튼 넷 | 머리글 안내 | 고르는 버튼이 그 탭에 보임 |
|---|---|---|---|
| 증류소 | 모두 꺼짐 | 「「증류기 고장」를 먼저 고른다(증류소 탭 맨 위)」 | 예(맨 위 카드) |
| 대시보드 | 모두 꺼짐 | 같음 | 예 |
| 생산 · 블렌딩·병입 · 판매 · 원액 B2B · 직원 · 재무 | 모두 꺼짐 | 같음 | 아니오 — 안내가 증류소 탭을 가리킨다 |

- 증류소 탭에서 [일반 수리]를 고르자 네 버튼이 모두 켜졌다. [1개월 진행]을 누르자 2029년 1월에서 2월로 넘어갔다.
- 화면 오류(pageerror): 0.
- 소식 창이 떠 있는 동안에는 「이 빌드로 계속」 띠가 창 뒤에 가려 눌리지 않는다. 창을 닫으면 눌린다. 이것은 뜻대로다.

## 찾은 것 · 고침

- 안내 글의 조사가 틀렸다(「증류기 고장」**를**). 두 곳이다.
  - 버튼 안내(`engine.ts blockingChoiceText`)는 PR #1812에서 고쳤다.
  - 머리글 상태 줄(`App.tsx`)은 이 PR에서 고쳤다.
- 수치와 규칙은 건드리지 않았다.

## 다시 돌리기

```bash
npm run build && npx vite preview --port 4181 --strictPort &
node docs/playtest/stage3/block490/check-tabs.cjs docs/playtest/stage3/block490/proxy-standard-m024-still-breakdown.json http://localhost:4181/
```
