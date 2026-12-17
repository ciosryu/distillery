#!/bin/bash
# [결정 #547] 재측정 — XR_N 기본 6 머지 main. 사용: rs543n.sh <트리 경로>
SP=/tmp/claude-0/s/168607720686/scratchpad; T=$1; O=$SP/rs543n; mkdir -p $O; cd $T || exit 1
echo "commit $(git rev-parse HEAD) start $(date -u +%FT%TZ)" >> $O/META.txt
run(){ IFS='|' read bot d t n <<<"$1"; D=""; [ $d != normal ] && D="DIFF=$d"; P=""; [ $bot = X0RD ] && P="P8_POLICY=D"
  CMD="XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $D $P TIER=$t npx tsx scripts/experiments/mgt-x0r.ts $n 180"
  f=x0r-$bot-$d-$t-$n; s=$(date +%s); env $CMD > $O/$f.txt 2> $O/$f.err; rc=$?
  echo "$f rc=$rc $(( $(date +%s)-s ))s :: $CMD" >> $O/META.txt; }
export -f run; export O
J=(); for b in X0RD X0R; do for t in standard micro; do J+=("$b|normal|$t|400"); done; done
for b in X0RD X0R; do for t in standard micro; do for d in hard easy; do J+=("$b|$d|$t|160"); done; done; done
printf '%s\n' "${J[@]}" | xargs -P4 -I{} bash -c 'run "$@"' _ {}
echo "end $(date -u +%FT%TZ)" >> $O/META.txt
