// Pictures of the race screen (src/view/hud.ts) as a career opens it, at any window size.
//   npm run capture:hud -- <series> <width>x<height> [calls] [touch] [finish] [wet] [sharp] [--seconds=20] [--laps=3] [--name=x]
// Needs `npm run dev -- --port 5199` next to it, so several can run at once.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { openRace } from '../src/universe/api.ts';
import { DATA } from '../src/universe/data/index.ts';
import { sampleWorld } from '../src/universe/sample.ts';

const [seriesId, size, ...rest] = process.argv.slice(2);
const has = (word: string) => rest.includes(word);
const option = (name: string, otherwise: string) => rest.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? otherwise;
const [width, height] = size.split('x').map(Number);
const world = sampleWorld('new');
const event = world.calendar.find(e => e.seriesId === seriesId);
assert.ok(event, 'no race of ' + seriesId);
event.status = 'open';
const ticket = openRace(world, event.id, 'watch');
ticket.setup.weather = has('wet') ? 'wet' : 'dry';
const laps = Number(option('laps', '0'));
if (laps) { ticket.setup.laps = laps; delete ticket.setup.minutes; }
if (has('calls')) {
  ticket.mode = 'calls';
  ticket.orgIds = [ticket.setup.entries[Math.floor(ticket.setup.entries.length / 3)].orgId];
  for (const e of ticket.setup.entries) e.player = ticket.orgIds.includes(e.orgId);
}
const base = 'http://localhost:5199/', name = option('name', [seriesId, size, ...rest.filter(a => !a.startsWith('--'))].join('-'));
const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width, height }, hasTouch: has('touch'), isMobile: has('touch'), deviceScaleFactor: has('sharp') ? 2 : 1 });
page.setDefaultTimeout(400000);
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('requestfailed', r => errors.push('failed ' + r.url()));
await page.route(base + '__hud.html', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div id="host" style="width:100vw;height:100dvh"></div>
<script type="module">import { raceScreens } from '/src/view/raceScreens.ts';
window.openRace = async (ticket, data, world) => { window.exit = await (await raceScreens[ticket.screen]()).open(ticket, document.getElementById('host'), { data, world }); };</script>` }));
try {
  await mkdir('captures', { recursive: true });
  await page.goto(base + '__hud.html');
  await page.waitForFunction(() => 'openRace' in window);
  await page.evaluate(([t, d, w]) => void (window as never as { openRace(...a: unknown[]): void }).openRace(t, d, w), [ticket, DATA, world] as const);
  const frame = (await (await page.waitForSelector('iframe')).contentFrame())!;
  await frame.waitForSelector('#play:enabled');
  await frame.click(`[data-speed="${has('finish') ? 30 : 6}"]`);
  await frame.click('#play');
  await page.waitForTimeout(Number(option('seconds', '20')) * 1000);
  if (has('calls')) await frame.locator('.keys button').first().click();
  if (has('finish')) await frame.waitForSelector('.over:not([hidden])');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `captures/hud-${name}.png` });
  // Nothing may stick out of the window, and no panel may lie over another.
  const laid = await frame.evaluate(() => {
    const boxes = [...document.querySelectorAll('header, .tower, .card, .centre nav, .map, .over')].map(e => [e.className || e.tagName, e.getBoundingClientRect()] as const).filter(([, r]) => r.width && r.height);
    const over: string[] = [];
    for (const [i, [a, r]] of boxes.entries()) for (const [b, q] of boxes.slice(i + 1))
      if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 3 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 3) over.push(String(a) + ' over ' + String(b));
    return { over, wide: document.documentElement.scrollWidth - innerWidth };
  });
  console.log(name, await frame.locator('output').textContent(), JSON.stringify(laid));
  assert.deepEqual(errors, []);
  assert.deepEqual(laid, { over: [], wide: 0 });
} finally { await browser.close(); }
