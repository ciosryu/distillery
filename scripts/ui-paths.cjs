// 마 ② 다음 걸음 — 핵심 길을 **실제 버튼으로** 눌러 보고, 판이 정말 바뀌었는지를 내보낸 세이브로 확인한다(1단계 통합 목록 마 ② · ARCH · 2026-12-07).
//
// `ui:play`는 봇이 엔진에 행동을 바로 넣고 화면은 그리기만 한다 — 버튼 → 행동 연결은 재지 않는다. 이 검사가 그 빈칸을 메운다.
// 길마다 새 페이지에서 세이브를 불러와 → 버튼을 누르고 → 「기록 내보내기」로 받은 세이브를 누르기 전 세이브와 견준다.
// 길이 지금 판에서 열려 있지 않으면(버튼이 없음 · 못 누름) 「건너뜀」으로 적고 실패로 치지 않는다 — 어느 길이 비었는지는 끝 표에 남는다.
//
// 쓰는 법 (빌드를 띄운 뒤):
//   npm run build && npx vite preview --port 4317 --strictPort &
//   node scripts/ui-paths.cjs http://localhost:4317/ <세이브.json>      — 세이브 없이 부르면 새 판 길만 돈다
// 실패(눌렀는데 판이 안 바뀜 · 화면 오류)가 하나라도 있으면 종료 코드 1.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const [url, saveFile] = process.argv.slice(2);
if (!url) { console.error('쓰는 법: node scripts/ui-paths.cjs <url> [<세이브.json>]'); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-paths-'));
const SKIP = Symbol('skip');

const J = (x) => JSON.stringify(x ?? null);
const tab = (p, name) => p.locator('nav[aria-label="메뉴"] button', { hasText: name }).first().click().then(() => p.waitForTimeout(500));
/** 보이고 누를 수 있는 첫 버튼 — 없으면 건너뜀. 기본은 본문(main) 안만 찾는다 — 메뉴 탭 「판매」와 원액 B2B의 [판매]처럼 이름이 겹친다 */
async function press(p, name, scope = p.locator('main')) {
  const b = scope.getByRole('button', { name }).filter({ visible: true });
  if (!(await b.count())) throw SKIP;
  const first = b.first();
  if (name === '1개월 진행' && await first.isDisabled()) { const fix = p.getByRole('button', { name: '일반 수리' }).first(); if (await fix.count()) { await fix.click(); await p.waitForTimeout(300); } } // [결정 #490] ① 증류기 1대의 고장 카드 — 기본값을 고르고 진행
  if (await first.isDisabled()) throw SKIP;
  await first.click(); await p.waitForTimeout(700);
  // 되돌릴 수 없는 행동은 같은 자리에 확인 버튼이 한 번 더 뜬다(「정말 판매」 · 「한 번 더 누르면 실행」) — 사람처럼 한 번 더 누른다
  const again = p.locator('main').getByRole('button', { name: /^정말 |^한 번 더 누르면/ }).filter({ visible: true });
  if (await again.count()) { await again.first().click(); await p.waitForTimeout(700); }
}
/** 고르기 칸에서 지금 값과 다른 첫 보기로 */
async function reselect(p, label) {
  const sel = p.getByLabel(label).filter({ visible: true });
  if (!(await sel.count())) throw SKIP;
  const el = sel.first();
  const opts = await el.evaluate((e) => ({ cur: e.value, all: [...e.options].filter((o) => !o.disabled).map((o) => o.value) }));
  const next = opts.all.find((v) => v !== opts.cur);
  if (next == null) throw SKIP;
  await el.selectOption(next); await p.waitForTimeout(700);
}
async function closeDialogs(p) {
  const brief = p.getByRole('dialog', { name: '이번 달 소식' });
  for (let i = 0; i < 4 && await brief.count(); i++) { await brief.getByRole('button', { name: '확인' }).click().catch(() => {}); await p.waitForTimeout(150); }
  const ack = p.getByRole('button', { name: '이 빌드로 계속' }); if (await ack.count()) await ack.click();
  const heritage = p.getByRole('dialog', { name: '헤리티지 병입' }); // 12년 첫 병입(캠페인 승리) 뒤 축하 화면 — 머리글을 덮는다
  if (await heritage.count()) { await heritage.getByRole('button', { name: '판매 목록으로' }).click(); await p.waitForTimeout(400); }
  const cont = p.getByRole('button', { name: /^계속 운영/ }); if (await cont.count()) { await cont.click(); await p.waitForTimeout(400); }
}
async function exportSave(p, name) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.getByRole('button', { name: /기록 내보/ }).first().click()]);
  const f = path.join(tmp, `${name}.json`); await dl.saveAs(f);
  return JSON.parse(fs.readFileSync(f, 'utf8')).save;
}
const loadFile = async (p, f) => { await p.getByLabel('기록 파일 불러오기').setInputFiles(f); await p.waitForTimeout(1500); await closeDialogs(p); };

