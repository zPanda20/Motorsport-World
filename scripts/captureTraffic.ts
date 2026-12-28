import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { motion, pauseAt, watchClassPass } from './frames.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(240000);
const errors: string[] = [], observations: string[] = [];
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url()); });
await mkdir('captures', { recursive: true });
async function shot(name: string) {
  await page.screenshot({ path: 'captures/spa-' + name + '.png' });
  if (await page.locator('#traffic').count()) observations.push([name, await page.innerText('output'),
    await page.innerText('#focus'), await page.innerText('#traffic')].join(' · '));
}
try {
  await page.goto(new URL('?mixed=setup&control=off&track=spa', url).href);
  await page.waitForSelector('#load-mixed');
  assert.equal(await page.inputValue('#mixed-track'), 'spa');
  assert.equal(await page.inputValue('#mixed-seed'), '27');
  await shot('setup');
  await page.click('#load-mixed');
  await page.waitForSelector('#jump:enabled');
  assert.match(await page.innerText('aside strong'), /Spa/);
  await shot('grid');
  // Cancel an in-flight request. Already buffered ticks must not leak.
  await page.click('#jump');
  await page.waitForSelector('output:text("Simulating traffic")');
  await page.click('#jump');
  await page.waitForSelector('#play:enabled');
  await page.waitForSelector('output:text("0:00.000")');
  assert.match(await page.innerText('#traffic'), /flagged 0/);
  await watchClassPass(page, 'spa', 'lmp900', 13, 244.383, shot);
  await page.click('#jump');
  await page.waitForSelector('#blue:enabled', { timeout: 420000 });
  assert.equal(await page.inputValue('nav select'), '1');
  assert.equal(await page.innerText('#play'), 'Resume');
  assert.match(await page.innerText('output'), /16:18.13/);
  assert.match(await page.innerText('#focus'), /Follow.*LMP900/);
  assert.match(await page.innerText('#traffic'), /flagged 1/);
  await shot('flag');
  await pauseAt(page, 984);
  await motion(page, 'spa-traffic');
  await shot('catch');
  await pauseAt(page, 987);
  await shot('pass');
  await pauseAt(page, 991);
  await shot('exit');
  for (const t of [994, 997, 1000, 1003]) {
    await pauseAt(page, t);
    await shot('lap-' + t);
  }
  await page.selectOption('nav select', '30');
  await page.click('#play');
  await page.waitForSelector('#proof[data-verified]', { timeout: 420000 });
  const proof = await page.innerText('#proof');
  console.log(proof, await page.innerText('#traffic'));
  observations.push(proof);
  assert.equal(proof, 'Seed 27 · ca757c7096a69f28');
  assert.match(await page.innerText('#traffic'), /flagged 10.*passes 100\s+Cross-class contacts 0.*Spins 0/);
  await shot('results');
  await page.click('#setup');
  assert.equal(await page.inputValue('#mixed-track'), 'spa');
  await page.selectOption('#mixed-seed', '83');
  await page.selectOption('#mixed-size', '40');
  await page.selectOption('#mixed-laps', '5');
  await page.click('#load-mixed');
  await page.waitForSelector('#play:enabled');
  assert.equal(await page.locator('#rows button').count(), 40);
  assert.match(await page.innerText('#traffic'), /Seed 83/);
  assert.equal(await page.locator('#jump').count(), 0);
  await page.locator('#rows button').last().click();
  await page.waitForFunction(() => document.querySelector('#focus')?.textContent?.includes('GT1'));
  await shot('tail');
  await pauseAt(page, 7);
  await motion(page, 'spa-start');
  await shot('start');
  await page.click('#setup');
  assert.equal(await page.inputValue('#mixed-seed'), '83');
  assert.deepEqual(errors, []);
  console.log('Spa, jump, cancel, counters, grid and seed checks passed');
} catch (e) {
  await shot('failure');
  console.error((await page.innerText('body')).slice(0, 470), errors.slice(0, 5));
  throw e;
} finally {
  await writeFile('captures/spa-browser.json', JSON.stringify({
    url, browser: browser.version(), observations, errors,
  }, null, 2) + '\n');
  await browser.close();
}
