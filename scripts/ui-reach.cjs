// 화면 손닿음 검사 — 표 · 칸 안에서 옆으로 밀어야만 보이는 버튼 · 입력을 센다 (PM 합격 기준 2026-11-24).
//
// 문서 폭(scrollWidth ≤ 창)만 재면 `overflow-x-auto` 칸 안에 숨은 버튼을 놓친다(7차 155 세이브: 「숙성 중인 캐스크」 [피니싱] 60개가 표를 밀어야 보였다).
// 기준: 9탭 × 창 1,280 · 1,366 · 1,920에서([결정 #526]), overflow-x가 auto · scroll · hidden이고 scrollWidth > clientWidth인 칸 안의
//       button · select · input 가운데 오른쪽 끝이 그 칸의 오른쪽 끝을 넘는 것 = 0개.
//
// 쓰는 법 (빌드를 띄운 뒤):
//   npm run build && npx vite preview --port 4317 --strictPort &
//   node scripts/ui-reach.cjs http://localhost:4317/ <세이브.json> [<세이브.json> …] [--advance] [--widths 1280,1366,1920]
// --advance: 불러온 뒤 「1개월 진행」을 한 번 누른다(단계 해금 뒤 화면 — 예: 60개월 피니싱).
// --shots <폴더>: 사람 세이브 재생(1단계 통합 목록 「마 ④」) — 첫 폭에서 탭마다 전체 화면 그림(<세이브>-<탭>.png)과 화면 글(<…>.txt)을 남기고, 끝에 탭별 글자 수 · 조작 요소 수 표를 낸다.
//   글 파일은 두 빌드 사이에 `diff -r`로 견줄 수 있다(같은 세이브에서 화면 문구가 어떻게 달라졌나). 검사 결과(종료 코드)는 바꾸지 않는다.
// 증류소 탭은 「숙성 중인 캐스크」를 펼치고 "나머지 n통 더 보기"까지 누른다. 판매 탭은 「한 화면 가격표」를 펼친다. 걸린 것이 하나라도 있으면 종료 코드 1.
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const url = args[0];
const advance = args.includes('--advance');
const wi = args.indexOf('--widths');
const widths = wi >= 0 ? args[wi + 1].split(',').map(Number) : [1280, 1366, 1920]; // 1,366 = 흔한 노트북 폭([결정 #526])
const si = args.indexOf('--shots');
const shots = si >= 0 ? args[si + 1] : null;
if (shots) require('fs').mkdirSync(shots, { recursive: true });
const saves = args.slice(1).filter((a, i, arr) => !a.startsWith('--') && arr[i - 1] !== '--widths' && arr[i - 1] !== '--shots');
const sizes = [];
if (!url || !saves.length) { console.error('쓰는 법: node scripts/ui-reach.cjs <url> <세이브.json> … [--advance] [--widths 1280,1366,1920]'); process.exit(2); }

/** 페이지 안에서 — 넘치는 칸 안의 손닿지 않는 조작 요소 */
function hiddenControls() {
  const out = [];
  for (const box of document.querySelectorAll('main *')) {
    const ox = getComputedStyle(box).overflowX;
    if (!['auto', 'scroll', 'hidden'].includes(ox) || box.scrollWidth <= box.clientWidth + 1) continue;
    const edge = box.getBoundingClientRect().right;
    for (const el of box.querySelectorAll('button, select, input')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue; // 숨은 요소
      if (r.right > edge + 1) out.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 30));
    }
  }
  return out;
}

