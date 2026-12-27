import { motion, pauseAt } from './frames.ts';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(120000);
const errors: string[] = [];
const observed: unknown[] = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url()); });
page.on('dialog', d => d.accept());
await mkdir('captures', { recursive: true });
const shot = (name: string) => page.screenshot({ path: 'captures/overlap-' + name + '.png' });

const rows = page.locator('#rows button');
const speed = (rate: number) => page.selectOption('nav select', String(rate));
const ready = () => page.waitForSelector('#play:enabled', { timeout: 150000 });
const at = (sec: number) => pauseAt(page, sec);
const sequence = (label: string) => motion(page, 'overlap-' + label);
async function slot() {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('motorsport-world-c1');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const read = db.transaction('seasons').objectStore('seasons').get('overlap');
    const data = await new Promise<import('../src/storage/overlap.ts').RoundSlot>((resolve, reject) => {
      read.onsuccess = () => resolve(read.result.save);
      read.onerror = () => reject(read.error);
    });
    db.close();
    return data;
  });
}
async function finish() {
  await speed(30);
  await page.click('#play');
  await page.waitForSelector('#proof[data-verified]', { timeout: 240000 });
  const proof = await page.innerText('#proof');
  console.log(proof);
  observed.push(proof);
  assert.match(await page.innerText('#parallel'), /Finished/);
  assert.equal(await page.innerText('#restart'), 'Replay');
  if (proof.includes('47a932dd64c46390')) {
    await page.click('#restart');
    await ready();
    assert.match(await page.innerText('aside'), /Replay/);
  }
  await page.click('#both');
  await page.waitForSelector('#balance');
}
try {
  await page.goto(new URL('?overlap', url).href);
  await page.waitForSelector('#lock');
  const stale = await page.context().newPage();
  await stale.goto(page.url());
  await stale.waitForSelector('#lock');
  await page.selectOption('#engineer', 'cup');
  await page.click('#lock');
  await page.waitForSelector('#watch-cup-0');
  await stale.click('#lock');
  await stale.waitForSelector('#save-status a');
  await stale.close();
  await page.reload();
  await page.click('#watch-cup-0');
  await ready();
  assert.equal(await rows.count(), 12);
  await shot('grid');
  await at(6);
  assert.match(await page.innerText('#parallel'), /Fuji.*Lap 1.*Mazda P/);
  await shot('start');
  await rows.first().click();
  await shot('focus');
  await sequence('cup');
  await speed(30);
  await at(245);
  const remote = await page.innerText('#parallel');
  assert.match(remote, /Lap [2-5]/);
  observed.push(remote);
  await shot('running');
  assert.deepEqual(await slot(), { season: { version: 1, log: [] }, pending: 'cup' });
  await finish();
  await page.reload();
  assert.match(await page.innerText('#balance'), /101 trial/);
  const first = await slot();
  await page.click('#replay-trophy-0');
  await ready();
  await rows.nth(3).click();
  await at(7);
  assert.match(await page.innerText('#parallel'), /Hockenheim.*Lap 1/);
  await shot('fuji');
  await sequence('trophy');
  await page.click('#tv');
  await speed(30);
  await at(175);
  await shot('tv');
  await finish();
  assert.deepEqual(await slot(), first);
  await page.selectOption('#engineer', 'trophy');
  await page.click('#lock');
  await page.click('#delegate-both');
  await page.waitForSelector('#complete', { timeout: 240000 });
  const final = await slot();
  const checksums = final.season.log.map(({ reports }) => [reports.cup.checksum, reports.trophy.checksum]);
  assert.deepEqual(checksums, [['47a932dd64c46390', 'c40bddf9f6cd9fad'], ['2821e940c19e79d2', 'afa0c1e03a1ef318']]);
  const results = await page.innerText('#overlap');
  await page.reload();
  await page.waitForSelector('#complete');
  assert.equal(await page.innerText('#overlap'), results);
  assert.match(await page.innerText('#balance'), /111 trial/);
  for (const key of ['cup', 'trophy']) assert.equal(await page.locator('#' + key + ' tbody tr').count(), 12);
  assert.match(await page.innerText('#cup tbody tr:first-child'), /Sato.*28/);
  assert.match(await page.innerText('#trophy tbody tr:first-child'), /Arai.*29/);
  observed.push(checksums, results);
  await shot('results');
  await page.click('#reset-overlap');
  await page.waitForSelector('#lock');
  await page.click('#lock');
  await page.click('#delegate-both');
  await page.waitForSelector('#replay-cup-0', { timeout: 240000 });
  assert.deepEqual(await slot(), first);
  assert.deepEqual(errors, []);
  console.log('Paired races, stale tab, reload, replay and delegation matched', checksums);
} catch (e) {
  await shot('failure');
  console.error((await page.innerText('body')).slice(0, 500), errors.slice(0, 4));
  throw e;
} finally {
  await writeFile('captures/overlap-browser.json', JSON.stringify({ url, browser: browser.version(), observed, errors }, null, 2));
  await browser.close();
}
