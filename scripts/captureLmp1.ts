// Browser check of the LMP1 with GTE race: `npm run dev`, then `npm run capture:lmp1 -- http://127.0.0.1:5173/`.
// Loads both stages from the setup page, counts cars and paints, and takes pictures into captures/.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { gteCars, lmp1Cars } from '../src/race/lmp1.ts';
import { pauseAt } from './frames.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
// Chrome by default, as the other captures. CHROME_PATH names another Chromium build.
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(240000);
const errors: string[] = [], observations: string[] = [];
const assets = new Set<string>();
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => {
  if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
  if (r.request().resourceType() === 'script' || r.headers()['content-type']?.includes('javascript')) return;
  if (/\.(?:glb|webp)(?:\?|$)/.test(r.url())) assets.add(new URL(r.url()).pathname);
});
await mkdir('captures', { recursive: true });
const rows = page.locator('#rows button');
try {
  for (const [stage, track, at] of [['early', 'spa', 14], ['late', 'fuji', 12]] as const) {
    assets.clear();
    await page.goto(new URL('?lmp1=setup', url).href);
    await page.waitForSelector('#load-endurance');
    await page.selectOption('#endurance-track', track);
    await page.selectOption('#endurance-stage', stage);
    if (stage === 'early') await page.screenshot({ path: 'captures/lmp1-setup.png' });
    await page.click('#load-endurance');
    await page.waitForSelector('#play:enabled');
    assert.equal(await rows.count(), 40);
    assert.match(await page.innerText('aside strong'), /LMP1 \+ GTE/);
    for (const car of [...Object.values(lmp1Cars[stage]), ...Object.values(gteCars[stage])])
      assert.ok(await rows.filter({ hasText: car.name }).count() >= 3, car.name);
    // Thirteen models and three paints of each. The privateer Ferrari is in plain paint.
    assert.equal([...assets].filter(p => p.endsWith('.glb')).length, 13);
    assert.equal([...assets].filter(p => p.endsWith('.webp')).length, 39);
    await page.screenshot({ path: `captures/lmp1-${stage}-grid.png` });
    await pauseAt(page, at);
    await page.screenshot({ path: `captures/lmp1-${stage}-start.png` });
    for (const [name, index] of [['prototype', 0], ['prototype-2', 4], ['gte', 21], ['gte-2', 24], ['privateer', 39]] as const) {
      await rows.nth(index).click();
      await page.waitForTimeout(500);
      observations.push([stage, name, await page.innerText('#focus')].join(' · '));
      await page.screenshot({ path: `captures/lmp1-${stage}-${name}.png` });
    }
  }
  assert.deepEqual(errors, []);
  console.log(observations.join('\n'));
} finally {
  await writeFile('captures/lmp1-browser.json', JSON.stringify({ errors, observations }, null, 2) + '\n');
  await browser.close();
}
