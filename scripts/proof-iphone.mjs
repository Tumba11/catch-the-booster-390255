#!/usr/bin/env node
/**
 * Chopsticks visual proof: iPhone 15 Pro screenshots and play checks.
 *
 * Usage:
 *   node scripts/proof-iphone.mjs --out artifacts/before
 *   node scripts/proof-iphone.mjs --out artifacts/after --verify --fps
 *
 * Serves the repo over localhost, emulates an iPhone 15 Pro, and captures:
 * title, build, liftoff, ascent, staging, landing approach, and the catch.
 */
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const outDir = path.resolve(ROOT, argValue('--out') || 'artifacts/proof');
const doVerify = args.includes('--verify');
const doFps = args.includes('--fps');
const port = Number(argValue('--port') || 4173);

function argValue(flag) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.ico': 'image/x-icon',
};

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT)) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

function iphone() {
  const base = devices['iPhone 15 Pro'] || {
    viewport: { width: 393, height: 852 },
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  };
  return {
    ...base,
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  };
}

async function waitFor(page, fn, timeout = 25000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const ok = await page.evaluate(fn);
    if (ok) return;
    await page.waitForTimeout(80);
  }
  throw new Error('Timed out waiting for ' + label);
}

async function assertTitleArmsOnTower(page) {
  return page.evaluate(() => {
    const gfx = window.ChopsticksGfx;
    const lay = gfx && gfx.padLayout && gfx.padLayout();
    const arms = gfx && gfx.padArmState && gfx.padArmState();
    if (!lay || !arms) return { ok: false, reason: 'missing pad arm state' };
    if (arms.minX < arms.towerLeft - 0.5) {
      return { ok: false, reason: 'arm geometry starts left of the tower', arms };
    }
    if (arms.leftJaw < arms.towerRight || arms.rightJaw < arms.rocketX) {
      return { ok: false, reason: 'arms do not reach the booster on the mount', arms };
    }
    const cv = document.querySelector('#game');
    const dpr = cv.width / Math.max(1, cv.clientWidth);
    const ctx = cv.getContext('2d');
    const x1 = Math.max(1, Math.floor((arms.towerLeft - 2) * dpr));
    const y0 = Math.max(0, Math.floor((arms.ay - 16 * lay.sc) * dpr));
    const y1 = Math.min(cv.height, Math.ceil((arms.ay + 16 * lay.sc) * dpr));
    const img = ctx.getImageData(0, y0, x1, Math.max(1, y1 - y0));
    const lums = [];
    for (let i = 0; i < img.data.length; i += 4) {
      const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
      lums.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
    }
    const sorted = lums.slice().sort((a, b) => a - b);
    const sky = sorted[Math.floor(sorted.length * 0.5)] || 0;
    let bright = 0;
    for (let i = 0; i < lums.length; i++) {
      if (lums[i] > sky + 36) bright++;
    }
    if (bright > 24) return { ok: false, reason: 'arm pixels found left of the tower', bright, sky, arms };
    return { ok: true, bright, arms };
  });
}

async function assertResultCardComplete(page) {
  return page.evaluate(() => {
    const card = document.querySelector('#result-card');
    if (!card) return { ok: false, reason: 'missing result card' };
    const cardBox = card.getBoundingClientRect();
    const ship = [...card.querySelectorAll('.rc-crew')].find((el) => /Ship:/.test(el.textContent || ''));
    const foot = card.querySelector('.rc-foot');
    if (!ship) return { ok: false, reason: 'missing ship line' };
    const shipBox = ship.getBoundingClientRect();
    const footBox = foot ? foot.getBoundingClientRect() : null;
    const clipped = card.scrollHeight > card.clientHeight + 2;
    const shipInside = shipBox.top >= cardBox.top - 1 && shipBox.bottom <= cardBox.bottom + 1;
    const footInside = !footBox || (footBox.top >= cardBox.top - 1 && footBox.bottom <= cardBox.bottom + 1);
    if (clipped || !shipInside || !footInside) {
      return {
        ok: false,
        reason: 'result card clips its content',
        clipped,
        shipInside,
        footInside,
        card: { top: cardBox.top, bottom: cardBox.bottom, scrollHeight: card.scrollHeight, clientHeight: card.clientHeight },
        ship: { top: shipBox.top, bottom: shipBox.bottom, text: ship.textContent },
      };
    }
    return { ok: true, ship: ship.textContent };
  });
}

async function shot(page, name) {
  const file = path.join(outDir, name + '.png');
  await page.screenshot({ path: file, type: 'png' });
  return file;
}

async function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

