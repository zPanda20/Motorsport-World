import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { motion, pauseAt } from './frames.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const reference = JSON.parse(await readFile('captures/control.json', 'utf8'));
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(180000);
const errors: string[] = [], observations: string[] = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url()); });
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
await mkdir('captures', { recursive: true });
const shot = async (name: string, flag: RegExp) => {
  const signal = await page.innerText('#caution');
  const log = [name, await page.innerText('output'), signal, await page.innerText('#focus')].join(' · ');
  observations.push(log);
  console.log(log);
  await page.screenshot({ path: 'captures/lemans-' + name + '.png' });
  assert.match(signal, flag);
};
try {
  await page.goto(new URL('?mixed=setup&track=le-mans&size=40&laps=5', url).href);
  assert.equal(await page.inputValue('#mixed-track'), 'le-mans');
  assert.equal(await page.inputValue('#mixed-control'), 'auto');
  await page.selectOption('#mixed-control', 'demo');
  await page.click('#load-mixed');
  await page.waitForSelector('#play:enabled');
  const rows = page.locator('#rows button');
  assert.equal(await rows.count(), 40);
  await rows.first().click();
  await pauseAt(page, 6);
  await shot('start', /Green/);
  await pauseAt(page, 36);
  await shot('local', /Local yellow · Slow/);
  await pauseAt(page, 70);
  await shot('full', /Full-course yellow/);
  assert.match(await page.innerText('#focus'), /80 km\/h/);
  await pauseAt(page, 84);
  await shot('green', /Green/);
  await pauseAt(page, 126);
  await page.click('#follow-queue');
  await shot('queue', /Safety car · Form/);
  await page.selectOption('nav select', '1');
  await motion(page, 'lemans-motion');
  await pauseAt(page, 139);
  await shot('pace', /Safety car · Form/);
  await pauseAt(page, 147);
  await shot('leaving', /Safety car leaving/);
  await pauseAt(page, 156);
  await shot('restart', /Green/);
  assert.ok(await page.locator('#follow-queue').isHidden());
  await page.selectOption('nav select', '30');
  await page.click('#play');
  await page.waitForSelector('#proof[data-verified]', { timeout: 540000 });
  const proof = await page.innerText('#proof');
  observations.push(proof, await page.innerText('#class-timing'));
  await shot('results', /Chequered/);
  assert.equal(proof, 'Seed 27 · ' + reference.checksum);
  observations.push(await page.innerText('#traffic'));
  assert.deepEqual(errors, []);
  console.log(proof);
} catch (e) {
  await page.screenshot({ path: 'captures/lemans-failure.png' });
  console.error((await page.innerText('body')).slice(0, 360), errors.slice(0, 5));
  throw e;
} finally {
  await writeFile('captures/control-browser.json', JSON.stringify({
    url, browser: browser.version(), observations, errors,
  }, null, 2) + '\n');
  await browser.close();
}
