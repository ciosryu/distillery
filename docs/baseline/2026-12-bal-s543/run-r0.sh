#!/bin/bash
# R0 기전 — 사람 설정 (b)·(c) Normal on new main (R0 켬) · 비교 대상은 #539 p2 raw (R0 끔 · 토큰=코드 확인)
SP=/tmp/claude-0/s/168607720686/scratchpad; T=$SP/wt-s543m; O=$SP/rs543r0; mkdir -p $O; cd $T
echo "commit $(git rev-parse HEAD) start $(date -u +%FT%TZ)" >> $O/META.txt
run(){ IFS='|' read br bot t <<<"$1"; P=""; [ $bot = X0RD ] && P="P8_POLICY=D"
  H="XR_HUMANSET=85"; [ $br = c ] && H="XR_HUMANSET=1"
  CMD="XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $H XR_HUMANSET_MONTHS=3 XR_AR=1 $P TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
  n=$br-$bot-normal-$t; s=$(date +%s); env $CMD > $O/$n.txt 2> $O/$n.err; rc=$?
  echo "$n rc=$rc $(( $(date +%s)-s ))s :: $CMD" >> $O/META.txt; }
export -f run; export O
printf '%s\n' "b|X0R|standard" "b|X0R|micro" "b|X0RD|standard" "b|X0RD|micro" "c|X0R|standard" "c|X0R|micro" | xargs -P3 -I{} bash -c 'run "$@"' _ {}
echo "end $(date -u +%FT%TZ)" >> $O/META.txt
