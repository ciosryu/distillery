#!/bin/bash
# s543 A — 판정 봇 12 job × 160시드 (main 30436588). X0RD 표준 Hard 먼저
SP=/tmp/claude-0/s/168607720686/scratchpad; T=$SP/wt-s543m; O=$SP/rs543a; mkdir -p $O; cd $T
echo "commit $(git rev-parse HEAD) start $(date -u +%FT%TZ)" >> $O/META.txt
J=("X0RD|hard|standard" "X0RD|normal|standard" "X0R|hard|standard" "X0R|normal|standard")
for t in micro standard; do for b in X0R X0RD; do for d in easy normal hard; do j="$b|$d|$t"; [[ " ${J[*]} " == *" $j "* ]] || J+=("$j"); done; done; done
run(){ IFS='|' read bot d t <<<"$1"; D=""; [ $d != normal ] && D="DIFF=$d"; P=""; [ $bot = X0RD ] && P="P8_POLICY=D"
  CMD="XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $D $P TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 160 180"
  n=x0r-$bot-$d-$t-160; s=$(date +%s); env $CMD > $O/$n.txt 2> $O/$n.err; rc=$?
  echo "$n rc=$rc $(( $(date +%s)-s ))s :: $CMD" >> $O/META.txt; }
export -f run; export O
printf '%s\n' "${J[@]}" | xargs -P4 -I{} bash -c 'run "$@"' _ {}
echo "end $(date -u +%FT%TZ)" >> $O/META.txt
