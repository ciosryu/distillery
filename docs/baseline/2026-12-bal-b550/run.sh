#!/bin/bash
# [결정 #550] 뒤 새 기준선 B (s543 §5 계획 · PM 2026-12-17 b550 폴더) — 동결 run.sh 30개 명령(mgt-x0r 16개에 XR_CASKAGE=1) + 사람 설정 (b) Normal 참고 4 job · 시드 1 ~ 40
# 저장소 루트에서: bash docs/baseline/2026-12-bal-b550/run.sh  (다시 재서 맞댈 때는 R=<다른 폴더>)
cd "$(git rev-parse --show-toplevel)"; R=${R:-docs/baseline/2026-12-bal-b550/raw}; mkdir -p $R
echo "commit $(git rev-parse HEAD) start $(date -u +%FT%TZ)" > $R/META.txt
job(){ tag=$1; shift; t0=$(date +%s); env "$@" >$R/$tag.txt 2>$R/$tag.err; rc=$?; echo "$tag rc=$rc $(($(date +%s)-t0))s :: $*" >> $R/META.txt; }
export -f job; export R
{
for t in standard micro; do
 for d in easy normal hard; do
  dv=""; [ $d != normal ] && dv="DIFF=$d"
  echo "x0r-X0R-$d-$t XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $dv TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
  echo "x0r-X0RD-$d-$t XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 $dv P8_POLICY=D TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
 done
 echo "x0r-R1-$t XR=0 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
 echo "x0r-R3-$t XR=1 XR_ORDERS=84:8:2 XR_RACK=84 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
 echo "p8-X-$t P8=1 METRICS=1 TIER=$t ONLY=X12F,X13F,X7F,X22F npx tsx scripts/experiments/mvp-human.ts 40 180"
 echo "p8-D-$t P8=1 METRICS=1 DV=1 TIER=$t ONLY=D0F,D2F npx tsx scripts/experiments/mvp-human.ts 40 180"
 echo "surv-$t MVP=$t npx tsx scripts/experiments/mvp-survival.ts 40 180"
 echo "hb-X0R-$t XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 XR_HUMANSET=85 XR_HUMANSET_MONTHS=3 XR_AR=1 TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
 echo "hb-X0RD-$t XR=1 ONLY=X0 XR_BREAKDOWN=log XR_CASKAGE=1 XR_HUMANSET=85 XR_HUMANSET_MONTHS=3 XR_AR=1 P8_POLICY=D TIER=$t npx tsx scripts/experiments/mgt-x0r.ts 40 180"
done
for rs in "KR" "KR andong" "KR jeju" "JP" "JP kansai" "JP hokkaido" "TW" "TW kinmen"; do
 tag=sbx-$(echo $rs | tr ' ' '-')
 echo "$tag DIAG=1 METRICS=1 npx tsx scripts/balance-sim.ts 40 120 all $rs"
done
} | while read tag rest; do printf '%s\0' "job $tag $rest"; done | xargs -0 -P 4 -I{} bash -c '{}'
for f in $R/sbx-*.err; do gzip -n -f -c $f > ${f%.err}.diag.jsonl.gz; rm $f; done
echo "end $(date -u +%FT%TZ)" >> $R/META.txt