async function captureMoments(browser) {
  const context = await browser.newContext(iphone());
  const page = await context.newPage();
  const errors = await collectErrors(page);
  const base = `http://127.0.0.1:${port}`;

  await page.goto(base + '/index.html?demo=1&start=title&touch=1&seed=1337', { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await shot(page, '01-title');
  const titleArms = await assertTitleArmsOnTower(page);
  if (!titleArms.ok) throw new Error('Title arms drawn on the outer side of the tower: ' + titleArms.reason);

  await page.goto(base + '/index.html?demo=1&start=build&touch=1&seed=1337', { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await shot(page, '02-build');

  await page.goto(base + '/index.html?demo=1&start=launch&touch=1&seed=1337', { waitUntil: 'networkidle' });
  await waitFor(page, () => window.__game && window.__game.S.scene === 'ascent' && window.__game.S.asc && window.__game.S.asc.countdown <= 0 && window.__game.S.asc.st.h < 20, 12000, 'liftoff');
  await page.waitForTimeout(60);
  await shot(page, '03-liftoff');
  const liftoffFrame = await page.evaluate(() => {
    const v = window.__game.S.asc && window.__game.S.asc.view;
    if (!v) return { ok: false, reason: 'missing ascent view' };
    const nose = v.ry - 125 * v.sc;
    return { ok: nose >= 188, nose, reason: nose >= 188 ? '' : 'rocket nose overlaps the climbing banner' };
  });
  if (!liftoffFrame.ok) throw new Error(liftoffFrame.reason + ': ' + JSON.stringify(liftoffFrame));

  await waitFor(page, () => window.__game.S.asc && window.__game.S.asc.st && window.__game.S.asc.st.h > 8000, 20000, 'ascent altitude');
  await shot(page, '04-ascent');

  await waitFor(
    page,
    () => {
      const g = window.__game;
      if (!g || !g.S.asc) return false;
      if (g.S.asc.staged) return true;
      const res = g.P.reserveFrac(g.S.asc.st);
      return g.stageState(g.S.asc, res) === 'window' || g.S.asc.promptShown;
    },
    25000,
    'staging window'
  );
  await page.waitForTimeout(120);
  await shot(page, '05-staging');

  await waitFor(page, () => window.__game.S.scene === 'landing' && window.__game.S.land, 25000, 'landing');
  await waitFor(page, () => window.__game.S.land && window.__game.S.land.y < 280 && window.__game.S.land.y > 90, 25000, 'landing approach');
  await shot(page, '06-landing-approach');

  await waitFor(page, () => window.__game.S.land && window.__game.S.land.caught && window.__game.S.land.armClose > 0.95, 25000, 'catch');
  await page.waitForTimeout(280);
  await shot(page, '07-catch');

  const state = await page.evaluate(() => ({
    caught: !!(window.__game.S.land && window.__game.S.land.caught),
    scene: window.__game.S.scene,
    screen: window.__game.S.screen,
  }));

  await context.close();
  return { errors, state };
}

async function verifyDemo(browser) {
  const context = await browser.newContext(iphone());
  const page = await context.newPage();
  const errors = await collectErrors(page);
  await page.goto(`http://127.0.0.1:${port}/index.html?demo=1&touch=1&seed=1337`, { waitUntil: 'networkidle' });
  await waitFor(page, () => window.__game && window.__game.S.land && window.__game.S.land.caught, 90000, 'demo catch');
  await waitFor(page, () => window.__game.S.screen === 'result' || window.__game.S.scene === 'reentry', 20000, 'demo after catch');
  const demo = await page.evaluate(() => ({
    caught: !!(window.__game.S.land && window.__game.S.land.caught),
    scene: window.__game.S.scene,
    screen: window.__game.S.screen,
  }));
  await context.close();
  return { errors, demo };
}

async function verifyPlaythrough(browser) {
  const context = await browser.newContext(iphone());
  const page = await context.newPage();
  const errors = await collectErrors(page);
  await page.addInitScript(() => {
    try { localStorage.setItem('chop-tut', '1'); } catch (e) {}
  });
  await page.goto(`http://127.0.0.1:${port}/index.html?touch=1&seed=42`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'START MISSION' }).click();
  await page.waitForTimeout(250);
  await page.locator('#mission-cards .card').first().click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: /ASSEMBLE LAUNCH TEAM/ }).click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: /WEATHER BRIEFING/ }).click();
  await page.waitForTimeout(250);
  const go = page.getByRole('button', { name: 'GO FOR LAUNCH' });
  if (await go.isEnabled()) await go.click();
  else await page.getByRole('button', { name: 'RISK IT' }).click();

  await waitFor(page, () => window.__game && window.__game.S.scene === 'ascent', 8000, 'playthrough ascent');
  await waitFor(
    page,
    () => {
      const g = window.__game;
      if (!g || !g.S.asc || g.S.asc.staged || g.S.asc.failed) return !!(g.S.asc && (g.S.asc.staged || g.S.asc.failed));
      const res = g.P.reserveFrac(g.S.asc.st);
      return g.stageState(g.S.asc, res) === 'window';
    },
    40000,
    'playthrough stage window'
  );
  const failedAscent = await page.evaluate(() => !!(window.__game.S.asc && window.__game.S.asc.failed));
  if (!failedAscent) {
    await page.evaluate(() => window.__game.stage(false));
  }
  await waitFor(page, () => window.__game.S.screen === 'result' || window.__game.S.scene === 'landing' || window.__game.S.scene === 'boostback', 20000, 'playthrough after stage');

  const landed = await page.evaluate(() => window.__game.S.scene === 'landing');
  if (landed) {
    await page.evaluate(() => { window.__game.S.auto = true; });
    await waitFor(page, () => window.__game.S.screen === 'result' || (window.__game.S.land && window.__game.S.land.done), 40000, 'playthrough landing done');
  }
  await waitFor(page, () => window.__game.S.screen === 'result', 25000, 'playthrough result');
  await page.waitForTimeout(450);
  await page.evaluate(() => { const s = document.querySelector('#s-result'); if (s) s.scrollTop = 0; });
  await shot(page, '08-result');
  const cardCheck = await assertResultCardComplete(page);
  if (!cardCheck.ok) throw new Error(cardCheck.reason + ': ' + JSON.stringify(cardCheck));
  const result = await page.evaluate(() => ({
    screen: window.__game.S.screen,
    kind: window.__game.S.result && window.__game.S.result.kind,
    score: window.__game.S.result && window.__game.S.result.score,
  }));
  result.card = cardCheck;
  await context.close();
  return { errors, result };
}

