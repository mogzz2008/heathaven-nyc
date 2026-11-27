import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';

const dir = new URL('../video/', import.meta.url).pathname;
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', dir + f]).toString());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.VIDEO_PORT) || 8096;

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
await sleep(800);

const typeSlow = async (text) => {
  await page.click('#q', { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.type('#q', text, { delay: 80 });
};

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
    await sleep(400);
    await typeSlow('Corona');
    await sleep(400);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('place-title')?.textContent === 'Corona', { timeout: 8000 });
    await sleep(2000);
    await page.evaluate(() => document.getElementById('hvi-note')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  },
  async s4() {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await sleep(300);
    await typeSlow('11373');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('place-title')?.textContent === 'Elmhurst', { timeout: 8000 });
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
    await page.click('#buddy-input', { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.type('#buddy-input', 'Rosa', { delay: 100 });
  },
  async s6() {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await sleep(4000);
    await page.evaluate(() => document.querySelector('.map-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  },
};

for (const id of Object.keys(scenes)) {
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
execFileSync('bash', [new URL('./assemble-video.sh', import.meta.url).pathname], { stdio: 'inherit' });
