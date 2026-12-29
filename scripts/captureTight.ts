import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { motion, pauseAt, watchClassPass } from './frames.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(180000);
const errors: string[] = [], observations: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.url()); });
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
await mkdir('captures', { recursive: true });
let name = '';
let approachPosition: number | undefined;
const speed = (rate: number) => page.selectOption('nav select', String(rate));
async function shot(label: string) {
  const line = [name, label, await page.innerText('output'), await page.innerText('#focus')].join(' · ');
  if (label === 'class-approach' || label === 'class-clear') {
    const position = Number(/GT1 P(\d+)/.exec(line)?.[1]);
    assert.ok(position > 0, line);
    if (label === 'class-approach') approachPosition = position;
    else {
      assert.ok(approachPosition && position < approachPosition, 'No GT1 position gained in ' + line);
      approachPosition = undefined;
    }
  }
  console.log(line);
  observations.push(line);
  await page.screenshot({ path: 'captures/' + name + '-' + label + '.png' });
}
async function load(query: string, size: number) {
  await page.goto(new URL(query, url).href, { waitUntil: 'commit' });
  await page.waitForSelector('#play:enabled');
  assert.equal(await page.locator('#rows button').count(), size);
}
try {
  name = 'street-works';
  await load('?m6=race&track=surfers-paradise&model=lexus&format=works', 24);
  await page.locator('#rows button').nth(19).click();
  await speed(12);
  await pauseAt(page, 40);
  await shot('approach');
  await speed(1);
  await motion(page, name);
  await pauseAt(page, 47);
  await shot('exit');
  await speed(30);
  await page.click('#play');
  await page.waitForSelector('#proof[data-verified]', { timeout: 420000 });
  const works = JSON.parse(await readFile('captures/surfers.json', 'utf8'))[0];
  const proof = await page.innerText('#proof');
  assert.ok(proof.includes(works.checksum), proof);
  observations.push(proof);
  await shot('finish');
  for (const id of ['laguna-seca', 'surfers-paradise', 'long-beach']) {
    name = 'gt1-' + id;
    const expected = JSON.parse(await readFile('captures/circuits/' + id + '-40.json', 'utf8'));
    assert.ok(expected.seed === 27 && expected.firstGT);
    await load('?mixed=race&track=' + id + '&format=mixed&model=audi&gt=viper&size=40&laps=12&seed=27&control=auto', 40);
    if (id === 'surfers-paradise') {
      await page.locator('#rows button').nth(13).click();
      await speed(12);
      await pauseAt(page, 37);
      await shot('queue');
      await speed(1);
      await motion(page, name + '-queue');
    }
    await watchClassPass(page, name, 'gt1', expected.firstGT.number, expected.firstGT.seconds, shot);
  }
  assert.deepEqual(errors, []);
} catch (error) {
  await shot('failure');
  throw error;
} finally {
  await writeFile('captures/tight-browser.json', JSON.stringify({ url, browser: browser.version(), observations, errors }, null, 2) + '\n');
  await browser.close();
}
