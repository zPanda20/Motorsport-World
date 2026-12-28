import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { prototypeModels } from '../src/race/prototypes.ts';
import { motion, pauseAt } from './frames.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(150000);
const errors: string[] = [], observations: string[] = [];
const assets = new Set<string>();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
page.on('response', r => {
  if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
  // Vite dev imports URL modules for all catalogued cars. Only count the
  // actual geometry, image and line downloads used by this race.
  if (r.request().resourceType() === 'script' || r.headers()['content-type']?.includes('javascript')) return;
  if (/\.(?:glb|webp|lines)(?:\?|$)/.test(r.url())) assets.add(new URL(r.url()).pathname);
});
await mkdir('captures', { recursive: true });
const shot = async (name: string) => {
  if (await page.locator('#focus').count()) observations.push([name, await page.innerText('output'), await page.innerText('#focus')].join(' · '));
  await page.screenshot({ path: 'captures/lmp900-' + name + '.png' });
};
const rows = page.locator('#rows button');
const speed = (rate: number) => page.selectOption('nav select', String(rate));
async function load() {
  await page.click('#load-prototypes');
  await page.waitForSelector('#play:enabled');
  assert.equal(await rows.count(), 20);
  for (const name of Object.values(prototypeModels))
    assert.equal(await rows.filter({ hasText: name }).count(), 2, name);
  assert.match(await page.innerText('aside strong'), /LMP900/);
}
async function finish(expected: string) {
  await speed(30);
  await page.click('#play');
  await page.waitForSelector('#proof[data-verified]', { timeout: 360000 });
  const proof = await page.innerText('#proof');
  observations.push(proof);
  console.log(proof);
  assert.equal(proof, 'Seed 27 · ' + expected);
}
try {
  await page.goto(new URL('?lmp900', url).href);
  await page.waitForSelector('#load-prototypes');
  assert.equal(await page.locator('#prototype-model option').count(), 10);
  assert.equal(await page.locator('#prototype-track option').count(), 33);
  assert.equal(await page.inputValue('#prototype-track'), 'le-mans');
  await shot('setup');
  await load();
  await shot('grid');
  assert.equal([...assets].filter(p => p.endsWith('.glb')).length, 10);
  assert.equal([...assets].filter(p => p.endsWith('.webp')).length, 20);
  assert.ok([...assets].some(p => p.includes('lmp900-le-mans') && p.endsWith('.lines')));
  await pauseAt(page, 6);
  await shot('start');
  await rows.first().click();
  await shot('audi');
  await motion(page, 'lmp900-audi');
  for (let i = 1; i < 10; i++) {
    await rows.nth(i).click();
    await shot(Object.keys(prototypeModels)[i]);
  }
  await page.click('#tv');
  await speed(30);
  await pauseAt(page, 84);
  await shot('tv');
  await finish('503c6b991c675109');
  await shot('results');
  await page.click('#setup');
  assert.equal(await page.inputValue('#prototype-track'), 'le-mans');
  await page.selectOption('#prototype-track', 'hockenheim');
  await page.selectOption('#prototype-model', 'bentley');
  await load();
  assert.match(await rows.first().innerText(), /Bentley/);
  await shot('hockenheim');
  await rows.first().click();
  await pauseAt(page, 9);
  await motion(page, 'lmp900-bentley');
  await speed(30);
  await pauseAt(page, 151);
  await shot('lap-two');
  await finish('c03f4717c8666241');
  assert.deepEqual(errors, []);
  console.log('LMP900 asset, timing and result checks passed');
} catch (e) {
  await shot('failure');
  console.error((await page.innerText('body')).slice(0, 450), errors.slice(0, 4));
  throw e;
} finally {
  await writeFile('captures/lmp900-browser.json', JSON.stringify({
    url, browser: browser.version(), observations, errors,
  }, null, 2) + '\n');
  await browser.close();
}
