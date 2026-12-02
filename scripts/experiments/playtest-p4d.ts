// 부분 판 P1 · P4(mvp.md §7.29 — 10차 70개월 → 100개월) 기록에서 「정책 D를 어디에 켰나」를 뽑는다 — 읽기 전용(MGT, [결정 #441] S 드묾 후속 · 오너 2026-11-29 「P4 뒤 정한다」).
//   npx tsx scripts/experiments/playtest-p4d.ts <기록.json> [기록 2 …]
// ① 제품마다 지금 자동 가격 정책(A 'turnover' · B 'profit' · C 'premium' · D 'drain' · 없음 = 손 가격) · 범주 · 표기 연수 · 재고 · 출고가
// ② 플레이 기록(kinds)의 setPricePolicy · setPrice · setAutoPrice 행동 횟수(70개월 뒤 달만)
// ③ D를 켠 제품의 범주를 P8 범주 키로 바꿔 「오너가 켠 범주만 D」 측정 명령을 적는다(P8_POLICY_KEYS — #1320).
//    P8 범주: 증류식 소주 soju_distilled · 몰트 원액 malt_spirit · 위스키 whisky · 승리 후보(12년+ 싱글 몰트) flagship — 봇의 「플래그십」 제품에 맞춘다 `[추정 — 사람 제품 이름과 봇 이름이 달라 연수로 가른다]`
// 한계: 세이브는 끝 상태만 있다 — 판 도중 켰다 끈 정책은 플레이 기록의 행동 횟수로만 보인다.
import { readFileSync } from 'node:fs';
import type { GameState } from '../../src/sim';
import type { Playlog } from '../../src/store/playlog';

const files = process.argv.slice(2);
if (!files.length) throw new Error('기록 파일 경로가 필요하다');
const MODE: Record<string, string> = { turnover: 'A', profit: 'B', premium: 'C', drain: 'D' };
type Key = 'soju_distilled' | 'malt_spirit' | 'whisky' | 'flagship';
const keyOf = (p: GameState['commerce']['products'][number]): Key | null =>
  p.category === 'whisky' && (p.ageYears ?? 0) >= 12 ? 'flagship' : p.category === 'soju_distilled' || p.category === 'malt_spirit' || p.category === 'whisky' ? p.category : null;

for (const file of files) {
  const raw = JSON.parse(readFileSync(file, 'utf8')) as { save: GameState; playlog?: Playlog | null; build?: string };
  const s = raw.save;
  const turns = (raw.playlog?.turns ?? []).filter((t) => t.month - 1 >= 70);
  const count = (k: string) => turns.reduce((a, t) => a + (t.kinds?.[k] ?? 0), 0);
  console.log(`# ${file.split('/').at(-1)} — ${s.month}개월 · 빌드 ${raw.build ?? '—'} · 규모 ${s.scenario?.tierId ?? '—'}\n`);
  console.log('## ① 제품별 자동 가격 정책(끝 상태)\n');
  console.log('| 제품 | 범주 | P8 키 | 표기 연수 | 정책 | 재고(병) | 출고가 |');
  console.log('|---|---|---|---|---|---|---|');
  const on = new Set<Key>();
  const noKey: string[] = [];
  for (const p of s.commerce.products.filter((x) => !x.dutyFreeOnly)) {
    const mode = p.autoPrice ? (MODE[p.pricePolicy?.mode ?? 'turnover'] ?? p.pricePolicy?.mode) : '손 가격';
    const k = keyOf(p);
    if (mode === 'D') { if (k) on.add(k); else noKey.push(`${p.name}(${p.category})`); }
    console.log(`| ${p.name} | ${p.category} | ${k ?? '—'} | ${p.ageYears ?? '—'} | ${mode} | ${p.stockBottles.toLocaleString()} | ${Math.round(p.price).toLocaleString()} |`);
  }
  console.log(`\n## ② 70개월 뒤 가격 행동(플레이 기록 ${turns.length}턴)\n`);
  console.log(`- setPricePolicy ${count('setPricePolicy')}번 · setPrice ${count('setPrice')}번 · setAutoPrice ${count('setAutoPrice')}번`);
  if (!raw.playlog) console.log('- ⚠ 플레이 기록이 없어 행동 횟수는 셀 수 없다');
  console.log('\n## ③ 「오너가 켠 범주만 D」 측정(#60)\n');
  if (noKey.length) console.log(`- ⚠ 봇에 같은 범주가 없어 잴 수 없는 D 제품: ${noKey.join(' · ')} — P8 범주 키(soju_distilled · malt_spirit · whisky · flagship)에 없다`);
  if (!on.size) console.log('- D를 켠 (봇 범주) 제품이 없다(끝 상태 기준) — 켰다 끈 경우는 ②의 setPricePolicy 횟수로만 보인다');
  else {
    const keys = [...on].join(',');
    console.log(`- D 범주: **${keys}**`);
    for (const tier of ['standard', 'micro']) for (const xr of [0, 1]) console.log(`  - \`XR=${xr} XR_PRICES=1 ONLY=X0 TIER=${tier} P8_POLICY=D P8_POLICY_KEYS=${keys} npx tsx scripts/experiments/mgt-x0r.ts 40 180\``);
  }
  console.log('');
}
