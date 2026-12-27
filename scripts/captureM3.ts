import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { restore, type Save } from '../src/world/season.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const full = !process.argv.includes('--quick');
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors: string[] = [];
const seen: string[] = [];
page.on('console', m => {
  if (m.type() === 'error') errors.push(m.text());
  if (m.text().startsWith('M3 result')) seen.push(m.text());
});
page.on('pageerror', err => errors.push(err.message));
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url()); });
page.on('dialog', d => d.accept());
await mkdir('captures', { recursive: true });
const shot = (name: string) => page.screenshot({ path: 'captures/m3-' + name + '.png' });
const ready = () => page.waitForSelector('.championship:not([inert]) #round', { timeout: 360000 });
async function saved(): Promise<Save> {
  return page.evaluate(async () => new Promise<Save>((resolve, reject) => {
    const request = indexedDB.open('motorsport-world-c1');
    request.onsuccess = () => {
      const db = request.result;
      const r = db.transaction('seasons').objectStore('seasons').get('trial');
      r.onsuccess = () => { db.close(); resolve(r.result.save); };
      r.onerror = () => reject(r.error);
    };
  }));
}
async function count(n: number) {
  await ready();
  const state = await saved();
  assert.equal(state.log.length, n);
  console.log(state.size, n, state.log.at(-1)?.stage, state.log.at(-1)?.checksum, errors);
  return state;
}
async function start(id: string, cars: number) {
  await page.click(id);
  await page.waitForSelector('#play:enabled', { timeout: 120000 });
  assert.equal(await page.locator('#rows button').count(), cars);
  await page.selectOption('nav select', '30');
}
async function finish() {
  await page.click('#play');
  await page.waitForSelector('#proof[data-verified]', { timeout: 240000 });
  await page.click('a:text-is("Championship")');
  await ready();
}
try {
  await page.goto(new URL('?m3', url).href);
  await ready();
  await page.click('#new-24');
  await count(0);
  await page.click('#next');
  await count(1);
  await page.click('#next');
  await count(2);
  await page.reload();
  await count(2);
  await start('#watch', 12);
  // Original M3 bookmarks had no explicit slot marker.
  await page.goto(page.url().replace('?m3&watch=', '?watch='));
  await page.waitForSelector('#play:enabled', { timeout: 120000 });
  await page.selectOption('nav select', '30');
  await shot('small-start');
  await finish();
  const heat = await count(3);
  assert.equal(heat.log[2].checksum, 'a2b53b66a915ae8e');
  await page.click('#auto');
  const small = await count(5);
  assert.equal(small.log[4].checksum, 'ac8e9e3c55a65046');
  assert.equal(restore(small).standings.payments.length, 24);
  await shot('small-finish');
  await page.selectOption('#session', 'a');
  await start('#replay', 12);
  await finish();
  assert.deepEqual(await count(5), small);
  if (full) {
    await page.click('#new-54');
    await count(0);
    await page.click('#auto');
    const data = await count(15);
    await page.reload();
    assert.deepEqual(await count(15), data);
    assert.deepEqual(data, JSON.parse(await readFile('docs/evidence/m3-season.json', 'utf8')));
    const season = restore(data);
    assert.equal(season.standings.payments.length, 162);
    await writeFile('captures/m3-save.json', JSON.stringify(data));
    await shot('final');
    for (const [key, n] of [['drivers', 54], ['teams', 22], ['manufacturers', 20], ['independents', 12]] as const) {
      await page.selectOption('#table', key);
      assert.equal(await page.locator('#standings tbody tr').count(), n);
    }
    for (const [i, w] of season.weekends.entries()) {
      await page.selectOption('#round', String(i));
      assert.equal(await page.locator('#results tbody tr').count(), 54);
      await page.selectOption('#session', 'qualifying');
      assert.match(await page.innerText('#cut'), /P48.*P49/);
      await page.selectOption('#session', 'a');
      assert.match(await page.innerText('#cut'), /P10.*P11.*P15.*P16/);
      await shot(w.track + '-cut');
      await page.selectOption('#session', 'feature');
      await start('#replay', 20);
      await shot(w.track + '-grid');
      await page.locator('#rows button').nth(5).click();
      await page.selectOption('nav select', '3');
      await page.click('#play');
      let prior = '';
      for (let j = 0; j < 3; j++) {
        await page.waitForFunction(previous => {
          const text = document.querySelector('output')!.textContent!;
          const t = text.match(/(\d+):(\d+\.\d+)/);
          return t && +t[1] * 60 + +t[2] >= 4 && previous !== text;
        }, prior, { timeout: 30000 });
        await shot(w.track + '-' + j);
        prior = await page.innerText('output');
      }
      await page.click('#play');
      await page.click('a:text-is("Championship")');
      assert.deepEqual(await count(15), data);
    }
  }
  assert.deepEqual(errors, []);
} catch (e) {
  await shot('failure');
  console.error(await page.locator('body').innerText().then(t => t.slice(0, 325)), errors);
  throw e;
} finally {
  await writeFile('captures/m3-browser.json', JSON.stringify({ browser: browser.version(), seen, errors }, null, 2));
  await browser.close();
}
