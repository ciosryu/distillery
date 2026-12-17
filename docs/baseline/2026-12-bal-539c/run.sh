#!/bin/bash
# 확인 시드 41~80 · P-BAL-17 — 22 job, 80시드로 돌려 41~80만 읽음
SP=/tmp/claude-0/s/168607720686/scratchpad; T=$SP/wt-m539; O=$SP/r539c; mkdir -p $O
cd $T; C=$(git rev-parse HEAD); P2='r1k10,r2,b1,p74,m2'
echo "commit $C start $(date -u +%FT%TZ)" >> $O/META.txt
J=()
for bot in X0R X0RD; do for t in standard micro; do for side in main p2; do J+=("b|$side|$bot|normal|$t"); done; done; done
for bot in X0R X0RD; do for c in normal:micro hard:standard; do for side in main p74 p2; do J+=("a|$side|$bot|${c%%:*}|${c##*:}"); done; done; done
for c in normal:micro hard:standard; do J+=("a|r1k10|X0RD|${c%%:*}|${c##*:}"); done
run(){ IFS='|' read br side bot d t <<<"$1"
  case $side in main) K="";; p2) K="EXP539=$P2";; *) K="EXP539=$side";; esac
  H=""; [ $br = b ] && H="XR_HUMANSET=85 XR_HUMANSET_MONTHS=3 XR_AR=1"
  D=""; [ $d != normal ] && D="DIFF=$d"; P=""; [ $bot = X0RD ] && P="P8_POLICY=D"
  CMD="$K XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $H $D $P TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 80 180"
  n=$br-$side-$bot-$d-$t; s=$(date +%s); env $CMD > $O/$n.txt 2> $O/$n.err; rc=$?
  echo "$n rc=$rc $(( $(date +%s)-s ))s :: $CMD" >> $O/META.txt; }
export -f run; export O P2
printf '%s\n' "${J[@]}" | xargs -P4 -I{} bash -c 'run "$@"' _ {}
echo "end $(date -u +%FT%TZ)" >> $O/META.txt
