import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';

const dir = new URL('../video/', import.meta.url).pathname;
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dir + f]).toString());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.VIDEO_PORT) || 8096;
const only = (process.env.RECORD_SCENES || 's1,s2,s3,s4,s5,s6')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const srv = await serve(PORT);
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--hide-scrollbars', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const base = `http://127.0.0.1:${PORT}/`;
await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.getElementById('hvi-number')?.textContent === '3', { timeout: 15000 });
await page.evaluate(() => {
  document.body.classList.add('demo');
  localStorage.setItem('heathaven-mute', '1');
});
await page.click('#mute-btn').catch(() => {});
await sleep(400);
await page.evaluate(() => {
  const q = document.getElementById('q');
  q.blur();
  q.setSelectionRange(0, 0);
  window.getSelection()?.removeAllRanges();
  window.scrollTo(0, 0);
});
await sleep(400);

async function clearSearch() {
  await page.evaluate(() => {
    const q = document.getElementById('q');
    const suggest = document.getElementById('suggest');
    q.blur();
    q.value = '';
    q.setSelectionRange(0, 0);
    if (suggest) {
      suggest.hidden = true;
      suggest.replaceChildren();
    }
    q.setAttribute('aria-expanded', 'false');
    window.getSelection()?.removeAllRanges();
  });
}

async function blurSearch() {
  await page.evaluate(() => {
    const q = document.getElementById('q');
    const suggest = document.getElementById('suggest');
    if (suggest) suggest.hidden = true;
    q.setSelectionRange(0, 0);
    q.blur();
    window.getSelection()?.removeAllRanges();
  });
}

async function typeSearch(text) {
  await clearSearch();
  await sleep(180);
  const el = await page.$('#q');
  const box = await el.boundingBox();
  await page.mouse.click(box.x + 20, box.y + box.height / 2);
  await page.evaluate(() => {
    const q = document.getElementById('q');
    q.focus();
    q.setSelectionRange(0, 0);
    window.getSelection()?.removeAllRanges();
  });
  await page.type('#q', text, { delay: 80 });
}

async function submitSearch(expectedTitle) {
  await page.keyboard.press('Enter');
  await blurSearch();
  if (expectedTitle) {
    await page.waitForFunction((title) => document.getElementById('place-title')?.textContent === title, { timeout: 8000 }, expectedTitle);
  }
  await blurSearch();
}

const scenes = {
  async s1() {
    await page.evaluate(() => window.scrollTo(0, 0));
    await sleep(4000);
    await page.evaluate(() => document.querySelector('.metrics')?.scrollIntoView({ behavior: 'smooth', block: 'end' }));
    await sleep(4000);
  },
  async s2() {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await sleep(5000);
    await page.evaluate(() => document.querySelector('.score-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    await sleep(6000);
    await page.evaluate(() => document.querySelector('.metrics')?.scrollIntoView({ behavior: 'smooth', block: 'end' }));
  },
  async s3() {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await sleep(500);
    await typeSearch('Corona');
    await sleep(350);
    await submitSearch('Corona');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    // Hold the full Corona hero, including the ZIP-vs-neighborhood note, with the header on screen.
  },
  async s4() {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await blurSearch();
    await sleep(800);
    await typeSearch('11373');
    await sleep(250);
    await submitSearch('Elmhurst');
    await sleep(1500);
    await page.evaluate(() => document.getElementById('places')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    await sleep(3500);
    await page.click('button[data-filter="recreation"]');
    await sleep(3500);
    await page.click('button[data-filter="all"]');
  },
  async s5() {
    await page.evaluate(() => document.getElementById('plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    await sleep(1200);
    for (const id of ['age65', 'noAC', 'livesAlone']) {
      const on = await page.$eval(`input[value="${id}"]`, (e) => e.checked);
      if (!on) await page.click(`input[value="${id}"]`);
      await sleep(900);
    }
    await page.waitForFunction(() => document.getElementById('plan-title')?.textContent === 'Highest care');
    await sleep(1500);
    await page.evaluate(() => document.getElementById('buddy-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    await sleep(800);
    await page.evaluate(() => {
      const input = document.getElementById('buddy-input');
      input.value = '';
      input.setSelectionRange(0, 0);
    });
    const buddy = await page.$('#buddy-input');
    const box = await buddy.boundingBox();
    await page.mouse.click(box.x + 16, box.y + box.height / 2);
    await page.type('#buddy-input', 'Rosa', { delay: 100 });
    await page.evaluate(() => {
      const input = document.getElementById('buddy-input');
      input.setSelectionRange(0, 0);
      input.blur();
      window.getSelection()?.removeAllRanges();
    });
  },
  async s6() {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await sleep(4000);
    await page.evaluate(() => document.querySelector('.map-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  },
};

// If we are only recapturing later scenes, walk the skipped ones off-camera first
// so page state matches a full run.
const order = ['s1', 's2', 's3', 's4', 's5', 's6'];
for (const id of order) {
  if (only.includes(id)) continue;
  if (order.indexOf(id) > Math.max(...only.map((s) => order.indexOf(s)))) break;
  console.log('setup (off-camera)', id);
  await scenes[id]();
}

for (const id of order) {
  if (!only.includes(id)) continue;
  const len = dur(`${id}.mp3`) + 1.2;
  const rec = await page.screencast({ path: `${dir}${id}.webm` });
  const t0 = Date.now();
  await scenes[id]();
  const left = len * 1000 - (Date.now() - t0);
  if (left > 0) await sleep(left);
  await rec.stop();
  console.log(id, 'recorded', len.toFixed(2), 's');
}

await browser.close();
srv.close();
if (process.env.SKIP_ASSEMBLE !== '1') {
  execFileSync('bash', [new URL('./assemble-video.sh', import.meta.url).pathname], { stdio: 'inherit' });
}
