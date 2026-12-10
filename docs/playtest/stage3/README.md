# 3단계 자동 화면 점검 — 표준 · 마이크로 두 규모 (ARCH · 2026-12-10)

> 수치 동결(BAL #1789 · main `99b0f6b`) 뒤 첫 묶음. 범위는 [결정 #526] — 9탭 × 창 폭 1,280 · 1,366 · 1,920에서 **가려진 버튼 · 화면 넘침 · 화면 오류(pageerror) 0**(콘솔 경고는 범위 밖). PM 요청: `ui:reach` · `ui:play` · `uiVolume`를 두 규모 모두.
> 빌드: main `99b0f6b` + 이 PR의 도구 수리 둘(아래 §3) — 게임 코드(`src/`)는 `99b0f6b` 그대로. [결정 #523] 표시 PR(#1795)은 아직 머지 전이라 들어 있지 않다.

## 1. 결과 — 오류 0 (두 규모)

| 점검 | 세이브 · 판 | 창 폭 | 결과 | 원문 |
|---|---|---|---|---|
| `ui:reach --advance` | 표준: 사람 판 7차 62 · 155개월(`docs/playtest/7/`) · 마이크로: 봇 판 시드 1의 62 · 155개월(이 폴더, 아래 §2) | 1,280 · 1,366 · 1,920 | 12 / 12 OK · `REACH_OK` | [`raw/ui-reach.txt`](raw/ui-reach.txt) |
| `ui:play 12 1 standard` | 봇 X0 시드 1 · 180개월 · 12개월마다 + 승리 달(154) — 세이브 21개 | 1,280(도구 고정) | 21 / 21 OK · `REACH_OK` · 종료 코드 0 | [`raw/ui-play-standard.txt`](raw/ui-play-standard.txt) |
| `ui:play 12 1 micro` | 같음(마이크로 · 승리 달 152) — 세이브 21개 | 1,280 | 21 / 21 OK · `REACH_OK` · 종료 코드 0 | [`raw/ui-play-micro.txt`](raw/ui-play-micro.txt) |
| `uiVolume`(측정 · 판정 아님) | 봇 X0 · 40시드 · 180개월 | — | 아래 §4 | [`raw/uivolume-standard.txt`](raw/uivolume-standard.txt) · [`raw/uivolume-micro.txt`](raw/uivolume-micro.txt) |

- 각 세이브: 불러오기 → 소식 닫기 → (결과 화면이면) [계속 운영] → [1개월 진행](고장 카드로 막혀 있으면 「일반 수리」를 고르고 진행 — [결정 #490] ①) → 9탭을 모두 그려 본다.
- 한계: 봇 판은 사람이 누를 버튼 일부(닫기 · 펼치기 · 상세 다이얼로그)를 열지 않는다. 화면 오류 0은 「9탭을 그리고 한 달 넘김」까지의 결과다.

## 2. 마이크로 세이브 (새로 만듦 · 이 폴더)

`ui:reach` 세이브가 표준(사람 판)뿐이라 마이크로 세이브를 봇 판에서 떨궜다 — 표준 세이브 둘과 같은 시점(62 · 155개월)을 골랐다.

```
DUMP=<폴더> DUMP_EVERY=1 DUMP_SEED=1 P8=1 TIER=micro ONLY=X0 AUTORESTOCK=1 npx tsx scripts/experiments/mvp-human.ts 1 180
```

- `distillery-mvp-micro-bot-seed1-m062.json` · `distillery-mvp-micro-bot-seed1-m155.json` — 기록 파일(playlog 없음), 게임의 「기록 파일 불러오기」로 연다. 시드 1 판은 152개월에 승리했다(155개월 세이브는 승리 뒤).
- 사람 판이 아니라 봇 판이다 — 사람이 만드는 화면 상태(손 가격 · 닫은 줄 등)는 표준 사람 세이브 쪽이 더 넓게 본다.

## 3. 이번에 고친 도구 둘 (게임 코드 아님)

1. **`scripts/ui-reach.cjs` — 승리 달 세이브에서 [계속 운영]이 둘이라 멈춤.** 결과 카드(`Verdict.tsx`)는 제목 줄과 카드 아래에 같은 [계속 운영]을 하나씩 그린다(2026-11-29부터 그대로 · 의도된 배치). 도구가 그 버튼을 엄격 모드로 눌러 「2개에 걸림」으로 실패했다 → 첫 버튼을 누른다(`.first()`). 화면 결함이 아니다.
2. **`scripts/ui-play.sh` — `REACH_OK`인데 종료 코드 1.** `set -e`가 EXIT trap 안에도 걸려, 미리보기 프로세스가 먼저 끝나 `kill`이 실패하면 그 자리에서 1로 끝났다 → `kill … || true`.

## 4. 화면 「양」(uiVolume · 40시드 · 180개월 · 측정만)

할 일 줄 수(달 평균 · 연차별) — 두 규모가 거의 같다. 원문 표에 위험 · 주의 · 결산 메모 · 접힘 · 죽은 길 표가 모두 있다.

| 연차 | 1 | 3 | 6 | 8 | 10 | 12 | 15 |
|---|---|---|---|---|---|---|---|
| 표준 · 할 일 평균(최대) | 4.3 (7) | 7.3 (8) | 8.3 (13) | 9.4 (12) | 11.3 (16) | 11.8 (14) | 10.8 (13) |
| 마이크로 · 할 일 평균(최대) | 4.3 (7) | 7.5 (9) | 8.4 (12) | 10.0 (14) | 11.4 (16) | 11.8 (15) | 10.8 (13) |
| 표준 · 8줄 넘는 달 | 0% | 0% | 46% | 78% | 95% | 100% | 99% |
| 마이크로 · 8줄 넘는 달 | 0% | 10% | 50% | 90% | 98% | 100% | 97% |

- 읽기 `[추론]`: 6년 차부터 할 일이 8줄을 넘는 달이 절반, 10년 차부터는 거의 모든 달이다 — 봇은 할 일을 따라 치우지 않으므로 상한에 가깝다(`docs/design/ui-volume.md` 한계 그대로). 판정 기준이 아니고, 최종 시험의 「막힌 곳」 · 「화면이 너무 많다」 문항과 맞대 볼 재료다.
- **고장 카드 멈춤([결정 #490]) 몫:** 이번 묶음은 도구가 멈춤을 만나면 기본값을 골라 넘겼고, 몇 번 만났는지는 세지 않았다 — 다음 묶음에서 따로 센다.

## 5. 다시 돌리기

```
npm run build && (npx vite preview --port 4179 &) && npm run -s ui:reach -- http://localhost:4179/ docs/playtest/7/*.json docs/playtest/stage3/*.json --advance
npm run -s ui:play -- 12 1 standard
npm run -s ui:play -- 12 1 micro
UIVOL=1 P8=1 TIER=<standard|micro> ONLY=X0 AUTORESTOCK=1 npx tsx scripts/experiments/mvp-human.ts 40 180
```
