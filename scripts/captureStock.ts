import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { motion, pauseAt } from './frames.ts';
import type { RaceSummary } from '../src/race/protocol.ts';

const base = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(180000);
const errors: string[] = [], results: RaceSummary[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', msg => {
  if (msg.type() === 'error') errors.push(msg.text());
  if (msg.text().startsWith('Gen 4 result ')) results.push(JSON.parse(msg.text().slice('Gen 4 result '.length)));
});
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.url()); });
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
await mkdir('captures', { recursive: true });
try {
  const races = [
    ['daytona-oval', '83', '#bad-bump', '43ac11ad7050b7e4'],
    ['daytona-oval', '27', '#bump', 'b13485191901896a'],
    ['bristol-oval', '51', '#bump', '4edfb7e5c162e80b'],
    ['charlotte-oval', '27', '', '9a34a2bd30ef73fe'],
    ['watkins-glen-short', '27', '', 'e1818f0d388bab4f'],
  ];
  for (const [id, seed, button, expected] of races) {
    const name = button === '#bad-bump' ? 'stock-crash' : 'stock-' + id;
    console.log('Loading', id);
    await page.goto(new URL('?stock=setup', base).href);
    await page.selectOption('#stock-track', id);
    await page.selectOption('#stock-laps', '5');
    await page.selectOption('#stock-seed', seed);
    // These checksums are for races without cautions.
    await page.selectOption('#stock-cautions', 'off');
    await page.click('#load-stock');
    await page.waitForSelector('#play:enabled');
    assert.equal(await page.locator('#rows button').count(), 24);
    if (button) {
      await page.click(button);
      await page.waitForFunction(() => {
        const play = document.querySelector<HTMLButtonElement>('#play');
        return play && !play.disabled && play.textContent === 'Resume' && Number(document.querySelector('canvas')?.dataset.raceTime) > 0;
      });
      const start = Number(await page.locator('canvas').getAttribute('data-race-time'));
      console.log('Jump', start, await page.innerText('#focus'));
      await page.screenshot({ path: 'captures/' + name + '-before.png' });
      await pauseAt(page, start + 3.08);
      await page.screenshot({ path: 'captures/' + name + '.png' });
      await motion(page, name);
      await pauseAt(page, start + 5);
      await page.screenshot({ path: 'captures/' + name + '-after.png' });
    } else {
      await page.selectOption('nav select', '12');
      await pauseAt(page, 36);
      await page.screenshot({ path: 'captures/' + name + '.png' });
      await page.locator('#rows button').nth(4).click();
      await page.selectOption('nav select', '1');
      await motion(page, name);
    }
    console.log(await page.innerText('#focus'));
    await page.selectOption('nav select', '30');
    await page.click('#play');
    await page.waitForSelector('#proof[data-verified="true"]', { timeout: 300000 });
    const result = results.at(-1)!;
    console.log(id, result.checksum);
    assert.equal(result.checksum, expected, 'Chrome disagrees with headless ' + id + ' seed ' + seed);
    assert.equal(result.classification.length, 24);
    assert.equal(result.classification[0].status, 'finished');
    assert.deepEqual(errors, []);
  }
  assert.equal(results.length, races.length);
  await writeFile('captures/stock-browser.json', JSON.stringify({ errors, results }));
} catch (error) {
  console.error(errors, await page.innerText('body').then(s => s.slice(0, 450)));
  await page.screenshot({ path: 'captures/stock-error.png' });
  throw error;
} finally {
  await browser.close();
}
