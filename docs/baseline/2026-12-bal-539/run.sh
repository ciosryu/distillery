#!/bin/bash
# usage: r539.sh <side-tag> "<env for proposal knobs or empty>"
SP=/tmp/claude-0/s/168607720686/scratchpad; cd $SP/wt-m539; SIDE=$1; KN=$2; SKIPA=${SKIPA:-0}; ONLYBP=${ONLYBP:-0}; BPK=${BPK:-}; R=$SP/${RD:-r539}/$SIDE; mkdir -p $R
echo "commit $(git rev-parse HEAD) side $SIDE knobs [$KN] skipA=$SKIPA onlyBP=$ONLYBP bpk=[$BPK] start $(date -u +%FT%TZ)" >> $R/META.txt
{
for t in standard micro; do for d in easy normal hard; do for b in X0R X0RD; do
  dv=""; [ $d != normal ] && dv="DIFF=$d"; pd=""; [ $b = X0RD ] && pd="P8_POLICY=D"
  [ $ONLYBP = 0 ] && [ $SKIPA = 0 ] && echo "a-$b-$d-$t $KN XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $dv $pd TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
  [ $ONLYBP = 0 ] && echo "b-$b-$d-$t $KN XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 XR_HUMANSET=85 XR_HUMANSET_MONTHS=3 XR_AR=1 $dv $pd TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
  [ -n "$BPK" ] && [ $d = normal ] && echo "bp-$b-$d-$t $KN $BPK XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 XR_HUMANSET=85 XR_HUMANSET_MONTHS=3 XR_AR=1 $pd TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
done; done
  [ $ONLYBP = 0 ] && echo "c-X0R-normal-$t $KN XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 XR_HUMANSET=1 XR_HUMANSET_MONTHS=3 XR_AR=1 TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
  [ -n "$BPK" ] && echo "cp-X0R-normal-$t $KN $BPK XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 XR_HUMANSET=1 XR_HUMANSET_MONTHS=3 XR_AR=1 TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
done
} | while read tag rest; do printf '%s\0' "t0=\$(date +%s); env $rest > $R/$tag.txt 2> $R/$tag.err; echo \"$tag rc=\$? \$((\$(date +%s)-t0))s :: $rest\" >> $R/META.txt"; done | xargs -0 -P 4 -I{} bash -c '{}'
echo "end $(date -u +%FT%TZ)" >> $R/META.txt