/** 길: 이름 · 하는 일 · 바뀌어야 하는 것(누르기 전 · 뒤 세이브 → 참이면 통과) */
const PATHS = [
  { name: '1개월 진행', run: (p) => press(p, '1개월 진행', p), ok: (a, b) => b.month === a.month + 1 },
  { name: '되돌리기', run: async (p) => { await press(p, '1개월 진행', p); await closeDialogs(p); await press(p, /되돌리기/, p); }, ok: (a, b) => b.month === a.month },
  { name: '통 주문(쿠퍼리지)', run: async (p) => { await tab(p, '증류소'); await press(p, /^주문 [\d,.]+(만|억)/); }, ok: (a, b) => b.inventory.caskOrders.length > a.inventory.caskOrders.length },
  { name: '통 즉시 사기', run: async (p) => { await tab(p, '증류소'); await press(p, /^즉시 [\d,.]+(만|억)/); }, ok: (a, b) => b.inventory.casks.length > a.inventory.casks.length },
  { name: '통입(손)', run: async (p) => { await tab(p, '증류소'); await press(p, /^통입 \([\d.]+%\)/); }, ok: (a, b) => b.inventory.casks.filter((c) => c.contents).length > a.inventory.casks.filter((c) => c.contents).length },
  { name: '자동 통입 켜기', run: async (p) => { await tab(p, '증류소'); await press(p, '자동 통입 켜기'); }, ok: (a, b) => !a.inventory.autoFill && !!b.inventory.autoFill },
  { name: '병입(새 제품)', run: async (p) => { await tab(p, '블렌딩·병입'); const cb = p.locator('main').getByLabel(/^싱글 몰트.* 선택$/).filter({ visible: true }); if (!(await cb.count())) throw SKIP; await cb.first().check(); await p.waitForTimeout(500); await press(p, /^병입하기/); }, ok: (a, b) => b.commerce.products.length > a.commerce.products.length && J(a.inventory.casks) !== J(b.inventory.casks) },
  { name: '숙성고 증설', run: async (p) => { await tab(p, '증류소'); await press(p, /^증설 \+\d+칸/); }, ok: (a, b) => J(a.site) + J(a.inventory.warehouseBase) + J(a.production.equipment) !== J(b.site) + J(b.inventory.warehouseBase) + J(b.production.equipment) },
  { name: '소주 생산 건너뛰기', run: async (p) => { await tab(p, '생산'); await press(p, '이번 달 소주 생산 건너뛰기'); }, ok: (a, b) => a.production.skipSojuMonth !== b.month && b.production.skipSojuMonth === b.month },
  { name: '자동 납품 바꾸기', run: async (p) => { await tab(p, '판매'); await reselect(p, / 자동 납품$/); }, ok: (a, b) => J(a.commerce.products) !== J(b.commerce.products) },
  { name: '제품 가격 정책 바꾸기', run: async (p) => { await tab(p, '판매'); await reselect(p, /^(?!모든 제품).+ 자동 가격 정책$/); }, ok: (a, b) => J(a.commerce.products) !== J(b.commerce.products) },
  { name: '원액 B2B 판매', run: async (p) => { await tab(p, '원액 B2B'); await press(p, /^판매$/); }, ok: (a, b) => b.finance.cash !== a.finance.cash || J(a.inventory.casks) !== J(b.inventory.casks) || J(a.inventory.lots) !== J(b.inventory.lots) },
  { name: '직원 업무 바꾸기', run: async (p) => { await tab(p, '직원'); try { await press(p, '시음회'); } catch (e) { if (e !== SKIP) throw e; await press(p, '숙성 점검'); } }, ok: (a, b) => J(a.hr) !== J(b.hr) },
  { name: '대출 받기', run: async (p) => { await tab(p, '재무'); await press(p, /^실행$/); }, ok: (a, b) => b.finance.loans.length > a.finance.loans.length || b.finance.cash > a.finance.cash },
];

