const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await p.goto(process.argv[3]); await p.waitForTimeout(600);
  await p.getByLabel('기록 파일 불러오기').setInputFiles(process.argv[2]); await p.waitForTimeout(1500);
  const names = ['1개월 진행', '분기 진행', '1년 진행', '다음 알림까지'];
  const banner = p.getByRole('banner');
  const dis = async () => (await Promise.all(names.map((n) => banner.getByRole('button', { name: n }).first().isDisabled()))).map((x) => (x ? 'off' : 'ON')).join(' ');
  // 소식 창을 고르지 않고 닫는다
  for (let i = 0; i < 4; i++) { const d = p.getByRole('dialog', { name: '이번 달 소식' }); if (!(await d.count())) break; await d.getByRole('button', { name: '확인' }).click().catch(() => {}); await p.waitForTimeout(200); }
  const ack = p.getByRole('button', { name: '이 빌드로 계속' }); if (await ack.count()) await ack.click({ timeout: 3000 }).catch(() => {});
  const tabs = (await p.locator('nav[aria-label="메뉴"] button').allInnerTexts()).map((t) => t.trim());
  const rows = [];
  for (const t of tabs) {
    await p.locator('nav[aria-label="메뉴"] button', { hasText: t }).first().click(); await p.waitForTimeout(300);
    const status = await banner.getByRole('status').filter({ hasText: '먼저 고른다' }).first().innerText().catch(() => '(없음)');
    const card = await p.getByRole('button', { name: '일반 수리' }).count();
    rows.push({ tab: t, buttons: await dis(), status, cardButtons: card });
  }
  // 증류소 탭 맨 위 카드에서 고른다
  await p.locator('nav[aria-label="메뉴"] button').first().click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: '일반 수리' }).first().click(); await p.waitForTimeout(500);
  const afterPick = await dis();
  const m0 = /\d+년 \d+월/.exec(await banner.innerText())?.[0];
  await banner.getByRole('button', { name: '1개월 진행' }).click(); await p.waitForTimeout(1500);
  const m1 = /\d+년 \d+월/.exec(await banner.innerText())?.[0];
  console.log(JSON.stringify({ rows, afterPick, m0, m1, errs }, null, 1)); await b.close();
})();
