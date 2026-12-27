import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { entrants, restore, type Save } from '../src/world/season.ts';
import { transition } from '../src/world/years.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors: string[] = [];
const observed: unknown[] = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url()); });
page.on('dialog', d => d.accept());
await mkdir('captures', { recursive: true });
const shot = (name: string) => page.screenshot({ path: 'captures/m5-' + name + '.png' });
const ready = (selector: string) => page.waitForSelector('.championship:not([inert]) ' + selector, { timeout: 360000 });
const saved = (key = 'years') => page.evaluate(key => new Promise<{ revision: number; save: Save }>((resolve, reject) => {
  const r = indexedDB.open('motorsport-world-c1');
  r.onsuccess = () => {
    const db = r.result;
    const read = db.transaction('seasons').objectStore('seasons').get(key);
    read.onsuccess = () => { db.close(); resolve(read.result); };
    read.onerror = () => reject(read.error);
  };
}), key);

async function start(role: string) {
  await page.click('#reset-years');
  await page.selectOption('#role', role);
  await page.click('#start-winter');
  await ready('#open-winter');
}
async function step(phase: string, label?: string) {
  if (label) {
    const option = page.locator('#market-option option').filter({ hasText: label }).first();
    await page.selectOption('#market-option', (await option.getAttribute('value'))!);
    assert.ok(await page.isDisabled('#delegate'));
  }
  await page.click('#step');
  await ready('#phase[data-phase="' + phase + '"]');
}
try {
  await page.goto(new URL('?m4', url).href);
  await page.click('#start-factory');
  await ready('#commit');
  const prior = await saved('career');
  await page.goto(url);
  await ready('#start-year');
  await shot('start');
  await page.selectOption('#finance', 'hard');
  assert.ok(await page.isDisabled('#start-winter'));
  await page.click('#start-year');
  await ready('#commit');
  assert.equal(restore((await saved()).save).career!.terms!.funds.independent, 240);
  await start('factory');
  await page.selectOption('#project', 'durability');
  await page.click('#open-winter');
  await ready('#delegate');
  await page.click('#delegate');
  await ready('#factory');
  const works = restore((await saved()).save);
  assert.equal(works.tour!.staff.project?.team, 'bmw-works-racing');
  assert.equal(works.tour!.staff.project?.kind, 'durability');
  assert.ok((await page.innerText('#factory')).includes(entrants(works).find(e => e.driver.number === 1)!.driver.name));
  await start('spectator');
  assert.equal(await page.locator('#job,#project').count(), 0);
  await page.click('#open-winter');
  await ready('#delegate');
  assert.equal(await page.locator('#market-option').count(), 0);
  await page.click('#delegate');
  await ready('#commit');
  await start('independent');
  await page.selectOption('#job', 'manufacturer');
  await page.click('#open-winter');
  await ready('#step');
  assert.equal(await page.locator('#market-option').count(), 0);
  await step('partners');
  await step('place');
  await step('place-answers', 'Exclude #1 ');
  await page.click('#delegate');
  await ready('#support');
  const director = restore((await saved()).save);
  assert.equal(entrants(director).find(e => e.driver.number === 2)!.driver.id, 'driver-koc');
  observed.push({ role: director.career!.role, works2: entrants(director).find(e => e.driver.number === 2)!.driver.name });
  await start('independent');
  await page.selectOption('#project', 'pace');
  await shot('winter');
  await page.click('#open-winter');
  await ready('#market-option');
  await step('partners', 'Switch to Mazda');
  const midway = await saved();
  await page.reload();
  await ready('#market-option');
  assert.deepEqual(await saved(), midway);
  await page.click('#history summary');
  await page.click('#contracts summary');
  await shot('market');
  await step('place', 'Arc');
  await step('place-answers');
  await step('retain');
  await step('retain-answers', 'Offer');
  const pending = await saved();
  const expected = transition(restore(pending.save), { type: 'delegate' });
  await page.reload();
  await ready('#delegate');
  assert.deepEqual(await saved(), pending);
  await page.click('#delegate');
  await ready('#customer');
  const next = await saved();
  assert.equal(next.save.version, 3);
  const year = restore(next.save);
  assert.deepEqual(entrants(year), entrants(expected));
  assert.deepEqual(year.tour!.market.contracts, expected.tour!.market.contracts);
  assert.equal(year.tour!.market.season, 2);
  const gipfel = year.tour!.market.teams.find(t => t.id === 'gipfel')!;
  assert.equal(gipfel.manufacturer, 'mazda');
  assert.equal(gipfel.oil.partner, 'Arc');
  await page.reload();
  await ready('#commit');
  assert.deepEqual(await saved(), next);
  await page.click('#history summary');
  await shot('year2');
  await page.click('#contracts summary');
  assert.equal(await page.locator('#contracts tbody tr').count(), 54);
  await page.locator('#contracts tbody tr').last().scrollIntoViewIfNeeded();
  await shot('contracts');
  await page.click('#contracts summary');
  await page.click('#commit');
  await ready('#next');
  await page.click('#next');
  await ready('#next:text-matches("qualifying", "i")');
  await page.click('#next');
  await ready('#watch');
  await page.click('#watch');
  await page.waitForSelector('#play:enabled', { timeout: 120000 });
  assert.equal(await page.locator('#rows button').count(), 24);
  await shot('grid');
  const focus = page.locator('#rows button').filter({ hasText: '#54' });
  assert.match(await focus.innerText(), /Yui Arai[\s\S]*mazda/i);
  await focus.click();
  await page.selectOption('nav select', '3');
  await page.click('#play');
  let previous = '';
  const frames = [];
  for (let i = 0; i < 3; i++) {
    await page.waitForFunction(prior => {
      const text = document.querySelector('output')!.textContent!;
      const time = text.match(/(\d+):(\d+\.\d+)/);
      return time && +time[1] * 60 + +time[2] >= 4 && prior !== text;
    }, previous, { timeout: 30000 });
    if (i === 0) {
      // Read back three successive renders in the same animation callbacks as
      // the game. Separate page screenshots also record the timing overlay.
      const renders = await page.evaluate(async () => {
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
        return sequence;
      });
      assert.equal(renders.length, 3);
      for (const [index, png] of renders.entries()) {
        assert.ok(png.length > 30000, 'Empty rendered frame');
        await writeFile('captures/m5-frame-' + index + '.png', Buffer.from(png, 'base64'));
      }
    }
    await shot(String(i));
    previous = await page.innerText('output');
    frames.push(previous);
  }
  await page.selectOption('nav select', '30');
  await page.waitForSelector('#proof[data-verified]', { timeout: 240000 });
  await page.click('a:text-is("Championship")');
  await ready('#watch');
  const result = await saved();
  assert.equal(result.save.log.length, 3);
  assert.equal(result.save.log[2].checksum, 'f5a7512411173cd3');
  assert.equal(restore(result.save).next, 'b');
  assert.deepEqual(await saved('career'), prior);
  observed.push({ year: 2, contracts: year.tour!.market.contracts.length, gipfel, frames,
    heat: result.save.log[2].checksum, legacyPreserved: true });
  assert.deepEqual(errors, []);
  console.log(observed);
} catch (err) {
  await shot('failure');
  console.error((await page.innerText('body')).slice(0, 500), errors);
  throw err;
} finally {
  await writeFile('captures/m5-browser.json', JSON.stringify({ url, browser: browser.version(), observed, errors }, null, 2));
  await browser.close();
}
