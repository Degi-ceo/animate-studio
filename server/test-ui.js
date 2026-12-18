// UI end-to-end audit (npm run test:ui): the real app in headless Chromium, clicked like a person would.
// FREE ONLY: no Claude, no ElevenLabs. Three locks: the server's fetch is trapped (any request to a paid API is
// refused and counted), every paid POST from the page is aborted and fails the run (the one PAID confirm we test is
// answered by a mock in the browser), and no job is ever queued. It runs on a temp copy of episodes/ (ANIMATE_EPISODES;
// build/ folders and media are linked, not copied), a temp config and a temp copy of assets/audio, all removed at the
// end: on success, on failure, on Ctrl-C (SIGINT), SIGTERM and after UI_TIMEOUT seconds (default 900). The repo's
// episodes/ is never written: no stray post.txt, post.json or publish-state.json.
// UI_SHOTS=1 also writes the review screenshots to docs/ui/audit/.
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
// ── isolation: everything below works on a temp copy of episodes/ that is always removed ──
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-e2e-'));
const REAL_EPS = path.join(ROOT, 'episodes'), EPS = path.join(T, 'episodes');
let cleaned = false, browserRef = null;
function cleanup() { if (cleaned) return; cleaned = true; try { fs.rmSync(T, { recursive: true, force: true }); } catch (e) { /* best effort */ } }
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { console.error(`\ntest:ui: ${sig}: cleaning up ${T}`); stop(130); });
const TIMEOUT = +(process.env.UI_TIMEOUT || 900);
setTimeout(() => { console.error(`test:ui: timed out after ${TIMEOUT} s: cleaning up`); stop(124); }, TIMEOUT * 1000).unref();
let stopping = 0;
function stop(code) { if (stopping) return; stopping = code; cleanup(); const b = browserRef; browserRef = null; Promise.race([b ? b.close().catch(() => {}) : null, new Promise((r) => setTimeout(r, 3000))]).finally(() => { cleanup(); process.exit(code); }); }
// small files are copied; build/ folders and media are symlinked (read-only use, gitignored anyway)
function mirror(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory() && e.name === 'build') fs.symlinkSync(a, b, 'dir');
    else if (e.isDirectory()) mirror(a, b);
    else if (/\.(mp4|wav)$/i.test(e.name)) fs.symlinkSync(a, b);
    else if (e.isFile()) fs.copyFileSync(a, b);
  }
}
if (fs.existsSync(REAL_EPS)) mirror(REAL_EPS, EPS);
process.env.ANIMATE_EPISODES = EPS; // before the server is required: server/state.js reads it once

const EP = 'reply-in-a-minute', EPD = path.join(EPS, EP), DEMO = path.join(EPS, 'zz-e2e-draft');
const SHOTS = process.env.UI_SHOTS === '1', SHOT_DIR = path.join(ROOT, 'docs', 'ui', 'audit');
// UI_BROWSER=chromium (default) | webkit (Safari's engine) | firefox
const BROWSER = process.env.UI_BROWSER || 'chromium';
let engine;
try { engine = require('playwright')[BROWSER]; } catch (e) { console.error('test:ui needs Playwright (npm i -g playwright && npx playwright install chromium)'); process.exit(2); }
if (!engine) { console.error(`UI_BROWSER must be chromium, webkit or firefox (got ${BROWSER})`); process.exit(2); }
if (!fs.existsSync(path.join(ROOT, 'studio-app', 'dist', 'index.html'))) { console.error('build the UI first: npm --prefix studio-app run build'); process.exit(2); }
if (!fs.existsSync(EPD)) { console.error(`test:ui needs the example episode episodes/${EP}`); process.exit(2); }

// ── lock 1: nothing in this process may reach a paid API ──
const PAID_HOSTS = /(^|\.)(anthropic\.com|elevenlabs\.io)$/;
const paidTried = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  const host = (() => { try { return new URL(String(url && url.url ? url.url : url)).hostname; } catch (e) { return ''; } })();
  if (PAID_HOSTS.test(host)) { paidTried.push(host); throw new Error(`test:ui: ${host} is off limits`); }
  return realFetch(url, o);
};
delete process.env.ANTHROPIC_API_KEY; delete process.env.ELEVENLABS_API_KEY;
process.env.ANIMATE_CONFIG = path.join(T, 'config.json');
fs.cpSync(path.join(ROOT, 'assets', 'audio'), path.join(T, 'audio'), { recursive: true });
process.env.ANIMATE_AUDIO_DIR = path.join(T, 'audio');

const EPISODE_JSON = fs.readFileSync(path.join(EPD, 'episode.json'), 'utf8');
const restore = cleanup; // the temp episodes/, config and audio go in one sweep
function demo() {
  fs.mkdirSync(DEMO, { recursive: true });
  const c = (i) => ({ title: `E2E idea ${i}`, premise: `premise ${i}`, hook: `hook ${i}`, twist: `twist ${i}`, scores: { hook: 8, fit: 8, escalation: 7, loop: 8 }, total: 31, valid: true, chosen: i === 0 });
  fs.writeFileSync(path.join(DEMO, 'ideas-candidates.json'), JSON.stringify({ slug: 'zz-e2e-draft', candidates: [0, 1, 2].map(c) }, null, 2));
  fs.writeFileSync(path.join(DEMO, 'idea.json'), JSON.stringify({ slug: 'zz-e2e-draft', title: 'E2E idea 0', premise: 'premise 0', hook: 'hook 0', twist: 'twist 0' }, null, 2));
}

