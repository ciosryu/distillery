// [결정 #461] AI 대리 판의 얇은 틀 — 저장소를 읽지 않은 새 세션이 화면 글만 보고 버튼을 눌러 판을 둔다(ARCH · 2026-12-07).
//
// 웹 빌드를 브라우저 한 장으로 띄워 두고, 같은 페이지를 HTTP로 조작한다(명령 사이에 화면 상태 · 열린 대화상자 · 입력값이 그대로 남는다).
//   npm run build && npx vite preview --port 4317 --strictPort &
//   node scripts/ai-play.cjs [--url http://localhost:4317/] [--port 4318] [--load <세이브.json>] [--log <기록.jsonl>] &
// 모는 세션은 curl만 쓴다(명령 목록은 GET /help). 화면은 「보이는 글 + 번호 붙은 조작 요소」로만 돌려준다 — 상태 JSON · 숨은 값은 주지 않는다.
// 이 기계 안에서만 연다(127.0.0.1) — 같은 망의 다른 기계가 판을 조작하지 못하게(PM 메모 #1545).
// --log: 명령과 결과 앞부분을 한 줄씩 남긴다(대리 판 기록 — 발견은 [대리 판 — 확인 필요]로만 쓴다, docs/design/ai-play.md).
const http = require('http');
const fs = require('fs');
const { chromium } = require('playwright');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const URL_ = arg('--url', 'http://localhost:4317/');
const PORT = Number(arg('--port', 4318));
const LOAD = arg('--load', null);
const LOG = arg('--log', null);
const MAX_TEXT = 12000; // 한 번에 돌려주는 화면 글 상한(글자) — 넘으면 끝을 자르고 알린다

const HELP = `명령 (모두 GET · 값은 URL 인코딩):
  /look                 지금 화면 — 보이는 글 + 번호 붙은 조작 요소 [n]
  /press?n=7            [7]을 누른다
  /fill?n=7&v=1200      [7] 입력 칸에 값을 넣고 Enter를 누른다(사람이 값을 확정하듯 — [결정 #483])
  /select?n=7&v=이름    [7] 고르기 칸에서 보이는 이름으로 고른다
  /check?n=7            [7] 체크 칸을 켜고 끈다
  /scroll?to=위|아래     화면을 맨 위 · 맨 아래로 (글은 화면 밖까지 다 돌려주므로 보통 필요 없다)
  /save?path=파일.json  「기록 내보내기」로 지금 판을 파일로 남긴다
  /errors               지금까지 난 화면 오류(있으면 개발자가 볼 것)
번호는 /look을 할 때마다 다시 매긴다 — 누르기 전에 늘 /look으로 번호를 확인한다.`;

let page;
const errors = [];
const log = (cmd, out) => { if (LOG) fs.appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), cmd, out: String(out).slice(0, 400) }) + '\n'); };

/** 페이지 안에서 — 보이는 조작 요소에 번호를 매기고 글과 함께 돌려준다 */
function snapshot(maxText) {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  document.querySelectorAll('[data-ai]').forEach((el) => el.removeAttribute('data-ai'));
  const root = document.querySelector('[role="dialog"]:not([aria-hidden="true"])') || document.body; // 대화상자가 열려 있으면 그 안만 — 사람도 그것만 누를 수 있다
  const controls = [];
  for (const el of root.querySelectorAll('button, select, input, textarea, a[href], [role="button"], summary')) {
    if (!vis(el) && !(el.tagName === 'INPUT' && el.type === 'file')) continue;
    if (el.tagName === 'INPUT' && el.type === 'hidden') continue;
    const n = controls.length + 1;
    el.setAttribute('data-ai', String(n));
    const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.getAttribute('title') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
    let kind = el.tagName === 'SELECT' ? '고르기' : el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? (['checkbox', 'radio'].includes(el.type) ? `체크(${el.checked ? '켬' : '끔'})` : el.type === 'file' ? '파일' : '입력') : '버튼';
    let extra = '';
    if (el.tagName === 'SELECT') extra = ` = ${el.selectedOptions[0]?.textContent?.trim() ?? ''} (보기: ${[...el.options].map((o) => o.textContent.trim()).slice(0, 12).join(' / ')})`;
    else if (kind === '입력') extra = ` = ${el.value}`;
    if (el.disabled) extra += ' (지금 못 누름)';
    controls.push(`[${n}] ${kind} ${label}${extra}`);
  }
  let text = root.innerText.replace(/\n{3,}/g, '\n\n').trim();
  const cut = text.length > maxText;
  if (cut) text = text.slice(0, maxText) + `\n… (글 ${text.length.toLocaleString()}자 가운데 앞 ${maxText.toLocaleString()}자만)`;
  return `${root === document.body ? '' : '(대화상자가 열려 있다 — 그 안만 보인다)\n'}── 화면 글 ──\n${text}\n\n── 조작 요소 ──\n${controls.join('\n')}`;
}

const settle = () => page.waitForTimeout(700);
const el = (n) => page.locator(`[data-ai="${Number(n)}"]`);

async function handle(path, q) {
  switch (path) {
    case '/help': return HELP;
    case '/look': return page.evaluate(snapshot, MAX_TEXT);
    case '/press': { const e = el(q.get('n')); if (!(await e.count())) return '그 번호가 없다 — /look으로 다시 본다'; await e.click({ timeout: 3000 }); await settle(); return page.evaluate(snapshot, MAX_TEXT); }
    // [결정 #483] 값을 넣은 뒤 Enter로 확정한다(사람이 값을 확정하듯)
    case '/fill': { const e = el(q.get('n')); if (!(await e.count())) return '그 번호가 없다 — /look으로 다시 본다'; await e.fill(q.get('v') ?? ''); await e.press('Enter'); await settle(); return page.evaluate(snapshot, MAX_TEXT); }
    case '/select': { const e = el(q.get('n')); if (!(await e.count())) return '그 번호가 없다 — /look으로 다시 본다'; await e.selectOption({ label: q.get('v') ?? '' }); await settle(); return page.evaluate(snapshot, MAX_TEXT); }
    case '/check': { const e = el(q.get('n')); if (!(await e.count())) return '그 번호가 없다 — /look으로 다시 본다'; await e.click(); await settle(); return page.evaluate(snapshot, MAX_TEXT); }
    case '/scroll': await page.evaluate((to) => window.scrollTo(0, to === '아래' ? document.body.scrollHeight : 0), q.get('to')); return '움직였다';
    case '/save': {
      const out = q.get('path'); if (!out) return 'path가 필요하다';
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.getByRole('button', { name: /기록 내보/ }).first().click()]);
      await dl.saveAs(out); return `남겼다: ${out}`;
    }
    case '/errors': return errors.length ? errors.join('\n') : '없음';
    default: return `모르는 명령 — /help`;
  }
}

(async () => {
  const browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(URL_); await page.waitForTimeout(800);
  if (LOAD) { await page.getByLabel('기록 파일 불러오기').setInputFiles(LOAD); await page.waitForTimeout(1500); }
  http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    let out;
    try { out = await handle(u.pathname, u.searchParams); } catch (e) { out = `실패: ${String(e).split('\n')[0].slice(0, 200)} — /look으로 다시 본다`; }
    log(u.pathname + u.search, out);
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end(out + '\n');
  }).listen(PORT, '127.0.0.1', () => console.log(`AI_PLAY_READY http://localhost:${PORT}/help`));
})();
