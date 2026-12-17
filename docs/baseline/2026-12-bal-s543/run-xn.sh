#!/bin/bash
# R0 기전 (ㄱ)/(ㄴ) — (a) Normal 4칸 · R0 켬 + XR_N=6 · 40시드 (MGT 제안)
SP=/tmp/claude-0/s/168607720686/scratchpad; T=$SP/wt-s543m; O=$SP/rs543xn; mkdir -p $O; cd $T
echo "commit $(git rev-parse HEAD) start $(date -u +%FT%TZ)" >> $O/META.txt
run(){ IFS='|' read bot t <<<"$1"; P=""; [ $bot = X0RD ] && P="P8_POLICY=D"
  CMD="XR_N=6 XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $P TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
  n=a-xn6-$bot-normal-$t; s=$(date +%s); env $CMD > $O/$n.txt 2> $O/$n.err; rc=$?
  echo "$n rc=$rc $(( $(date +%s)-s ))s :: $CMD" >> $O/META.txt; }
export -f run; export O
printf '%s\n' "X0R|standard" "X0R|micro" "X0RD|standard" "X0RD|micro" | xargs -P4 -I{} bash -c 'run "$@"' _ {}
echo "end $(date -u +%FT%TZ)" >> $O/META.txt
