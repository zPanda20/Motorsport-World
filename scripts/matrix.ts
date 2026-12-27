import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { circuits, models } from '../src/race/catalogue.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 560, height: 350 } });
const checks = [];
await mkdir('captures/m6', { recursive: true });
try {
  const ids = process.argv.slice(3);
  // Check the two most demanding start slopes before the full pass.
  const slopes = ['montreal', 'laguna-seca'];
  const order = [...slopes, ...circuits.filter(id => !slopes.includes(id)), 'hockenheim&customer'];
  for (const track of ids.length ? ids : order) {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.url()); });
    const works = track === 'hockenheim', customer = track.includes('&customer');
    await page.exposeFunction('photo', (name: string, data: string) => {
      if (!/^[a-z0-9-]+$/.test(name)) throw Error('Unexpected asset name');
      return writeFile('captures/m6/' + name + '.jpg', Buffer.from(data.split(',')[1], 'base64'));
    });
    const path = 'scripts/grid.html?track=' + track + (works ? '&photos&all' : customer ? '&photos' : '');
    await page.goto(new URL(path, url).href, { waitUntil: 'commit', timeout: 150000 });
    for (let i = 0; i < 1200 && !errors.length; i++) {
      if (await page.locator('body[data-done]').count()) break;
      await page.waitForTimeout(400);
    }
    const counts = await page.locator('body').evaluate(el => ({ ...el.dataset }));
    if (counts.done !== 'true' || Number(counts.passed) !== models.length * (works ? 3 : 1)) errors.push('Incomplete grid');
    const result = { track, ...counts, errors };
    console.log(JSON.stringify(result));
    checks.push(result);
    await page.close();
    await writeFile('captures/m6-matrix.json', JSON.stringify(checks, null, 2));
  }
  if (checks.some(c => c.errors.length)) throw Error('Review failed combinations');
} finally { await browser.close(); }
