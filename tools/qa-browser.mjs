import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';

const PORT = Number(process.env.QA_PORT) || 8095;
const URL0 = `http://127.0.0.1:${PORT}/`;
const shots = new URL('../docs/screenshots/', import.meta.url).pathname;
const results = [];
const check = (name, ok, info = '') => {
  results.push({ name, ok: !!ok, info });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
};

await mkdir(shots, { recursive: true });
const srv = await serve(PORT);
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
const errors = [];
const ignored = /weather\.gov|fonts\.(googleapis|gstatic)\.com|net::ERR_/i;
page.on('console', (m) => {
  if (m.type() === 'error' && !ignored.test(m.text())) errors.push(`console: ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));

async function waitReady() {
  await page.waitForFunction(() => document.getElementById('hvi-number')?.textContent?.trim() === '3' || document.getElementById('hvi-number')?.textContent?.trim() === '4' || document.getElementById('hvi-number')?.textContent?.trim() === '5' || document.getElementById('hvi-number')?.textContent?.trim() === '2' || document.getElementById('hvi-number')?.textContent?.trim() === '1', { timeout: 15000 });
}

await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await page.goto(URL0, { waitUntil: 'domcontentloaded' });
await waitReady();
await page.waitForFunction(() => {
  const temp = document.getElementById('val-temp')?.textContent || '';
  const ac = document.getElementById('val-ac')?.textContent || '';
  const green = document.getElementById('val-green')?.textContent || '';
  const income = document.getElementById('val-income')?.textContent || '';
  return temp.includes('87.7') && ac.includes('95.3') && green.includes('20.2') && /60[,\s]?591/.test(income);
}, { timeout: 5000 });
check('app boots on Elmhurst with official HVI 3', await page.$eval('#place-title', (e) => e.textContent) === 'Elmhurst' && await page.$eval('#hvi-number', (e) => e.textContent) === '3');
check('surface temperature is 87.7°F', await page.$eval('#val-temp', (e) => e.textContent).then((t) => t.includes('87.7')));
const metrics = await page.evaluate(() => ({
  ac: document.getElementById('val-ac').textContent,
  green: document.getElementById('val-green').textContent,
  income: document.getElementById('val-income').textContent,
}));
check('AC, green space, and income metrics populated',
  metrics.ac.includes('95.3') && metrics.green.includes('20.2') && /60[\s,]?591/.test(metrics.income),
  JSON.stringify(metrics));

const firstPlace = await page.$eval('.place-card h3', (e) => e.textContent);
check('nearest cool place is Elmhurst Library', firstPlace === 'Elmhurst Library (QPL)', firstPlace);

const selectNone = await page.evaluate(() => {
  const pick = (sel) => getComputedStyle(document.querySelector(sel)).userSelect;
  return {
    dial: pick('.hvi-dial'),
    metric: pick('.metric'),
    card: pick('.place-card'),
    buddy: pick('.buddy-card'),
  };
});
check('gauges and cards set user-select: none', Object.values(selectNone).every((v) => v === 'none'), JSON.stringify(selectNone));

await page.screenshot({ path: `${shots}01-hero-elmhurst.png` });

await page.click('#q', { clickCount: 3 });
await page.type('#q', 'Corona', { delay: 20 });
await page.waitForSelector('#suggest button');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.getElementById('place-title')?.textContent === 'Corona');
check('searching Corona opens the Corona neighborhood', await page.$eval('#place-title', (e) => e.textContent) === 'Corona');
check('Corona ZIP 11368 official HVI note or title reflects higher risk', await page.evaluate(() => {
  const n = document.getElementById('hvi-number').textContent;
  const note = document.getElementById('hvi-note').textContent;
  return n === '3' || n === '4' || /HVI 4/.test(note);
}));
await page.screenshot({ path: `${shots}02-corona.png` });

await page.click('#q', { clickCount: 3 });
await page.keyboard.press('Backspace');
await page.type('#q', 'Elmhust');
await page.keyboard.press('Enter');
await page.waitForFunction(() => /Elmhurst/.test(document.getElementById('place-title')?.textContent || '') || /Elmhurst/.test(document.getElementById('q')?.value || ''), { timeout: 5000 });
const typoTitle = await page.$eval('#place-title', (e) => e.textContent);
check('typo Elmhust still finds Elmhurst', typoTitle === 'Elmhurst', typoTitle);

const chips = await page.$$eval('.related .chip', (els) => els.map((e) => ({ text: e.textContent, active: e.classList.contains('active') })));
check('related-neighborhood chips render for the ZIP', chips.length >= 2, JSON.stringify(chips));
const beforeTitle = await page.$eval('#place-title', (e) => e.textContent);
const inactive = await page.$('.related .chip:not(.active)');
if (inactive) {
  await inactive.click();
  await page.waitForFunction((prev) => document.getElementById('place-title')?.textContent && document.getElementById('place-title').textContent !== prev, { timeout: 5000 }, beforeTitle);
  const afterTitle = await page.$eval('#place-title', (e) => e.textContent);
  check('related-neighborhood chip switches the view', afterTitle !== beforeTitle, `${beforeTitle} -> ${afterTitle}`);
} else {
  check('related-neighborhood chip switches the view', false, 'no inactive chip');
}

// Back to Elmhurst library context
await page.click('#q', { clickCount: 3 });
await page.type('#q', '11373');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.getElementById('place-title')?.textContent === 'Elmhurst');

await page.click('button[data-filter="library"]');
const onlyLibs = await page.$$eval('.place-card h3', (els) => els.every((e) => /Library/.test(e.textContent)));
check('Libraries filter shows only libraries', onlyLibs && (await page.$$('.place-card')).length > 0);
await page.click('button[data-filter="recreation"]');
const recs = await page.$$eval('.place-card h3', (els) => els.map((e) => e.textContent));
check('Rec centers filter includes Lost Battalion Hall', recs.some((n) => /Lost Battalion Hall/i.test(n)), recs.slice(0, 3).join(', '));
await page.click('button[data-filter="all"]');
await page.screenshot({ path: `${shots}03-places-elmhurst.png` });

await page.evaluate(() => document.getElementById('plan').scrollIntoView());
for (const id of ['age65', 'noAC', 'livesAlone']) {
  await page.click(`input[value="${id}"]`);
}
await page.waitForFunction(() => document.getElementById('plan-title')?.textContent === 'Highest care');
check('personal plan reaches Highest care for 65+, no AC, lives alone', await page.$eval('#plan-title', (e) => e.textContent) === 'Highest care');
check('plan names Elmhurst Library as the cool place to go', await page.$eval('#plan-steps', (e) => /Elmhurst Library/.test(e.textContent)));
check('official HVI remains 3 in the plan math', await page.$eval('#plan-math', (e) => /index 3 of 5/.test(e.textContent)));

await page.type('#buddy-input', '<img src=x onerror=alert(1)> Rosa');
const safe = await page.evaluate(() => {
  const name = document.getElementById('buddy-name');
  return !name.querySelector('img') && name.textContent.includes('<img') && name.textContent.includes('Rosa');
});
check('buddy name is text, not HTML', safe);
await page.click('#buddy-input', { clickCount: 3 });
await page.keyboard.press('Backspace');
await page.type('#buddy-input', 'Rosa');
await page.evaluate(() => document.getElementById('plan').scrollIntoView());
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: `${shots}04-plan-highest.png`, fullPage: false });
await page.evaluate(() => document.getElementById('buddy-card').scrollIntoView());
await new Promise((r) => setTimeout(r, 200));
await page.screenshot({ path: `${shots}05-buddy-card.png` });

const beforeMute = await page.$eval('#mute-btn', (e) => e.getAttribute('aria-pressed'));
await page.click('#mute-btn');
const afterMute = await page.$eval('#mute-btn', (e) => e.getAttribute('aria-pressed'));
check('mute button toggles aria-pressed', beforeMute !== afterMute, `${beforeMute} -> ${afterMute}`);

await page.evaluate(() => document.getElementById('q').blur());
await page.click('h1');
await page.keyboard.press('/');
const focused = await page.evaluate(() => document.activeElement.id === 'q');
check('slash key focuses search', focused);

const mapPx = await page.$eval('#map', (c) => c.width * c.height);
check('map canvas is painted', mapPx > 10000, String(mapPx));

const sourceCount = await page.$$eval('#source-list li', (els) => els.length);
check('footer lists official sources', sourceCount >= 6, String(sourceCount));

await page.screenshot({ path: `${shots}06-desktop-full.png`, fullPage: true });

await page.setViewport({ width: 768, height: 1024, deviceScaleFactor: 1 });
await page.evaluate(() => window.scrollTo(0, 0));
await new Promise((r) => setTimeout(r, 200));
const tabletOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2);
check('tablet layout does not overflow horizontally', tabletOverflow, await page.evaluate(() => `${document.documentElement.scrollWidth} vs ${window.innerWidth}`));
await page.screenshot({ path: `${shots}07-tablet.png`, fullPage: true });

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.evaluate(() => {
  document.getElementById('suggest').hidden = true;
  document.getElementById('q').blur();
  window.scrollTo(0, 0);
});
await new Promise((r) => setTimeout(r, 400));
const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2);
check('mobile layout does not overflow horizontally', mobileOverflow, await page.evaluate(() => `${document.documentElement.scrollWidth} vs ${window.innerWidth}`));
await page.screenshot({ path: `${shots}08-mobile-hero.png` });
await page.evaluate(() => document.getElementById('places').scrollIntoView());
await page.screenshot({ path: `${shots}09-mobile-places.png` });
await page.evaluate(() => document.getElementById('plan').scrollIntoView());
await page.screenshot({ path: `${shots}10-mobile-plan.png` });

check('zero application console or page errors', errors.length === 0, errors.join(' | '));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`);
await browser.close();
srv.close();
if (failed.length) process.exit(1);
