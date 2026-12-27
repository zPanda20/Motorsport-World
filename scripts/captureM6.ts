import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(120000);
const errors: string[] = [];
const observed: unknown[] = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url()); });
page.on('dialog', d => d.accept());
await mkdir('captures', { recursive: true });
const shot = (name: string) => page.screenshot({ path: 'captures/m6-' + name + '.png' });

const rows = page.locator('#rows button');
const speed = (rate: number) => page.selectOption('nav select', String(rate));
const ready = () => page.waitForSelector('#play:enabled', { timeout: 150000 });
// Pause in the page as soon as the clock crosses the target. A screenshot on
// a software-rendered CI runner can otherwise consume several race seconds.
async function at(sec: number) {
  await page.evaluate(() => {
    const play = document.querySelector<HTMLButtonElement>('#play')!;
    if (play.textContent === 'Resume' || play.textContent === 'Start race') play.click();
  });
  await page.waitForFunction(s => {
    const t = document.querySelector('output')!.textContent!.match(/(\d+):(\d+\.\d+)/);
    if (!t) return false;
    const remaining = s - (+t[1] * 60 + +t[2]);
    const rate = document.querySelector<HTMLSelectElement>('nav select')!;
    if (remaining < 18 && +rate.value > 3) {
      rate.value = '3';
      rate.dispatchEvent(new Event('change'));
    }
    if (remaining > 0) return false;
    const play = document.querySelector<HTMLButtonElement>('#play')!;
    if (play.textContent === 'Pause') play.click();
    return true;
  }, sec, { timeout: 240000 });
  assert.equal(await page.innerText('#play'), 'Resume');
}
async function record(name: string) {
  const state = [name, await page.innerText('output'), await page.innerText('#focus'),
    await page.innerText('#battle'), await rows.filter({ hasText: 'Pits' }).count()];
  console.log(state);
  observed.push(state);
  await shot(name);
  return Number(state[4]);
}
async function sequence(label: string) {
  const renders = await page.evaluate(async () => {
    const play = document.querySelector<HTMLButtonElement>('#play')!;
    play.click();
    const canvas = document.querySelector('canvas')!;
    const sequence: string[] = [];
    // While waiting for physics the game can skip drawing. A cleared
    // WebGL buffer between renders is transparent at its centre.
    const sample = document.createElement('canvas').getContext('2d')!;
    for (let j = 0; j < 120 && sequence.length < 3; j++) {
      await new Promise<number>(resolve => requestAnimationFrame(resolve));
      sample.drawImage(canvas, canvas.width / 2, canvas.height / 2, 1, 1, 0, 0, 1, 1);
      if (sample.getImageData(0, 0, 1, 1).data[3])
        sequence.push(canvas.toDataURL('image/png').split(',')[1]);
    }
    play.click();
    return sequence;
  });
  assert.equal(renders.length, 3);
  for (const [index, png] of renders.entries()) {
    assert.ok(png.length > 30000, 'Empty rendered frame');
    await writeFile('captures/m6-' + label + '-' + index + '.png', Buffer.from(png, 'base64'));
  }

  assert.equal(new Set(renders).size, 3);
}
try {
  await page.goto(new URL('?m6', url).href);
  await page.waitForSelector('#load-trial');
  assert.equal(await page.locator('#model option').count(), 37);
  assert.equal(await page.locator('#track option').count(), 33);
  await shot('chooser');
  await page.click('#load-trial');
  await ready();
  assert.equal(await rows.count(), 24);
  for (const model of ['lexus', 'subaru', 'volkswagen', 'hyundai'])
    assert.equal(await rows.filter({ hasText: model }).count(), 3);
  await record('grid');
  await page.click('#gap');
  assert.match(await page.innerText('#gap'), /Interval/);
  await rows.first().focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#tv[aria-pressed=false]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#tv[aria-pressed=true]');
  await page.keyboard.press('Shift+Space');
  await at(6);
  await record('start');
  await page.click('#battle:enabled');
  await record('cut');
  await sequence('frame');
  await at(11);
  await record('corner');
  await page.click('#setup');
  assert.equal(await page.inputValue('#model'), 'lexus');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.selectOption('#track', 'brno');
  await page.selectOption('#model', 'hyundai');
  await page.selectOption('#format', 'customer');
  await page.click('#load-trial');
  await ready();
  assert.equal(await page.inputValue('nav select'), '1');
  assert.equal(await page.getAttribute('#tv', 'aria-pressed'), 'false');
  assert.equal(await rows.count(), 24);
  await rows.nth(18).click();
  await record('customer');
  await at(3);
  await record('brno');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(new URL('?m6=race&track=hockenheim&model=lexus&format=pit', url).href);
  await ready();
  assert.equal(await rows.count(), 20);
  await rows.nth(16).click();
  await speed(30);
  await at(202);
  await record('pits');
  await at(215);
  assert.ok(await record('lane') > 0);
  await at(225);
  assert.ok(await record('queue') > 0);
  await at(240);
  await record('release');
  await at(248);
  await record('exit');
  await sequence('exit-frame');
  await speed(30);
  await rows.nth(17).click();
  await at(479);
  await record('late');
  await at(485);
  await record('pass');
  await sequence('pass-frame');
  await at(489);
  await record('after-pass');
  await speed(30);
  await page.click('#play');
  await page.waitForSelector('#proof[data-verified]', { timeout: 120000 });
  const proof = await page.innerText('#proof');
  observed.push(proof);
  assert.match(proof, /cd6983255d3360b3/);
  await shot('results');
  await page.goto(url);
  await page.selectOption('#role', 'independent');
  await page.click('#start-winter');
  await page.click('#open-winter', { timeout: 180000 });
  await page.selectOption('#market-option', (await page.locator('#market-option option')
    .filter({ hasText: /Switch to Hyundai/i }).first().getAttribute('value'))!);
  await page.click('#step');
  await page.waitForSelector('#phase[data-phase=partners]');
  await page.reload();
  await page.click('#delegate');
  await page.selectOption('#tyre54', 'late', { timeout: 120000 });
  await page.selectOption('#tyre55', 'save');
  await shot('strategy');
  await page.click('#commit');
  await page.waitForSelector('.championship:not([inert]) #next');
  await page.reload();
  await page.waitForSelector('.championship:not([inert]) #next');
  await shot('locked');
  assert.deepEqual(errors, []);
  console.log(proof, 'M6 Chrome checks passed');
} catch (e) {
  await shot('failure');
  console.error((await page.innerText('body')).slice(0, 500), errors.slice(0, 4));
  throw e;
} finally {
  await writeFile('captures/m6-browser.json', JSON.stringify({ url, browser: browser.version(), observed, errors }, null, 2));
  await browser.close();
}