async function measureFps(browser) {
  const context = await browser.newContext(iphone());
  const page = await context.newPage();
  const errors = await collectErrors(page);
  await page.goto(`http://127.0.0.1:${port}/index.html?demo=1&start=launch&touch=1&seed=1337`, { waitUntil: 'networkidle' });
  await waitFor(page, () => window.__game && window.__game.S.scene === 'ascent' && window.__game.S.asc && window.__game.S.asc.countdown <= 0, 12000, 'fps liftoff');
  const ascent = await page.evaluate(() => new Promise((resolve) => {
    let frames = 0;
    const t0 = performance.now();
    function loop(now) {
      frames++;
      if (now - t0 >= 2500) resolve({ frames, ms: now - t0, fps: frames / ((now - t0) / 1000), scene: window.__game.S.scene });
      else requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }));
  await waitFor(page, () => window.__game.S.scene === 'landing' && window.__game.S.land, 30000, 'fps landing');
  const landing = await page.evaluate(() => new Promise((resolve) => {
    let frames = 0;
    const t0 = performance.now();
    function loop(now) {
      frames++;
      if (now - t0 >= 2500) resolve({ frames, ms: now - t0, fps: frames / ((now - t0) / 1000), scene: window.__game.S.scene });
      else requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }));
  await context.close();
  return { errors, ascent, landing };
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-dev-shm-usage'],
  });
  const report = { outDir, shots: [], errors: [], verify: null, fps: null };
  try {
    const moments = await captureMoments(browser);
    report.errors.push(...moments.errors);
    report.moments = moments.state;
    report.titleArms = 'checked';
    report.shots = fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort();

    if (doVerify) {
      const demo = await verifyDemo(browser);
      const play = await verifyPlaythrough(browser);
      report.errors.push(...demo.errors, ...play.errors);
      report.verify = { demo: demo.demo, playthrough: play.result };
    }
    if (doFps) {
      const fps = await measureFps(browser);
      report.errors.push(...fps.errors);
      report.fps = { ascent: fps.ascent, landing: fps.landing };
    }
  } finally {
    await browser.close();
    server.close();
  }

  const uniqueErrors = [...new Set(report.errors.filter(Boolean))];
  report.errors = uniqueErrors;
  const reportPath = path.join(outDir, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (uniqueErrors.length) {
    console.error('Console errors found');
    process.exitCode = 1;
  }
  if (doVerify && !(report.verify && report.verify.demo && report.verify.demo.caught)) {
    console.error('Demo did not catch');
    process.exitCode = 1;
  }
  if (doVerify && !(report.verify && report.verify.playthrough && report.verify.playthrough.screen === 'result')) {
    console.error('Playthrough did not reach a result');
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