(async () => {
  const browser = await chromium.launch();
  let total = 0;
  for (const f of saves) {
    for (const w of widths) {
      const p = await browser.newPage({ viewport: { width: w, height: 900 } });
      const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
      await p.goto(url); await p.waitForTimeout(600);
      await p.getByLabel('기록 파일 불러오기').setInputFiles(f); await p.waitForTimeout(1500);
      const brief = p.getByRole('dialog', { name: '이번 달 소식' });
      const close = async () => { for (let i = 0; i < 4 && await brief.count(); i++) { await brief.getByRole('button', { name: '확인' }).click().catch(() => {}); await p.waitForTimeout(150); } };
      await close();
      const ack = p.getByRole('button', { name: '이 빌드로 계속' }); if (await ack.count()) await ack.click();
      const cont = p.getByRole('button', { name: /^계속 운영/ }); if (await cont.count()) { await cont.first().click(); /* 결과 카드는 위(제목 줄)와 아래에 같은 [계속 운영]을 둘 그린다(Verdict.tsx — 승리 달 세이브) */ await p.waitForTimeout(400); }
      if (advance) { const adv = p.getByRole('button', { name: '1개월 진행' }); if (await adv.isDisabled()) { const fix = p.getByRole('button', { name: '일반 수리' }).first(); if (await fix.count()) { await fix.click(); await p.waitForTimeout(300); } } /* [결정 #490] ① 증류기 1대의 고장 카드 — 기본값을 고르고 진행 */ await adv.click(); await p.waitForTimeout(1500); await close(); }
      const tabs = (await p.locator('nav[aria-label="메뉴"] button').allInnerTexts()).map((t) => t.trim());
      const row = {};
      for (const name of tabs) {
        await p.locator('nav[aria-label="메뉴"] button', { hasText: name }).first().click(); await p.waitForTimeout(500);
        if (name === '증류소') {
          const fold = p.locator('#mvp-warehouse button').first();
          if (await fold.count()) { await fold.click().catch(() => {}); await p.waitForTimeout(400); }
          const more = p.getByRole('button', { name: /나머지 \d+통 더 보기/ }); if (await more.count()) { await more.click(); await p.waitForTimeout(300); }
        }
        if (name === '판매') { // 접힌 「한 화면 가격표」를 펼친다(#438 묶음 ③ · MKT, ARCH 동의 2026-11-27)
          const pt = p.locator('button[aria-controls="price-table-body"][aria-expanded="false"]');
          if (await pt.count()) { await pt.first().click().catch(() => {}); await p.waitForTimeout(400); }
        }
        const hid = await p.evaluate(hiddenControls);
        if (shots && w === widths[0]) {
          const base = `${shots}/${f.split('/').pop().replace(/\.json$/, '').replace(/^distillery-mvp-/, '').replace(/-\d{12}$/, '')}-${name}`;
          const text = await p.locator('main').innerText();
          require('fs').writeFileSync(`${base}.txt`, text + '\n');
          await p.screenshot({ path: `${base}.png`, fullPage: true });
          sizes.push({ save: base.split('/').pop(), chars: text.replace(/\s+/g, '').length, lines: text.split('\n').filter((l) => l.trim()).length, controls: await p.locator('main button:visible, main select:visible, main input:visible').count(), height: await p.evaluate(() => document.documentElement.scrollHeight) });
        }
        const docW = await p.evaluate(() => document.documentElement.scrollWidth);
        if (hid.length || docW > w) row[name] = { hidden: hid.length, sample: [...new Set(hid)].slice(0, 4), ...(docW > w ? { docOverflow: docW } : {}) };
        total += hid.length + (docW > w ? 1 : 0);
      }
      console.log(`${f.split('/').pop()} @${w}: ${Object.keys(row).length ? JSON.stringify(row) : 'OK'}${errs.length ? ` · 콘솔 오류 ${errs.length}: ${errs[0]}` : ''}`);
      total += errs.length;
      await p.close();
    }
  }
  await browser.close();
  if (shots) {
    console.log('| 세이브-탭 | 글자 | 줄 | 조작 요소 | 화면 높이(px) |\n|---|---|---|---|---|');
    for (const z of sizes) console.log(`| ${z.save} | ${z.chars.toLocaleString()} | ${z.lines} | ${z.controls} | ${z.height.toLocaleString()} |`);
  }
  console.log(total ? `걸림 ${total}` : 'REACH_OK');
  process.exit(total ? 1 : 0);
})();
