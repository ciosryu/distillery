#!/usr/bin/env bash
# 마 ② 판 몰이 점검(1단계 통합 목록 · ARCH) — 사람형 봇(X0 · P8)이 180개월을 끝까지 두고, n개월마다와 승리한 첫 달의 판을
# 브라우저에서 연다. 세이브마다 9탭을 다 그리고 「1개월 진행」을 한 번 누른다(ui-reach --advance).
# 걸리는 것: 콘솔 오류(pageerror) · 가려진 버튼 · 화면 넘침. 하나라도 있으면 종료 코드 1.
#   쓰는 법: scripts/ui-play.sh [매 n개월=12] [시드=1] [규모=standard]
set -euo pipefail
EVERY=${1:-12}; SEED=${2:-1}; TIER=${3:-standard}
OUT=$(mktemp -d)
DUMP=$OUT DUMP_EVERY=$EVERY DUMP_SEED=$SEED P8=1 TIER=$TIER ONLY=X0 AUTORESTOCK=1 npx tsx scripts/experiments/mvp-human.ts "$SEED" 180 >/dev/null
npm run -s build >/dev/null 2>&1
npx vite preview --port 4317 --strictPort >/dev/null 2>&1 & PREVIEW=$!
trap 'kill $PREVIEW 2>/dev/null || true; rm -rf "$OUT"' EXIT  # set -e가 trap 안에도 걸린다 — 미리보기가 먼저 끝나 kill이 실패하면 REACH_OK인데도 종료 코드가 1이 되었다
for _ in $(seq 30); do curl -s -o /dev/null http://localhost:4317/ && break; sleep 0.5; done
node scripts/ui-reach.cjs http://localhost:4317/ "$OUT"/bot-*.json --advance --widths 1280
