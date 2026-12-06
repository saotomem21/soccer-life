import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('../qa/', import.meta.url);
const port = Number(process.env.QA_PORT || 4184);
const base = `http://127.0.0.1:${port}`;
const reports = [], errors = [];
await mkdir(output, { recursive: true });
await Promise.all([
  rm(new URL('browser-report.json', output), { force: true }),
  ...['mobile-setup','mobile-reels','mobile-offers','mobile-result-screen','mobile-result-card','university-pro-result','university-pro-card','jfl-amateur','jfl-first-pro-result','jfl-first-pro-card','first-pro-result','first-pro-card','mobile-320','desktop-setup']
    .map(name => rm(new URL(`${name}.png`, output), { force: true })),
]);
const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Local QA server did not start')), 10000);
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`QA server exited: ${code}`)));
    server.stderr.on('data', data => { clearTimeout(timer); reject(new Error(String(data))); });
    server.stdout.once('data', () => { clearTimeout(timer); resolve(); });
  });
  browser = await chromium.launch({ channel: process.env.QA_BROWSER || 'chrome', headless: true });
  const state = page => page.evaluate(() => JSON.parse(localStorage.getItem('soccer-life:v1')));
  const shot = (page, name, options = {}) => page.screenshot({ ...options, path: new URL(`${name}.png`, output).pathname, fullPage: true });
  const visible = (page, selector) => page.locator(selector).first().waitFor({ state: 'visible' });
  const noOverflow = async page => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'Page must fit the viewport');
  async function newGame(seed, position, name, options = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce', ...options });
    await context.addInitScript(() => {
      window.__qaScenes = [];
      window.__qaAudio = [];
      const Native = window.AudioContext;
      if (Native) window.AudioContext = class extends Native {
        constructor(...args) { super(...args); window.__qaAudio.push(this); }
      };
      document.addEventListener('DOMContentLoaded', () => {
        const target = document.querySelector('#announcement');
        const observer = new MutationObserver(() => {
          if (target && !target.hidden) window.__qaScenes.push(target.innerText);
        });
        if (target) observer.observe(target, { attributes: true, childList: true, subtree: true });
      });
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(`${name}: ${error.message}`));
    page.on('console', message => { if (message.type() === 'error') errors.push(`${name}: ${message.text()}`); });
    await page.goto(`${base}/?seed=${seed}`);
    await visible(page, '#start-button');
    await page.locator('#player-name').fill(name);
    await page.locator(`[data-position="${position}"]`).click();
    await noOverflow(page);
    if (name === '青空 ハル') await shot(page, 'mobile-setup');
    await page.locator('#start-button').click();
    await visible(page, '#spin-button');
    return { page, context };
  }
  async function spin(page) {
    const before = await state(page);
    assert.equal(before.phase, 'playing');
    await page.waitForFunction(() => !document.querySelector('#spin-button')?.disabled && !!document.querySelector('#spin-button'));
    await page.locator('#spin-button').click();
    await page.waitForFunction(age => {
      const s = JSON.parse(localStorage.getItem('soccer-life:v1'));
      if (s?.age !== age) return false;
      if (s.phase === 'playing') return !!document.querySelector('#spin-button:not(:disabled)');
      if (s.phase === 'tournament') return !!document.querySelector('#tournament-next');
      if (s.phase === 'decision') return !!document.querySelector('[data-offer]');
      return false;
    }, before.age + 1);
  }
  async function untilDecision(page, age, school = 'best') {
    for (let guard = 0; guard < 70; guard++) {
      const s = await state(page);
      if (s.phase === 'decision' && s.age === age) { await visible(page, '[data-offer]'); return s; }
      if (s.phase === 'playing') await spin(page);
      else if (s.phase === 'tournament') {
        await visible(page, '#tournament-next');
        await noOverflow(page);
        await page.locator('#tournament-next').click();
      } else if (s.phase === 'decision' && s.age === 15) {
        const id = school === 'local' ? 'local' : ['youth', 'elite', 'local'].find(id => s.offers.some(o => o.id === id));
        assert.ok(s.offers.find(o => o.id === 'local'));
        assert.ok(s.offers.every(o => o.outlook));
        await page.locator(`[data-offer="${id}"]`).click(); await page.locator('#offer-confirm').click();
      } else throw new Error(`Unexpected phase at ${s.age}: ${s.phase}`);
    }
    throw new Error(`Did not reach decision at age ${age}`);
  }
  async function exportPNG(page, file) {
    const wait = page.waitForEvent('download');
    await page.locator('#save-png').click();
    const download = await wait;
    const path = new URL(file, output).pathname;
    await download.saveAs(path);
    const png = await readFile(path);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), 1080);
    assert.ok(png.readUInt32BE(20) >= 1550);
    assert.ok(png.length > 30000);
    await page.waitForFunction(() => {
      const image = document.querySelector('#png-fallback img');
      return image?.complete && image.naturalWidth === 1080;
    });
    return { file, width: png.readUInt32BE(16), height: png.readUInt32BE(20), bytes: png.length };
  }
  async function finishAutomatic(page, expectedCategory = null) {
    await page.locator('[data-offer="pro"]').click(); await page.locator('#offer-confirm').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('soccer-life:v1'))?.phase === 'contract');
    const contract = await state(page);
    assert.equal(contract.phase, 'contract');
    if (expectedCategory) assert.equal(contract.firstPro.category, expectedCategory);
    await visible(page, '#result-card');
    const s = await state(page);
    assert.equal(s.phase, 'done');
    assert.ok(s.firstPro);
    assert.ok(s.seasons.some(y => y.contract === 'pro'));
    const scenes = await page.evaluate(() => window.__qaScenes);
    assert.ok(scenes.some(text => text.includes('プロサッカー選手に。')), 'First pro must reveal the jackpot');
    await noOverflow(page);
    return s;
  }

  // A complete mobile play-through, including an interrupted/reloaded career.
  {
    const { page, context } = await newGame(3, 'MF', '青空 ハル');
    await page.locator('#sound-button').click();
    assert.equal(await page.locator('#sound-button').getAttribute('aria-pressed'), 'true');
    await spin(page); await spin(page); await spin(page);
    await shot(page, 'mobile-reels');
    assert.equal(await page.locator('.reel').count(), 8);
    const audioStates = await page.evaluate(() => window.__qaAudio.map(context => context.state));
    assert.ok(audioStates.length && audioStates.every(value => ['running', 'suspended'].includes(value)));
    const checkpoint = await state(page);
    await page.reload();
    await page.locator('#resume-button').click();
    assert.deepEqual(await state(page), checkpoint, 'Reload must preserve the exact draw and progress');
    await untilDecision(page, 18, 'local');
    await shot(page, 'mobile-offers');
    await page.locator('[data-offer="retire"]').click(); await page.locator('#offer-confirm').click();
    await visible(page, '#result-card');
    const s = await state(page);
    assert.equal(s.age, 18); assert.equal(s.seasons.length, 12); assert.equal(s.tournaments.length, 3);
    assert.equal(s.firstPro, null);
    const body = await page.locator('#app').innerText();
    assert.doesNotMatch(body, /aptitudes|ceiling|素質|伸びやすさ/);
    await noOverflow(page);
    await shot(page, 'mobile-result-screen');
    const png = await exportPNG(page, 'mobile-result-card.png');
    await page.setViewportSize({ width: 320, height: 740 });
    await noOverflow(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const share = await page.locator('#share-x').getAttribute('href');
    const shareText = new URL(share).searchParams.get('text');
    assert.ok(shareText.includes('青空 ハル') && shareText.includes('同世代') && shareText.includes('#サッカー人生スロット'));
    await context.route('https://twitter.com/intent/tweet**', route => route.fulfill({ contentType: 'text/html', body: '<title>Intent verified</title>' }));
    const popupWait = page.waitForEvent('popup');
    await page.locator('#share-x').click();
    const popup = await popupWait;
    await popup.waitForLoadState();
    assert.equal(new URL(popup.url()).searchParams.get('text'), shareText);
    await popup.close();
    reports.push({ route: '通常18歳引退・再読み込み・PNG保存・X投稿画面', seed: 3, seasons: s.seasons.length, png, audioStates });
    await context.close();
    console.log('PASS: mobile full career, resume, PNG, X intent, Web Audio');
  }
  {
    const { page, context } = await newGame(775, 'MF', '大学から再挑戦');
    await untilDecision(page, 18);
    assert.equal((await state(page)).route, 'local');
    await page.locator('[data-offer="university"]').click(); await page.locator('#offer-confirm').click();
    await untilDecision(page, 22);
    const before = await state(page);
    assert.equal(before.route, 'university');
    assert.equal(before.seasons.filter(s => s.route === 'university').length, 4);
    assert.equal(before.offers.find(offer => offer.id === 'pro')?.category, 'J3');
    assert.equal(before.offers.find(offer => offer.id === 'pro')?.name, '奈良クラブ');
    const s = await finishAutomatic(page, 'J3');
    assert.equal(s.firstPro.from, 'university'); assert.equal(s.firstPro.age, 22);
    assert.equal(s.firstPro.name, '奈良クラブ'); assert.equal(s.age, 39);
    await shot(page, 'university-pro-result');
    const png = await exportPNG(page, 'university-pro-card.png');
    reports.push({ route: '大学4年→22歳で初プロ→自動引退', seed: 775, firstPro: s.firstPro, retirement: s.age, png });
    await context.close();
    console.log('PASS: university second chance and automatic professional career');
  }
  {
    const { page, context } = await newGame(2345, 'DF', 'JFL初プロ契約');
    await untilDecision(page, 18);
    const at18 = await state(page);
    assert.equal(at18.route, 'elite');
    await page.locator('[data-offer="university"]').click(); await page.locator('#offer-confirm').click();
    await untilDecision(page, 22);
    const at22 = await state(page);
    assert.equal(at22.route, 'university');
    assert.equal(at22.offers.find(offer => offer.id === 'pro')?.category, 'JFL');
    assert.equal(at22.offers.find(offer => offer.id === 'pro')?.name, 'いわてグルージャ盛岡');
    const s = await finishAutomatic(page, 'JFL');
    assert.equal(s.firstPro.from, 'university');
    assert.equal(s.firstPro.age, 22);
    assert.equal(s.firstPro.name, 'いわてグルージャ盛岡');
    assert.equal(s.age, 31);
    await shot(page, 'jfl-first-pro-result');
    const png = await exportPNG(page, 'jfl-first-pro-card.png');
    reports.push({ route: '強豪校→大学→JFLで22歳初プロ→31歳引退', seed: 2345, firstPro: s.firstPro, retirement: s.age, png });
    await context.close();
    console.log('PASS: JFL first professional contract, reveal, automatic career and PNG');
  }
  {
    const { page, context } = await newGame(2, 'DF', '全国への挑戦');
    await untilDecision(page, 18);
    await page.locator('[data-offer="university"]').click(); await page.locator('#offer-confirm').click();
    await untilDecision(page, 22);
    await page.locator('[data-offer="jfl"]').click(); await page.locator('#offer-confirm').click();
    const joined = await state(page);
    assert.equal(joined.contract, 'amateur'); assert.equal(joined.firstPro, null); assert.equal(joined.phase, 'playing');
    await spin(page); await shot(page, 'jfl-amateur');
    await untilDecision(page, 24);
    assert.equal((await state(page)).firstPro, null);
    await page.locator('[data-offer="retire"]').click(); await page.locator('#offer-confirm').click();
    await visible(page, '#result-card');
    const s = await state(page);
    assert.equal(s.seasons.filter(y => y.category === 'JFL').length, 2);
    assert.equal(s.route, 'jfl');
    assert.equal(await page.locator('#result-card .stage').innerText(), 'JFL');
    await noOverflow(page);
    reports.push({ route: 'JFLアマチュア加入→2年継続→再オファー→引退', seed: 2, retirement: s.age, firstPro: s.firstPro });
    await context.close();
    console.log('PASS: JFL amateur remains manually playable and receives another review');
  }
  {
    const { page, context } = await newGame(923, 'DF', '最初の契約');
    await untilDecision(page, 18);
    const s = await finishAutomatic(page);
    assert.equal(s.firstPro.age, 18);
    const pro = s.seasons.filter(y => y.contract === 'pro');
    const events = pro.flatMap(y => y.events);
    assert.ok(events.some(e => e.kind === 'transfer' || e.kind === 'promotion' || e.kind === 'relegation'));
    await shot(page, 'first-pro-result');
    await exportPNG(page, 'first-pro-card.png');
    reports.push({ route: '18歳初プロ→昇降格・移籍→自動引退', seed: 923, retirement: s.age, proSeasons: pro.length, events: events.map(e => e.kind) });
    await context.close();
    console.log('PASS: first pro jackpot, league moves, transfers, automatic retirement');
  }
  {
    const { page, context } = await newGame(19, 'FW', '小さな画面', { viewport: { width: 320, height: 740 }, reducedMotion: 'no-preference' });
    const t = Date.now(); await spin(page);
    const elapsed = Date.now() - t;
    assert.ok(elapsed >= 650, 'Normal reel sequence should have visible staggered stops');
    await noOverflow(page); await shot(page, 'mobile-320');
    reports.push({ route: '320px幅・通常速度リール', viewport: '320×740', spinMilliseconds: elapsed });
    await context.close();
  }
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage(); await page.goto(base);
    await visible(page, '#start-button'); await noOverflow(page); await shot(page, 'desktop-setup', { animations: 'disabled' });
    await page.locator('#about-button').click(); await visible(page, '#about-dialog[open]');
    await page.locator('#close-about').click();
    reports.push({ route: 'デスクトップ・遊び方ダイアログ', viewport: '1440×1000' });
    await context.close();
  }
  assert.deepEqual(errors, [], 'No browser console or runtime errors');
  await writeFile(new URL('browser-report.json', output), JSON.stringify({ browser: await browser.version(), reports, errors }, null, 2) + '\n');
  console.log(`PASS: ${reports.length} browser scenarios, no runtime errors. Artifacts in qa/.`);
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