(async () => {
  const browser = await chromium.launch();
  const rows = [];
  const open = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    p.setDefaultTimeout(15000); // 버튼이 가려지거나 사라지면 기다리지 않고 실패로 적는다(시간 제한이 없으면 한 길에서 멈춘다)
    const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    await p.goto(url); await p.waitForTimeout(600);
    return { p, errs };
  };
  // 새 판 — 사업 계획서 → 사업 시작
  {
    const { p, errs } = await open();
    let r;
    try {
      await p.getByLabel('증류소 이름').fill('길 검사');
      await press(p, '사업 시작', p); await closeDialogs(p);
      const s = await exportSave(p, 'new');
      r = s.month === 0 && s.scenario?.id ? '통과' : `실패: month ${s.month} · scenario ${s.scenario?.id}`;
    } catch (e) { r = e === SKIP ? '건너뜀' : `실패: ${String(e).split('\n')[0].slice(0, 120)}`; }
    rows.push({ name: '새 판 시작(사업 계획서)', r: errs.length && r === '통과' ? `실패: 화면 오류 ${errs[0]}` : r });
    await p.close();
  }
  if (saveFile) {
    // 내보내기 → 불러오기 → 다시 내보내기가 같은 판인가
    {
      const { p, errs } = await open();
      let r;
      try {
        await loadFile(p, saveFile); const a = await exportSave(p, 'rt-a');
        await loadFile(p, path.join(tmp, 'rt-a.json')); const b = await exportSave(p, 'rt-b');
        r = J(a) === J(b) ? '통과' : '실패: 다시 불러온 판이 다르다';
      } catch (e) { r = `실패: ${String(e).split('\n')[0].slice(0, 120)}`; }
      rows.push({ name: '기록 내보내기 → 불러오기', r: errs.length && r === '통과' ? `실패: 화면 오류 ${errs[0]}` : r });
      await p.close();
    }
    for (const x of PATHS) {
      const { p, errs } = await open();
      let r;
      try {
        await loadFile(p, saveFile);
        const a = await exportSave(p, 'a');
        await x.run(p); await closeDialogs(p);
        const b = await exportSave(p, 'b');
        r = x.ok(a, b) ? '통과' : '실패: 눌렀는데 판이 바뀌지 않았다';
      } catch (e) { r = e === SKIP ? '건너뜀(이 판에서 버튼이 없거나 못 누름)' : `실패: ${String(e).split('\n')[0].slice(0, 120)}`; }
      if (errs.length && !r.startsWith('실패')) r = `실패: 화면 오류 ${errs[0]}`;
      rows.push({ name: x.name, r });
      await p.close();
    }
  }
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`| 길 | 결과 (${saveFile ? path.basename(saveFile) : '새 판만'}) |\n|---|---|`);
  for (const x of rows) console.log(`| ${x.name} | ${x.r} |`);
  const bad = rows.filter((x) => x.r.startsWith('실패')).length;
  console.log(bad ? `실패 ${bad}` : `PATHS_OK (건너뜀 ${rows.filter((x) => x.r.startsWith('건너뜀')).length})`);
  process.exit(bad ? 1 : 0);
})();
