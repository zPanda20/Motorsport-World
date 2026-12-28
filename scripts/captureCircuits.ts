import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { circuits } from '../src/race/catalogue.ts';
import { motion, pauseAt } from './frames.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 610 } });
await mkdir('captures', { recursive: true });
const results = [];
try {
  const setup = await ctx.newPage();
  await setup.goto(new URL('?mixed=setup', url).href);
  await setup.waitForSelector('#load-mixed');
  for (const id of ['track', 'mixed-track']) {
    const choices = await setup.locator('#' + id + ' option').evaluateAll(els => els.map(el => (el as HTMLOptionElement).value));
    assert.deepEqual(choices.sort(), [...circuits].sort());
  }
  await setup.close();
  for (const track of process.argv.length > 3 ? process.argv.slice(3) : circuits) {
    for (const mode of ['mixed', 'm6']) {
      const page = await ctx.newPage();
      page.setDefaultTimeout(120000);
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.url()); });
      page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
      const mixed = mode === 'mixed';
      const params = mixed ? '&format=mixed&model=audi&gt=viper&size=40&laps=12&seed=27&control=auto' :
        '&format=works&model=mazda';
      await page.goto(new URL('?' + mode + '=race&track=' + track + params, url).href, { waitUntil: 'commit' });
      await page.waitForSelector('#play:enabled');
      const rows = page.locator('#rows button');
      assert.equal(await rows.count(), mixed ? 40 : 24);
      await rows.first().click();
      await page.selectOption('nav select', '3');
      await pauseAt(page, 8);
      const tag = mode + '-' + track;
      const info = await page.innerText('#focus');
      const output = await page.innerText('output');
      assert.doesNotMatch(info + output, /NaN|undefined/);
      await page.screenshot({ path: 'captures/' + tag + '.png' });
      if (track === 'mount-panorama' || track === 'hockenheim') {
        await page.selectOption('nav select', '1');
        await motion(page, tag);
      }
      console.log(tag, output, info, errors);
      results.push({ track, mode, output, info, errors });
      await page.close();
      assert.deepEqual(errors, []);
    }
  }
} finally {
  await writeFile('captures/road-browser.json', JSON.stringify({ browser: browser.version(), results }, null, 2) + '\n');
  await browser.close();
}