const results = [];
async function step(name, fn) {
  const t0 = Date.now();
  try { await fn(); results.push([true, name]); console.log(`✓ ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch (e) { results.push([false, name, e.message]); console.log(`✗ ${name}\n    ${String(e.message).split('\n').join('\n    ')}`); }
}

(async () => {
  demo();
  const { server } = require('./index');
  const J = require('./jobs');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try { browser = browserRef = await engine.launch({ handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false }); /* our handlers close it and clean up */ } catch (e) { console.error(`${BROWSER} is not installed: npx playwright install --with-deps ${BROWSER}\n${e.message.split('\n')[0]}`); process.exit(2); }
  console.log(`browser: ${BROWSER} ${browser.version()}`);
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();

  // ── collectors ──
  const problems = [], paidBlocked = [], apiCalls = [];
  let mockAutopilot = null; // set while one test deliberately answers the PAID confirm with a mock
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource: net::ERR_ABORTED/.test(m.text())) problems.push(`console.error: ${m.text()}${m.location() && m.location().url ? ` (${m.location().url})` : ''}`); });
  page.on('response', (r) => { const u = new URL(r.url()); if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.request().method()} ${u.pathname}`); });
  page.on('requestfailed', (r) => { const u = r.url(); if (!/\/ep\/|\.mp4|\.mp3|\.wav|\/api\/events/.test(u)) problems.push(`requestfailed: ${u} ${r.failure() && r.failure().errorText}`); });

  // ── lock 2: the page may not start anything paid ──
  await page.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin !== base) { problems.push(`external request: ${u.href}`); return route.abort(); }
    if (u.pathname.startsWith('/api/') && req.method() !== 'GET') {
      let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) { /* binary upload */ }
      apiCalls.push(`${req.method()} ${u.pathname}`);
      if (mockAutopilot && req.method() === 'POST' && u.pathname === '/api/autopilot') { mockAutopilot.push(b); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'e2e-mock', kind: 'autopilot', status: 'queued', opts: b }) }); }
      const paid = /^\/api\/(autopilot|ideas)$/.test(u.pathname) || (u.pathname === '/api/episodes' && b.start) || /\/candidates\/more$/.test(u.pathname) || (/\/(produce|run|stage)$/.test(u.pathname) && b.paid === true);
      if (paid) { paidBlocked.push(`${req.method()} ${u.pathname}`); return route.abort(u.pathname === '/api/episodes' ? 'aborted' : 'failed'); } // a paid create-and-start reads as a cancelled request
      if (/\/(produce|run|stage|approve)$/.test(u.pathname)) { paidBlocked.push(`job ${u.pathname} (this audit queues no jobs)`); return route.abort(); }
    }
    return route.continue();
  });

  const go = async (hash, sel) => { await page.goto(`${base}/${hash}`); if (sel) await page.waitForSelector(sel, { timeout: 15000 }); await page.waitForTimeout(400); };
  const dialogs = () => page.locator('[role=dialog]').count();
  const dockHidden = () => page.evaluate(() => {
    const d = document.querySelector('[data-dock]'); if (!d) return true;
    const r = d.getBoundingClientRect(), el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !d.contains(el);
  });
  const dockTop = () => page.evaluate(() => document.querySelector('[data-dock]').getBoundingClientRect().top);
  async function closeBoth(open, label) {
    await open(); assert.strictEqual(await dialogs(), 1, `${label}: opens one dialog`);
    assert(await dockHidden(), `${label}: the dock is drawn over the open layer`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    assert.strictEqual(await dialogs(), 0, `${label}: Esc closes it`);
    await open(); await page.mouse.click(12, 500); await page.waitForTimeout(250);
    assert.strictEqual(await dialogs(), 0, `${label}: a click on the backdrop closes it`);
  }
  // a phone / tablet context with the same lock as the main page. allow: non-GET API paths the test may send (free ones
  // only); job: a running job to show (answered in the browser, the server never sees it)
  const { devices } = require('playwright');
  async function mobile(device, { allow = /\/(validate|live)$/, job = null } = {}) {
    const opts = { ...(typeof device === 'string' ? devices[device] : device) };
    if (BROWSER === 'firefox') delete opts.isMobile; // Firefox has no mobile emulation: same size, touch and user agent
    const pctx = await browser.newContext({ ...opts, deviceScaleFactor: SHOTS ? 2 : 1 });
    const ph = await pctx.newPage(), bad = [];
    ph.on('pageerror', (e) => bad.push(`pageerror: ${e.message}`));
    ph.on('response', (r) => { if (r.status() >= 400) bad.push(`HTTP ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
    await ph.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      if (u.origin !== base) { bad.push(`external request: ${u.href}`); return route.abort(); }
      if (job && req.method() === 'GET' && u.pathname === '/api/jobs') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([job]) });
      if (job && u.pathname === '/api/events') return route.fulfill({ status: 200, contentType: 'text/event-stream', body: `event: job\ndata: ${JSON.stringify(job)}\n\n` });
      if (u.pathname.startsWith('/api/') && req.method() !== 'GET' && !allow.test(u.pathname)) { paidBlocked.push(`mobile ${req.method()} ${u.pathname}`); return route.abort(); }
      return route.continue();
    });
    const pgo = async (hash, sel) => { await ph.goto(`${base}/${hash}`); await ph.waitForSelector(sel, { timeout: 15000 }); await ph.waitForTimeout(600); };
    const overflow = () => ph.evaluate(() => {
      const de = document.documentElement, out = [];
      if (de.scrollWidth > de.clientWidth + 1) out.push(`page scrolls sideways (${de.scrollWidth} > ${de.clientWidth})`);
      // inside a scroll box = reachable, fine; cut off by an overflow:hidden parent = fine for decoration, an error for a control
      const clipped = (el) => { const r = el.getBoundingClientRect(), ctl = el.matches('button, a[href], input, select, textarea, [role=tab], [role=menuitem]'); for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const ox = getComputedStyle(p).overflowX; if (/auto|scroll/.test(ox)) return true; if (/hidden|clip/.test(ox)) { if (!ctl) return true; const q = p.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1) return false; } } return false; };
      for (const el of document.querySelectorAll('main *, [data-dock] *, [role=dialog] *')) {
        const r = el.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(el).position === 'fixed') continue;
        if ((r.right > innerWidth + 1 || r.left < -1) && !clipped(el)) out.push(`${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').slice(0, 3).join('.') : ''} → ${Math.round(r.left)}..${Math.round(r.right)}px`);
      }
      return [...new Set(out)].slice(0, 8);
    });
    const inView = (sel) => ph.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; }, sel);
    const settle = () => ph.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 5000 });
    const topBar = () => ph.evaluate(() => { scrollTo(0, 0); return [...document.querySelectorAll('header button')].filter((b) => b.offsetParent && /Save|Rebuild|voice|Stop/.test(b.textContent + (b.getAttribute('aria-label') || ''))).map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.trim() || b.getAttribute('aria-label'), r.left >= -1 && r.right <= innerWidth + 1]; }); });
    const dockTopM = () => ph.evaluate(() => document.querySelector('[data-dock]').getBoundingClientRect().top);
    return { ph, pgo, overflow, inView, settle, topBar, dockTopM, bad, close: () => pctx.close() };
  }
  const shot = async (name, fn) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    const png = path.join(T, `${name}.png`); await fn(png);
    const jpg = path.join(SHOT_DIR, BROWSER === 'chromium' ? '' : BROWSER, `${name}.jpg`);
    fs.mkdirSync(path.dirname(jpg), { recursive: true });
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', "scale='min(1600,iw)':-2", '-q:v', '3', jpg]);
    if (r.status !== 0) fs.copyFileSync(png, jpg.replace(/\.jpg$/, '.png'));
  };

  try {
    await step('views load clean: Episodes, Studio, Audio & Assets (every tab), Queue, Settings', async () => {
      await go('#/', '[data-ep]');
      await go(`#/ep/${EP}`, '[data-beat]'); await page.waitForTimeout(1500);
      await go('#/assets', '[data-sound]');
      for (const t of ['Music', 'SFX', 'Catalogue', 'Missing', 'Plugins']) { await page.click(`[role=tab]:has-text("${t}")`); await page.waitForTimeout(350); }
      await go('#/queue'); await page.waitForTimeout(500);
      await page.click('[data-dock] [aria-label=Settings]'); await page.waitForSelector('[role=dialog][aria-label=Settings]'); await page.waitForTimeout(600);
      await page.keyboard.press('Escape');
      assert.deepStrictEqual(problems, []);
    });

    await step('layers: New Episode drawer, Settings, Candidates open over the dock and close with Esc and the backdrop', async () => {
      await go('#/', '[data-ep]');
      await closeBoth(async () => { await page.click('[data-dock] button:has-text("New")'); await page.waitForSelector('[role=dialog][aria-label="New Episode"]'); }, 'New Episode');
      await closeBoth(async () => { await page.click('[data-dock] [aria-label=Settings]'); await page.waitForSelector('[role=dialog][aria-label=Settings]'); }, 'Settings');
      await closeBoth(async () => { await page.click('button:has-text("Review candidates")'); await page.waitForSelector('[role=dialog]'); }, 'Candidates');
      assert.deepStrictEqual(problems, []);
    });

    await step('Create and start asks first (PAID confirm), cancel sends nothing, confirm sends paid: true (blocked here)', async () => {
      await go('#/', '[data-ep]');
      await page.click('[data-dock] button:has-text("New")'); await page.waitForSelector('[role=dialog][aria-label="New Episode"]');
      await page.click('[role=dialog] button:has-text("Manual idea")');
      await page.fill('[role=dialog] [aria-label=Idea]', 'A paid-guard check');
      const n0 = apiCalls.length;
      await page.click('[role=dialog] button:has-text("Create and start")'); await page.waitForSelector('[role=dialog]:has-text("PAID CONFIRMATION")');
      await page.click('[role=dialog]:has-text("PAID CONFIRMATION") button:has-text("Cancel")'); await page.waitForTimeout(250);
      assert(!apiCalls.slice(n0).some((c) => / \/api\/episodes$/.test(c)), 'nothing posted before the confirm');
      await page.click('[role=dialog] button:has-text("Create and start")'); await page.waitForSelector('[role=dialog]:has-text("PAID CONFIRMATION")');
      const b0 = paidBlocked.length;
      await page.click('[role=dialog] button:has-text("Confirm & Run (PAID)")'); await page.waitForTimeout(500);
      assert(paidBlocked.slice(b0).some((c) => /POST \/api\/episodes$/.test(c)), 'the confirm sends the paid start (aborted by the trap)');
      paidBlocked.splice(b0); // that one was this check's own, deliberately stopped by the trap
      await page.waitForTimeout(300); problems.splice(0, problems.length, ...problems.filter((x) => !/requestfailed: .*\/api\/episodes |\/api\/episodes\)$/.test(x)));
      await page.keyboard.press('Escape'); await page.waitForTimeout(250); if (await dialogs()) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
    });

    await step('PAID confirm: Esc closes only the confirm, cancel sends nothing, confirm sends confirm:true (mocked)', async () => {
      await go('#/', '[data-ep]');
      await page.click('[data-dock] button:has-text("New")'); await page.waitForSelector('[role=dialog][aria-label="New Episode"]');
      await page.click('[role=dialog] :text("Generate Draft")'); await page.waitForSelector('[role=dialog]:has-text("PAID CONFIRMATION")');
      assert.strictEqual(await dialogs(), 2);
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      assert.strictEqual(await dialogs(), 1, 'Esc on the PAID confirm closes only the confirm, the drawer stays');
      await page.click('[role=dialog] :text("Generate Draft")'); await page.waitForSelector('[role=dialog]:has-text("PAID CONFIRMATION")');
      await page.click('[role=dialog]:has-text("PAID CONFIRMATION") button:has-text("Cancel")'); await page.waitForTimeout(300);
      assert.strictEqual(await dialogs(), 1); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      assert.strictEqual(await dialogs(), 0);
      assert(!apiCalls.some((c) => / \/api\/autopilot$/.test(c)), 'nothing posted to /api/autopilot without the confirm');
      // the confirm itself, answered by a mock in the browser (the server never sees it)
      mockAutopilot = [];
      await page.click('button:has-text("Full episode · PAID")'); await page.waitForSelector('[role=dialog]:has-text("PAID CONFIRMATION")');
      assert(await dockHidden(), 'the dock is drawn over the PAID confirm');
      await shot('3-paid-modal', (f) => page.screenshot({ path: f }));
      await page.click('[role=dialog] button:has-text("Confirm & Run (PAID)")'); await page.waitForTimeout(800);
      assert.strictEqual(mockAutopilot.length, 1, 'one POST after the confirm'); assert.strictEqual(mockAutopilot[0].confirm, true); assert.strictEqual(mockAutopilot[0].mode, 'auto');
      mockAutopilot = null;
      assert.strictEqual(J.list().length, 0, 'no job reached the server');
      await page.reload(); await page.waitForTimeout(600);
      problems.splice(0, problems.length, ...problems.filter((p) => !/e2e-mock/.test(p)));
      assert.deepStrictEqual(problems, []);
    });

    await step('the dock never covers the last card buttons (Episodes) or the last sound row (Audio)', async () => {
      await go('#/', '[data-ep]'); await page.evaluate(() => scrollTo(0, 1e6)); await page.waitForTimeout(400);
      const cardBottom = await page.evaluate(() => Math.max(...[...document.querySelectorAll('[data-ep] button')].map((b) => b.getBoundingClientRect().bottom)));
      assert(cardBottom <= (await dockTop()) - 4, `card buttons end at ${cardBottom}, the dock starts at ${await dockTop()}`);
      await go('#/assets', '[data-sound]'); await page.click('[role=tab]:has-text("SFX")'); await page.waitForTimeout(300);
      await page.evaluate(() => scrollTo(0, 1e6)); await page.waitForTimeout(400);
      const rowBottom = await page.evaluate(() => { const r = [...document.querySelectorAll('[data-sound]')].pop(); return r.getBoundingClientRect().bottom; });
      assert(rowBottom <= (await dockTop()) - 4, `the last sound row ends at ${rowBottom}, the dock starts at ${await dockTop()}`);
    });

    await step('studio: Run stage menu opens in the viewport, closes with Esc and an outside click, nothing runs', async () => {
      await go(`#/ep/${EP}`, '[data-beat]');
      const menuBtn = page.locator('header button:has-text("Run stage")');
      await menuBtn.click(); await page.waitForSelector('[role=menu]');
      const r = await page.locator('[role=menu]').boundingBox();
      assert(r.x >= 0 && r.y >= 0 && r.x + r.width <= 1600 && r.y + r.height <= 1000, `menu inside the viewport (${JSON.stringify(r)})`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(200); assert.strictEqual(await page.locator('[role=menu]').count(), 0, 'Esc closes the menu');
      await menuBtn.click(); await page.waitForSelector('[role=menu]'); await page.mouse.click(800, 600); await page.waitForTimeout(200);
      assert.strictEqual(await page.locator('[role=menu]').count(), 0, 'an outside click closes the menu');
      assert.strictEqual(J.list().length, 0);
    });

    await step('studio: beats from the list and the timeline move the active beat and the stage', async () => {
      await go(`#/ep/${EP}`, '[data-beat]'); await page.waitForTimeout(1200);
      const active = () => page.getAttribute('[data-active-beat]', 'data-active-beat').then(Number);
      const time = () => page.getAttribute('[data-stage-time]', 'data-stage-time').then(Number);
      let last = await time();
      for (const k of [5, 12, 20]) {
        await page.click(`[data-beat="${k}"]`); await page.waitForTimeout(350);
        assert.strictEqual(await active(), k, `list row ${k}`);
        const t = await time(); assert(t !== last, `the stage moves for row ${k} (${last} → ${t})`); last = t;
      }
      for (const k of [2, 8]) {
        await page.click(`[data-tl-beat="${k}"]`); await page.waitForTimeout(350);
        assert.strictEqual(await active(), k, `timeline beat ${k}`);
        const t = await time(); assert(t !== last, `the stage moves for timeline beat ${k}`); last = t;
      }
    });

    await step('studio: Scene, Camera, Mood, Action change the beat and re-run the live gate + live canvas', async () => {
      const n0 = apiCalls.length;
      const pick = async (field, name) => {
        const b = page.locator(`[data-field="${field}"] button`, { hasText: new RegExp(`^${name}$`) }).first();
        await b.click(); await page.waitForTimeout(150);
        return b.evaluate((el) => /font-semibold|font-bold|from-cyan/.test(el.className));
      };
      assert(await pick('scene', 'kitchen'), 'scene pill active');
      assert(await pick('cam', 'close'), 'camera active');
      assert(await pick('mood', 'happy'), 'mood pill active');
      assert(await pick('action', 'shrug'), 'action pill active');
      await page.waitForTimeout(1800);
      const after = apiCalls.slice(n0);
      assert(after.some((c) => /\/validate$/.test(c)) && after.some((c) => /\/live$/.test(c)), `validate + live after the edits (${after.join(', ')})`);
      assert(await page.locator('header :text("Unsaved")').count(), 'the draft is marked unsaved');
    });

    await step('studio: catalogue filter and More controls', async () => {
      const f = page.locator('[aria-label="Filter catalogue"]');
      await f.fill('tv'); await page.waitForTimeout(150);
      const scenes = await page.locator('[data-field="scene"] button:not([aria-label])').allInnerTexts();
      assert(scenes.length >= 2 && scenes.every((s) => /tv|kitchen/i.test(s)), `filtered scenes: ${scenes.join(', ')}`);
      await f.fill('zzzz'); await page.waitForTimeout(150);
      assert(await page.locator('[data-field="mood"] :text("no match")').count(), 'no match shown');
      await f.press('Escape'); await page.waitForTimeout(150);
      assert.strictEqual(await f.inputValue(), '', 'Esc clears the filter');
      assert((await page.locator('[data-field="action"] button').count()) > 20, 'all actions back');
      await page.click('button:has-text("More controls")'); await page.waitForTimeout(300);
      assert(await page.locator(':text("MUSIC MOOD")').isVisible(), 'More controls opens');
      await shot('1-studio-more-controls', async (file) => {
        await page.evaluate(() => scrollTo(0, 0)); await page.mouse.move(1590, 10);
        const h = await page.evaluate(() => Math.ceil(document.querySelector('main section').getBoundingClientRect().bottom + 24));
        await page.setViewportSize({ width: 1600, height: h }); await page.waitForTimeout(700);
        await page.screenshot({ path: file }); await page.setViewportSize({ width: 1600, height: 1000 });
      });
    });

    await step('studio: Space in the Spoken Line types a space and does not start playback; Space outside toggles it', async () => {
      const playBtn = page.locator('[aria-label=Play], [aria-label=Pause]').first();
      assert.strictEqual(await playBtn.getAttribute('data-playing'), '0');
      const t0 = await page.getAttribute('[data-stage-time]', 'data-stage-time');
      const ta = page.locator('textarea[aria-label="Spoken line"]');
      const v0 = await ta.inputValue();
      await ta.click(); await page.keyboard.press('End'); await page.keyboard.press('Space'); await page.waitForTimeout(700);
      assert.strictEqual(await ta.inputValue(), v0 + ' ', 'the space is typed');
      assert.strictEqual(await playBtn.getAttribute('data-playing'), '0', 'playback did not start');
      assert.strictEqual(await page.getAttribute('[data-stage-time]', 'data-stage-time'), t0, 'the stage did not move');
      await ta.press('Backspace');
      if (!(await playBtn.isEnabled())) throw new Error('the play button is disabled: the Space shortcut cannot be checked');
      {
        await page.evaluate(() => document.activeElement.blur()); await page.mouse.click(1590, 300);
        await page.keyboard.press('Space'); await page.waitForTimeout(600);
        assert.strictEqual(await playBtn.getAttribute('data-playing'), '1', 'Space outside a field plays');
        await page.keyboard.press('Space'); await page.waitForTimeout(300);
        assert.strictEqual(await playBtn.getAttribute('data-playing'), '0', 'and pauses');
      }
    });

    await step('studio: Live / MP4 source and Off / TT / YT safe zones', async () => {
      const src = page.locator('[role=group][aria-label=Source]'), safe = page.locator('[role=group][aria-label="Safe zones (S)"]');
      await src.locator('button:has-text("MP4")').click(); await page.waitForTimeout(500);
      assert(await page.locator('video').count(), 'MP4 shows the video');
      await src.locator('button:has-text("Live")').click(); await page.waitForTimeout(800);
      assert(await page.locator('iframe[title^=live]').count(), 'Live shows the canvas');
      for (const [l, kind] of [['TT', 'tiktok'], ['YT', 'shorts']]) {
        await safe.locator(`button:has-text("${l}")`).click(); await page.waitForTimeout(150);
        assert(await page.locator(`[data-safe="${kind}"]`).count(), `${l} safe zones drawn`);
      }
      await safe.locator('button:has-text("Off")').click(); await page.waitForTimeout(150);
      assert.strictEqual(await page.locator('[data-safe]').count(), 0, 'Off removes them');
    });

    await step('studio: Shotsheet tab shows the cells and a click selects the beat', async () => {
      await page.click('section button:text-is("Shotsheet")'); await page.waitForSelector('[data-sheet-cell]');
      assert((await page.locator('[data-sheet-cell]').count()) > 10);
      await page.locator('[data-sheet-cell]').nth(14).click(); await page.waitForTimeout(400);
      await shot('2-studio-shotsheet', async (file) => {
        await page.locator('[data-sheet-cell]').first().scrollIntoViewIfNeeded(); await page.evaluate(() => scrollBy(0, -140)); await page.waitForTimeout(400);
        await page.screenshot({ path: file });
      });
      await page.click('section button:text-is("Beats")');
      assert.strictEqual(fs.readFileSync(path.join(EPD, 'episode.json'), 'utf8'), EPISODE_JSON, 'studio edits are never saved without Save');
      assert.deepStrictEqual(problems, []);
    });

    await step('persistence: TikTok posted on a card survives a reload (then put back)', async () => {
      await go('#/', '[data-ep]');
      const tt = () => page.locator(`[data-ep="${EP}"] [aria-label="TT TikTok posted"]`);
      const was = await tt().getAttribute('aria-pressed');
      await tt().click(); await page.waitForTimeout(500);
      await page.reload(); await page.waitForSelector('[data-ep]'); await page.waitForTimeout(400);
      assert.strictEqual(await tt().getAttribute('aria-pressed'), was === 'true' ? 'false' : 'true', 'the toggle is saved');
      await tt().click(); await page.waitForTimeout(500);
      await page.reload(); await page.waitForSelector('[data-ep]'); await page.waitForTimeout(400);
      assert.strictEqual(await tt().getAttribute('aria-pressed'), was, 'and put back');
    });

    await step('persistence: post.txt edited in the QA pack is saved and survives a reload', async () => {
      await go(`#/ep/${EP}`, '[data-beat]');
      const ta = page.locator('textarea[aria-label="post.txt caption and hashtags"]');
      await ta.scrollIntoViewIfNeeded();
      await ta.fill('e2e caption check ✅\n\n#storytime #e2etest');
      await page.locator('section:has(textarea[aria-label="post.txt caption and hashtags"]) button:has-text("Save")').click();
      await page.waitForSelector('[data-post-saved]');
      assert(/^CAPTION: e2e caption check ✅$/m.test(fs.readFileSync(path.join(EPD, 'post.txt'), 'utf8')), 'post.txt on disk');
      await page.reload(); await page.waitForSelector('[data-beat]'); await page.waitForTimeout(600);
      const v = await page.locator('textarea[aria-label="post.txt caption and hashtags"]').inputValue();
      assert(/e2e caption check ✅/.test(v) && /#e2etest/.test(v), `after the reload: ${v}`);
      assert.strictEqual(fs.readFileSync(path.join(EPD, 'episode.json'), 'utf8'), EPISODE_JSON, 'episode.json untouched');
    });

    await step('offline: when the server drops, one clear banner + message (no raw browser error text), the word pill keeps its count, and it recovers', async () => {
      await go(`#/ep/${EP}`, '[data-beat]'); await page.waitForTimeout(800);
      const pill0 = await page.locator('header [title*="counted live"] span').first().textContent();
      const down = (route) => route.abort('internetdisconnected');
      await page.route('**/api/**', down);
      const ta = page.locator('textarea[aria-label="Spoken line"]'); const was = await ta.inputValue();
      await ta.fill(`${was} offline`);
      await page.waitForSelector('[data-offline]', { timeout: 10000 });
      assert(/server offline/i.test(await page.locator('[data-offline]').textContent()), 'offline banner text');
      await page.waitForTimeout(1500);
      const body = await page.evaluate(() => document.body.innerText);
      assert(!/Failed to fetch|Load failed|NetworkError/.test(body), 'no raw browser network error text on screen');
      assert(/Live paused: the studio server is offline/.test(body) || !/Live paused/.test(body), 'live preview explains the pause');
      assert.strictEqual(await page.locator('header [title*="counted live"] span').first().textContent(), pill0, 'the word pill keeps the last count (no 0 words)');
      await page.unroute('**/api/**', down);
      await ta.fill(was);
      await page.waitForSelector('[data-offline]', { state: 'detached', timeout: 10000 });
      problems.splice(0, problems.length, ...problems.filter((x) => !/requestfailed: .*\/api\/|Failed to load resource|internetdisconnected|INTERNET_DISCONNECTED/i.test(x)));
      assert.deepStrictEqual(problems, []);
    });

    await step('a11y: one <main> and one <h1> per view, every control has a name, dialogs hold and return focus, tabs follow arrow keys', async () => {
      const unnamed = () => page.evaluate(() => [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea')].filter((el) => {
        if (el.offsetParent === null) return false;
        const lab = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.labels && el.labels.length) || el.title;
        return !lab && !(el.textContent || '').trim() && !(el.tagName === 'INPUT' && ['checkbox', 'radio'].includes(el.type) && el.closest('label'));
      }).map((el) => el.outerHTML.slice(0, 120)));
      const landmarks = () => page.evaluate(() => ({ main: document.querySelectorAll('main').length, h1: document.querySelectorAll('h1').length }));
      for (const [h, sel] of [['#/', '[data-ep]'], [`#/ep/${EP}`, '[data-beat]'], ['#/assets', '[data-sound]'], ['#/queue', null]]) {
        await go(h, sel); if (h.startsWith('#/ep')) await page.waitForTimeout(800);
        assert.deepStrictEqual(await landmarks(), { main: 1, h1: 1 }, `${h}: one main landmark and one h1`);
        const u = await unnamed(); assert.deepStrictEqual(u, [], `${h}: controls without an accessible name`);
      }
      // dialogs: focus moves in, Tab cannot leave, Esc gives focus back to the opener
      await go('#/', '[data-ep]');
      await page.focus('[data-dock] [aria-label=Settings]'); await page.keyboard.press('Enter');
      await page.waitForSelector('[role=dialog][aria-label=Settings]'); await page.waitForTimeout(250);
      const inside = () => page.evaluate(() => document.querySelector('[role=dialog]').contains(document.activeElement));
      assert(await inside(), 'Settings: focus moves into the dialog');
      for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
      assert(await inside(), 'Settings: Tab stays inside the dialog');
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Settings', 'Esc returns focus to the Settings button');
      // tabs: arrow keys move the selection
      await page.focus('[role=tablist] [role=tab][aria-selected=true]'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(200);
      assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('aria-selected')), 'true', 'ArrowRight selects the next filter tab');
      await page.keyboard.press('Home'); await page.waitForTimeout(150);
      // menus: the first item takes focus, arrows move, Esc returns to the trigger
      await go(`#/ep/${EP}`, '[data-beat]');
      await page.click('header button[aria-label="More"]'); await page.waitForSelector('[role=menu]');
      assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('role')), 'menuitem', 'More: the first item has focus');
      await page.keyboard.press('ArrowDown');
      assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('role')), 'menuitem', 'More: ArrowDown stays on the items');
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      assert.strictEqual(await page.locator('[role=menu]').count(), 0, 'More: Esc closes the menu');
      assert.strictEqual(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'More', 'More: focus goes back to the trigger');
    });

    await step('responsive: Episodes and Studio at 1920×1080, 1440×900, 1100×800 and 1024×768 (no horizontal overflow, nothing past the edge)', async () => {
      for (const [w, h] of [[1920, 1080], [1440, 900], [1100, 800], [1024, 768]]) {
        await page.setViewportSize({ width: w, height: h });
        for (const [hash, sel] of [['#/', '[data-ep]'], [`#/ep/${EP}`, '[data-beat]']]) {
          await go(hash, sel); await page.waitForTimeout(700);
          const bad = await page.evaluate(() => {
            const de = document.documentElement, out = [];
            if (de.scrollWidth > de.clientWidth + 1) out.push(`page scrolls sideways (${de.scrollWidth} > ${de.clientWidth})`);
            // inside a scroll box = reachable, fine; cut off by an overflow:hidden parent = fine for decoration, an error for a control
      const clipped = (el) => { const r = el.getBoundingClientRect(), ctl = el.matches('button, a[href], input, select, textarea, [role=tab], [role=menuitem]'); for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const ox = getComputedStyle(p).overflowX; if (/auto|scroll/.test(ox)) return true; if (/hidden|clip/.test(ox)) { if (!ctl) return true; const q = p.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1) return false; } } return false; };
            for (const el of document.querySelectorAll('main *, header *, [data-ep], [data-ep] *, section, h1, h2, h3, button, a, input, textarea')) {
              const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
              if (r.right > innerWidth + 1 && !clipped(el)) out.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0, 3).join('.') : ''} → ${Math.round(r.right)}px`);
            }
            return [...new Set(out)].slice(0, 8);
          });
          assert.deepStrictEqual(bad, [], `${w}×${h} ${hash}`);
        }
        if (w === 1920) {
          const wide = await page.evaluate(() => document.querySelector('[data-beat]').closest('section').getBoundingClientRect().width);
          assert(wide > 900, `1920: the Studio uses the wide layout (script column ${Math.round(wide)}px)`);
          await shot('7-pc-1920-studio', async (file) => { await page.evaluate(() => scrollTo(0, 0)); await page.mouse.move(1910, 10); await page.waitForTimeout(500); await page.screenshot({ path: file }); });
        }
        if (w === 1100) await shot('4-studio-1100', async (file) => { await page.evaluate(() => scrollTo(0, 0)); await page.mouse.move(1090, 10); await page.waitForTimeout(500); await page.screenshot({ path: file }); });
      }
      await page.setViewportSize({ width: 1600, height: 1000 });
      assert.deepStrictEqual(problems, []);
    });

    await step('responsive phone 390×844 (iPhone 13, touch): no sideways scroll, top bar fits, timeline beats tap, PAID confirm is a sheet, drawers fit', async () => {
      const { ph, pgo, overflow, inView, bad, close: closeCtx } = await mobile('iPhone 13');
      try {
        for (const [hash, sel] of [['#/', '[data-ep]'], [`#/ep/${EP}`, '[data-beat]'], ['#/assets', '[role=tablist]'], ['#/queue', 'main h1']]) {
          await pgo(hash, sel); assert.deepStrictEqual(await overflow(), [], `phone ${hash}`);
        }
        await pgo('#/', '[data-ep]');
        await shot('6-phone-episodes', (f) => ph.screenshot({ path: f }));
        assert.strictEqual(await ph.evaluate(() => scrollY), 0, 'Episodes starts at the top');
        // Studio: the top bar fits, every action is on screen, the page does not jump down on load
        await pgo(`#/ep/${EP}`, '[data-beat]');
        assert.strictEqual(await ph.evaluate(() => scrollY), 0, 'Studio starts at the top (no scrollIntoView jump)');
        for (const s of ['header h1', 'header button[aria-label="More"]']) assert(await inView(s), `phone: ${s} is on screen`);
        const actions = await ph.evaluate(() => [...document.querySelectorAll('header button')].filter((b) => /Save|Rebuild|voice|Run/.test(b.textContent)).map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.trim(), r.left >= -1 && r.right <= innerWidth + 1]; }));
        assert(actions.some(([t]) => /voice/.test(t)) && actions.some(([t]) => /Rebuild/.test(t)), `phone: Rebuild and the voice button exist (${JSON.stringify(actions)})`);
        assert.deepStrictEqual(actions.filter(([, ok]) => !ok), [], 'phone: every top-bar action fits on screen');
        await shot('5-phone-studio', (f) => ph.screenshot({ path: f }));
        // timeline: scrolls sideways inside its own box and a tap on a beat selects it
        const k = await ph.evaluate(() => { const b = [...document.querySelectorAll('[data-tl-beat]')]; return b[Math.min(5, b.length - 1)].getAttribute('data-tl-beat'); });
        await ph.locator(`[data-tl-beat="${k}"]`).scrollIntoViewIfNeeded(); await ph.tap(`[data-tl-beat="${k}"]`); await ph.waitForTimeout(400);
        assert(await ph.evaluate((k) => { const r = document.querySelector(`[data-beat="${k}"]`); return r && /from-violet-500/.test(r.className); }, k), `phone: tapping timeline beat ${k} selects it in the script`);
        // touch sizes: fields are 16px (no iOS zoom), the dock buttons are ≥ 44px
        assert(await ph.evaluate(() => [...document.querySelectorAll('main select, main input:not([type=checkbox]):not([type=range]), main textarea')].every((e) => parseFloat(getComputedStyle(e).fontSize) >= 16)), 'phone: form fields use 16px text');
        assert(await ph.evaluate(() => [...document.querySelectorAll('[data-dock] .dock-btn')].every((b) => { const r = b.getBoundingClientRect(); return r.height >= 43.5 && r.width >= 43.5; })), 'phone: dock targets are ≥ 44px');
        // the PAID confirm is a bottom sheet; Esc and the backdrop close it, and nothing is sent
        const before = paidBlocked.length;
        await ph.evaluate(() => scrollTo(0, 0));
        await ph.click('header button:has-text("voice")'); await ph.waitForSelector('[role=dialog]:has-text("PAID")');
        await ph.waitForFunction(() => document.querySelector('[role=dialog]').getAnimations().length === 0, null, { timeout: 5000 });
        const sheet = await ph.evaluate(() => { const d = document.querySelector('[role=dialog]'), r = d.getBoundingClientRect(), o = d.parentElement.getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom, l: o.left, w: o.right, h: o.bottom }; });
        assert(sheet.left <= sheet.l + 1 && sheet.right >= sheet.w - 1 && Math.abs(sheet.bottom - sheet.h) <= 2, `phone: the PAID confirm is a full-width bottom sheet (${JSON.stringify(sheet)})`);
        // the page behind the sheet is locked: a wheel / swipe over the backdrop does not scroll it
        const y0 = await ph.evaluate(() => scrollY);
        assert.strictEqual(await ph.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden', 'phone: the page is locked while the sheet is open');
        await ph.mouse.move(195, 40); await ph.mouse.wheel(0, 800).catch(() => {}); await ph.waitForTimeout(300);
        assert.strictEqual(await ph.evaluate(() => scrollY), y0, 'phone: the page behind the sheet did not scroll');
        assert.deepStrictEqual(await overflow(), [], 'phone: PAID sheet');
        await ph.keyboard.press('Escape'); await ph.waitForTimeout(300);
        assert.strictEqual(await ph.locator('[role=dialog]').count(), 0, 'phone: Esc closes the PAID sheet');
        assert.notStrictEqual(await ph.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden', 'phone: the page scrolls again after the sheet closes');
        await ph.click('header button:has-text("voice")'); await ph.waitForSelector('[role=dialog]:has-text("PAID")');
        await ph.mouse.click(195, 20); await ph.waitForTimeout(300);
        assert.strictEqual(await ph.locator('[role=dialog]').count(), 0, 'phone: a tap on the backdrop closes the PAID sheet');
        assert.strictEqual(paidBlocked.length, before, 'phone: nothing was sent');
        // drawers: New and Settings fit on the screen
        for (const [btn, name] of [['[data-dock] button:has-text("New")', 'New Episode'], ['[data-dock] [aria-label=Settings]', 'Settings']]) {
          await pgo('#/', '[data-ep]'); await ph.click(btn); await ph.waitForSelector(`[role=dialog][aria-label="${name}"]`);
          await ph.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 5000 });
          const r = await ph.evaluate((n) => { const b = document.querySelector(`[role=dialog][aria-label="${n}"]`).getBoundingClientRect(); return [b.left, b.right, innerWidth]; }, name);
          assert(r[0] >= -1 && r[1] <= r[2] + 1, `phone: ${name} fits (${r})`);
          assert.deepStrictEqual(await overflow(), [], `phone: ${name}`);
          await ph.keyboard.press('Escape'); await ph.waitForTimeout(250);
        }
        assert.deepStrictEqual(bad, []);
      } finally { await closeCtx(); }
    });

    await step('devices: iPhone SE, Pixel 7, iPhone 13 landscape, iPad Mini, iPad Pro 11 landscape: no sideways scroll, top bar fits, the dock covers no card or sound row', async () => {
      const list = [['iPhone SE', 'iPhone SE'], ['Pixel 7', 'Pixel 7'], ['iPhone 13 landscape', 'iPhone 13 landscape'], ['iPad Mini', 'iPad Mini'], ['iPad Pro 11 landscape', 'iPad Pro 11 landscape']];
      for (const [label, dev] of list) {
        const m = await mobile(dev);
        try {
          for (const [hash, sel] of [['#/', '[data-ep]'], [`#/ep/${EP}`, '[data-beat]'], ['#/assets', '[role=tablist]'], ['#/queue', 'main h1']]) {
            await m.pgo(hash, sel); assert.deepStrictEqual(await m.overflow(), [], `${label} ${hash}`);
          }
          await m.pgo(`#/ep/${EP}`, '[data-beat]');
          const acts = await m.topBar();
          assert(acts.length >= 3 && acts.every(([, ok]) => ok), `${label}: every top-bar action on screen (${JSON.stringify(acts)})`);
          await m.pgo('#/', '[data-ep]'); await m.ph.evaluate(() => scrollTo(0, 1e6)); await m.ph.waitForTimeout(400);
          const cardBottom = await m.ph.evaluate(() => Math.max(...[...document.querySelectorAll('[data-ep] button')].map((b) => b.getBoundingClientRect().bottom)));
          assert(cardBottom <= (await m.dockTopM()) - 4, `${label}: card buttons end at ${cardBottom}, the dock starts at ${await m.dockTopM()}`);
          await m.pgo('#/assets', '[data-sound]'); await m.ph.click('[role=tab]:has-text("SFX")'); await m.ph.waitForTimeout(300);
          await m.ph.evaluate(() => scrollTo(0, 1e6)); await m.ph.waitForTimeout(400);
          const rowBottom = await m.ph.evaluate(() => [...document.querySelectorAll('[data-sound]')].pop().getBoundingClientRect().bottom);
          assert(rowBottom <= (await m.dockTopM()) - 4, `${label}: the last sound row ends at ${rowBottom}, the dock starts at ${await m.dockTopM()}`);
          assert.deepStrictEqual(await m.overflow(), [], `${label} assets SFX`);
          if (label === 'iPad Mini') await shot('8-tablet-studio', async (f) => { await m.pgo(`#/ep/${EP}`, '[data-beat]'); await m.ph.screenshot({ path: f }); });
          if (label === 'iPhone 13 landscape') await shot('9-phone-landscape-studio', async (f) => { await m.pgo(`#/ep/${EP}`, '[data-beat]'); await m.ph.screenshot({ path: f }); });
          assert.deepStrictEqual(m.bad, [], label);
        } finally { await m.close(); }
      }
    });

    await step('phone flows (iPhone 13): spoken line edits mark the draft (not saved), More menu fits, Shotsheet tab, QA pack post.txt saved + survives a reload, Candidates and Assets fit', async () => {
      const m = await mobile('iPhone 13', { allow: /\/(validate|live)$|^\/api\/episodes\/[^/]+\/post$|^\/api\/library\/preview$/ });
      const { ph } = m;
      try {
        await m.pgo(`#/ep/${EP}`, '[data-beat]');
        // spoken line: typing marks the draft dirty and enables Save; nothing is saved (episode.json stays as it is)
        const ta = ph.locator('textarea[aria-label="Spoken line"]'); await ta.scrollIntoViewIfNeeded();
        const was = await ta.inputValue();
        assert.strictEqual(parseFloat(await ta.evaluate((e) => getComputedStyle(e).fontSize)), 16, 'spoken line uses 16px text');
        await ta.tap(); await ph.keyboard.type(' e2e');
        assert(await ph.locator('header button:text-is("Save")').isEnabled(), 'Save is enabled after an edit');
        await ta.fill(was); await ph.waitForTimeout(300);
        // More menu stays inside the screen
        await ph.evaluate(() => scrollTo(0, 0)); await ph.tap('header button[aria-label="More"]'); await ph.waitForSelector('[role=menu]');
        const mr = await ph.locator('[role=menu]').boundingBox(), vw = ph.viewportSize();
        assert(mr.x >= 0 && mr.x + mr.width <= vw.width + 1 && mr.y >= 0 && mr.y + mr.height <= vw.height + 1, `More menu inside the screen (${JSON.stringify(mr)})`);
        await ph.keyboard.press('Escape'); await ph.waitForTimeout(200);
        // Shotsheet tab
        await ph.locator('section button:text-is("Shotsheet")').scrollIntoViewIfNeeded(); await ph.tap('section button:text-is("Shotsheet")');
        await ph.waitForSelector('[data-sheet-cell]'); assert.deepStrictEqual(await m.overflow(), [], 'shotsheet');
        await ph.tap('section button:text-is("Script & Beats")').catch(() => {});
        // QA pack: post.txt is 16px, saves and survives a reload (post files are restored at the end of the run)
        const post = ph.locator('textarea[aria-label="post.txt caption and hashtags"]'); await post.scrollIntoViewIfNeeded();
        assert.strictEqual(parseFloat(await post.evaluate((e) => getComputedStyle(e).fontSize)), 16, 'post.txt uses 16px text');
        assert(await post.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), 'post.txt fits the width');
        await post.fill('phone caption check 📱\n\n#storytime #phonetest');
        const saveBtn = ph.locator('section:has(textarea[aria-label="post.txt caption and hashtags"]) button:has-text("Save")');
        const sb = await saveBtn.boundingBox(); assert(sb.height >= 35.5, `post Save is a touch target (${sb.height}px)`);
        await saveBtn.tap(); await ph.waitForSelector('[data-post-saved]');
        await ph.reload(); await ph.waitForSelector('[data-beat]'); await ph.waitForTimeout(600);
        assert(/phone caption check 📱/.test(await ph.locator('textarea[aria-label="post.txt caption and hashtags"]').inputValue()), 'post.txt survives a reload on the phone');
        assert.strictEqual(fs.readFileSync(path.join(EPD, 'episode.json'), 'utf8'), EPISODE_JSON, 'episode.json untouched');
        // Candidates sheet and Assets rows
        await m.pgo('#/', '[data-ep]'); await ph.tap('button:has-text("Review candidates")'); await ph.waitForSelector('[role=dialog]'); await m.settle();
        const cd = await ph.evaluate(() => { const r = document.querySelector('[role=dialog]').getBoundingClientRect(); return [r.left, r.right, r.top, innerWidth]; });
        assert(cd[0] >= -1 && cd[1] <= cd[3] + 1 && cd[2] >= 0, `Candidates fits (${cd})`);
        assert.deepStrictEqual(await m.overflow(), [], 'candidates');
        await shot('10-phone-candidates', (f) => ph.screenshot({ path: f }));
        await ph.keyboard.press('Escape'); await ph.waitForTimeout(250);
        await m.pgo('#/assets', '[data-sound]');
        for (const tab of await ph.locator('[role=tab]').allTextContents()) {
          await ph.locator(`[role=tab]:has-text("${tab.replace(/\s*\(.*$/, '')}")`).first().tap(); await ph.waitForTimeout(250);
          assert.deepStrictEqual(await m.overflow(), [], `assets tab ${tab}`);
        }
        assert.deepStrictEqual(m.bad, []);
      } finally { await m.close(); }
    });

    await step('a running job (mocked in the browser): the dock (pill on PC, Queue badge on the phone) and the Studio top bar fit at 320, 390 and 1920, Queue shows it', async () => {
      const job = { id: 'e2e-running', kind: 'produce', slug: EP, from: 'score', to: 'post', status: 'running', stage: 'render', progress: { done: 42, total: 100 }, log: ['render 42%'], created: Date.now(), started: Date.now() };
      for (const dev of ['iPhone SE', 'iPhone 13', { viewport: { width: 1920, height: 1080 } }]) {
        const label = typeof dev === 'string' ? dev : '1920';
        const m = await mobile(dev, { job });
        try {
          await m.pgo(`#/ep/${EP}`, '[data-beat]');
          if (label === '1920') { await m.ph.waitForSelector('[data-dock] a[href="#/queue"]', { timeout: 8000 }); assert(/Render 42%/.test(await m.ph.locator('[data-dock] a[href="#/queue"]').textContent()), `${label}: the dock pill shows the job`); }
          else { await m.ph.waitForSelector('[data-dock] button[aria-label="Queue: 1 running, 42%"]', { timeout: 8000 }); if (label === 'iPhone 13') assert(await m.ph.isVisible('[data-dock] button[aria-label^="Queue"] >> text=42%'), 'phone: the Queue button shows 42%'); }
          assert(await m.ph.locator('header [aria-label="Stop the job"]').count(), `${label}: the top bar shows the running job`);
          assert.deepStrictEqual(await m.overflow(), [], `${label} studio with a job`);
          const acts = await m.topBar(); assert(acts.every(([, ok]) => ok), `${label}: top bar fits with a job (${JSON.stringify(acts)})`);
          assert(await m.inView('[data-dock]'), `${label}: the dock fits with the job pill`);
          if (label === 'iPhone 13') await shot('11-phone-job-running', (f) => m.ph.screenshot({ path: f }));
          await m.pgo('#/queue', 'main h1'); assert.deepStrictEqual(await m.overflow(), [], `${label} queue with a job`);
          assert.deepStrictEqual(m.bad, [], label);
        } finally { await m.close(); }
      }
      assert.strictEqual(J.list().length, 0, 'no job reached the server');
    });
  } finally {
    browserRef = null; await browser.close(); server.close(); restore();
  }

  const failed = results.filter((r) => !r[0]);
  console.log(`\npaid API attempts from the server: ${paidTried.length} · paid/job requests from the page: ${paidBlocked.length}${paidBlocked.length ? ` (${paidBlocked.join(', ')})` : ''}`);
  if (problems.length) console.log(`console / network problems:\n  ${[...new Set(problems)].join('\n  ')}`);
  const ok = !failed.length && !paidTried.length && !paidBlocked.length && !problems.length;
  console.log(ok ? `all good: ${results.length} UI checks` : `${failed.length} of ${results.length} UI checks failed`);
  process.exit(stopping || (ok ? 0 : 1));
})().catch((e) => { console.error(e); restore(); process.exit(stopping || 1); });
