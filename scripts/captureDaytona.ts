import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gtModels } from '../src/race/multiclass.ts';
import { prototypeModels } from '../src/race/prototypes.ts';
import { motion, pauseAt, watchClassPass } from './frames.ts';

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
  await page.screenshot({ path: 'captures/daytona-' + name + '.png' });
};
const rows = page.locator('#rows button');
const speed = (rate: number) => page.selectOption('nav select', String(rate));
const group = async (value: string, count: number) => {
  await page.selectOption('#classification', value);
  await page.waitForFunction(n => document.querySelectorAll('#rows button:not([hidden])').length === n, count);
};
async function load(size: number) {
  await page.click('#load-mixed');
  await page.waitForSelector('#play:enabled');
  assert.equal(await rows.count(), size);
  for (const name of [...Object.values(prototypeModels), ...Object.values(gtModels)])
    assert.equal(await rows.filter({ hasText: name }).count(), size / 20, name);
  assert.match(await page.innerText('aside strong'), /LMP900 \+ GT1/);
}
async function finish(expected: string, seed = 27) {
  await speed(30);
  await page.click('#play');
  await page.waitForSelector('#proof[data-verified]', { timeout: 420000 });
  const proof = await page.innerText('#proof');
  observations.push(proof, await page.innerText('#class-timing'));
  console.log(proof);
  assert.equal(proof, 'Seed ' + seed + ' · ' + expected);
  assert.match(await page.innerText('#class-timing'), /LMP900 · #\d+ wins · Best 1:4\d\.\d+\s+GT1 · #\d+ wins · Best 1:5\d\.\d+/);
}
try {
  await page.goto(new URL('?mixed&control=off', url).href);
  await page.waitForSelector('#load-mixed');
  assert.equal(await page.inputValue('#mixed-laps'), '12');
  assert.equal(await page.inputValue('#mixed-size'), '20');
  await shot('setup');
  await load(20);
  await shot('grid');
  assert.equal([...assets].filter(p => p.endsWith('.glb')).length, 20);
  assert.equal([...assets].filter(p => p.endsWith('.webp')).length, 20);
  assert.ok([...assets].some(p => p.includes('lmp900-daytona') && p.endsWith('.lines')));
  await pauseAt(page, 6);
  await rows.first().click();
  await shot('focus');
  await group('gt1', 10);
  await rows.nth(10).click();
  await shot('gt');
  await motion(page, 'daytona-gt');
  for (let i = 11; i < 20; i++) {
    await rows.nth(i).click();
    await shot(Object.keys(gtModels)[i - 10]);
  }
  await watchClassPass(page, 'daytona', 'gt1', 35, 146.200, shot);
  await group('lmp900', 10);
  await page.click('#tv');
  await speed(30);
  await pauseAt(page, 904);
  await shot('tv');
  await group('', 20);
  await page.click('#play');
  await page.waitForFunction(() => {
    const blue = document.querySelector<HTMLButtonElement>('#blue')!;
    if (blue.disabled) return false;
    document.querySelector<HTMLButtonElement>('#play')!.click();
    blue.click();
    return true;
  });
  await page.waitForSelector('#rows [data-blue]');
  await page.waitForFunction(() => document.querySelector('#focus')?.textContent?.includes('Follow') &&
    document.querySelector('#focus')?.textContent?.includes('LMP900'));
  await shot('traffic');
  await speed(1);
  await pauseAt(page, 925);
  await motion(page, 'daytona-traffic');
  await shot('catch');
  await pauseAt(page, 928);
  await shot('pass');
  await pauseAt(page, 931);
  await shot('chase');
  await pauseAt(page, 934);
  await shot('chicane');
  await finish('b4449beb3e58dcef');
  assert.equal(await rows.filter({ hasText: '+1 lap' }).count(), 10);
  await shot('results');
  await group('gt1', 10);
  assert.equal(await page.locator('#rows button:visible').filter({ hasText: '+1 lap' }).count(), 0);
  await shot('gt-results');
  await page.click('#setup');
  await page.selectOption('#mixed-size', '40');
  await page.selectOption('#mixed-model', 'nissan');
  await page.selectOption('#mixed-gt', 'nissan');
  await page.selectOption('#mixed-laps', '5');
  await load(40);
  assert.match(await rows.first().innerText(), /Nissan R391/);
  assert.match(await rows.nth(20).innerText(), /Nissan GT-R/);
  await group('gt1', 20);
  await rows.last().click();
  await shot('tail');
  await speed(30);
  await pauseAt(page, 42);
  await rows.nth(20).click();
  await shot('nismo');
  await finish('cba836a8e36de602');
  // Watch the opening-lap convergence which caused a spin in PR #13.
  await page.goto(new URL('?mixed=race&control=off&track=daytona&seed=51&format=mixed&model=audi&gt=viper&size=20&laps=12', url).href);
  await page.waitForSelector('#play:enabled');
  await rows.nth(6).click();
  await speed(1);
  await pauseAt(page, 19.5);
  assert.match(await page.innerText('#focus'), /Follow · #13 /);
  await shot('bend-entry');
  await pauseAt(page, 20.7);
  await motion(page, 'daytona-bend');
  await shot('bend-turn');
  await pauseAt(page, 22.1);
  await shot('bend-change');
  await pauseAt(page, 25);
  await shot('bend-exit');
  await finish('4659e163a0ca5183', 51);
  // Follow the first prototype pass after blue flags begin in this field.
  await page.goto(new URL('?mixed=race&control=off&track=daytona&seed=51&format=mixed&model=audi&gt=viper&size=40&laps=12', url).href);
  await page.waitForSelector('#play:enabled');
  assert.equal(await rows.count(), 40);
  await speed(30);
  await pauseAt(page, 840);
  await watchClassPass(page, 'daytona-pack', 'lmp900', 5, 852.933, name => shot(name.replace('class-', 'pack-')));
  await pauseAt(page, 874);
  await shot('pack-held');
  await finish('5265b52d5605a794', 51);
  assert.deepEqual(errors, []);
  console.log('Daytona traffic, timing and result checks passed');
} catch (e) {
  await shot('failure');
  console.error((await page.innerText('body')).slice(0, 450), errors.slice(0, 4));
  throw e;
} finally {
  await writeFile('captures/daytona-browser.json', JSON.stringify({
    url, browser: browser.version(), observations, errors,
  }, null, 2) + '\n');
  await browser.close();
}
