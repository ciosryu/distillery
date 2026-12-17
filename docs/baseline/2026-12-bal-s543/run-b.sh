#!/bin/bash
# P-BAL-18 — Normal 두 봇 × 두 규모 × 240시드 (main 30436588 · 161~240만 읽음)
SP=/tmp/claude-0/s/168607720686/scratchpad; T=$SP/wt-s543m; O=$SP/rs543b; mkdir -p $O; cd $T
echo "commit $(git rev-parse HEAD) start $(date -u +%FT%TZ)" >> $O/META.txt
run(){ IFS='|' read bot t <<<"$1"; P=""; [ $bot = X0RD ] && P="P8_POLICY=D"
  CMD="XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $P TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 240 180"
  n=x0r-$bot-normal-$t-240; s=$(date +%s); env $CMD > $O/$n.txt 2> $O/$n.err; rc=$?
  echo "$n rc=$rc $(( $(date +%s)-s ))s :: $CMD" >> $O/META.txt; }
export -f run; export O
printf '%s\n' "X0RD|standard" "X0R|standard" "X0RD|micro" "X0R|micro" | xargs -P4 -I{} bash -c 'run "$@"' _ {}
echo "end $(date -u +%FT%TZ)" >> $O/META.txt
