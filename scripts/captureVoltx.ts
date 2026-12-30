// The VoltX race screen inside Motorsport World, in a real browser: a weekend that is watched and one that is played
// with a race plan must hand back the result the runner gives without a picture.
//   npm run capture:voltx
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, type Frame } from 'playwright';
import { createServer } from 'vite';
import type { RaceScreenExit } from '../src/universe/screen.ts';
import type { RaceTicket } from '../src/universe/types.ts';
import { voltxRunner } from '../src/series/voltx/runner.ts';
import { data, emptyWorld, setupOf } from '../src/series/voltx/sample.ts';
import { voltxModule } from '../src/series/voltx/module.ts';

const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'warn' });
await server.listen();
const base = 'http://localhost:5199/';
// CHROMIUM names another browser than Playwright's own, where that one is not installed.
const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(300000);
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url()); });
await page.route(base + '__voltx-check.html', route => route.fulfill({
  contentType: 'text/html',
  body: `<!doctype html><title>Check</title><body style="margin:0"><div id="host" style="width:100vw;height:100vh"></div>
<script type="module">
import { raceScreens } from '/src/view/raceScreens.ts';
window.openRace = async (ticket, data) => { window.exit = null; const screen = await raceScreens.voltx(); window.exit = await screen.open(ticket, document.getElementById('host'), { data }); };
</script>`,
}));
await mkdir('captures', { recursive: true });

const { world, ctx } = emptyWorld();
voltxModule.seriesOpens!(world, 'voltx', ctx);

async function weekend(name: string, track: string, mode: 'watch' | 'calls') {
  const setup = setupOf(world, track, 3, 41);
  const ticket: RaceTicket = { setup, revision: 1, screen: 'voltx', mode, orgIds: mode === 'calls' ? [setup.entries[2]!.orgId] : [] };
  await page.goto(base + '__voltx-check.html');
  await page.waitForFunction(() => 'openRace' in window);
  await page.evaluate(([t, d]) => void (window as never as { openRace(t: unknown, d: unknown): void }).openRace(t, d), [ticket, data] as const);
  const frame: Frame = await (await page.waitForSelector('iframe')).contentFrame().then(f => f!);
  const voltx = <T>(call: string) => frame.evaluate(`window.voltx.${call}`) as Promise<T>;
  const ready = () => frame.waitForFunction('window.voltx && window.voltx.ready()');
  // The page's clock stands still once it is driven from here: the finish lingers a few seconds before the results.
  const results = async () => { await voltx('run(4)'); await frame.waitForFunction('window.voltx.run(0).results === true'); };

  // The first group of qualifying, straight to its result, then on to the race without the other sessions.
  await ready();
  assert.match((await voltx<{ session: string }>('run(0)')).session, /group 1/);
  await voltx('skip()');
  await results();
  await page.screenshot({ path: `captures/voltx-${name}-qualifying.png` });
  await frame.click('#results footer button:nth-of-type(2)');
  if (mode === 'calls') {
    // The race plan for the player's two cars. Its own choices are left as they are.
    await frame.waitForSelector('#plan footer button');
    await page.screenshot({ path: `captures/voltx-${name}-plan.png` });
    await frame.click('#plan footer button');
  }
  await frame.waitForFunction('window.voltx.ready() && window.voltx.run(0).session === "Race"');
  await voltx('goTo(20)');
  await page.screenshot({ path: `captures/voltx-${name}-race.png` });
  assert.equal(await frame.locator('#pit-wall').isVisible(), mode === 'calls');
  assert.equal(await frame.locator('#track').isVisible(), false, 'no menu of other tracks inside a career');
  assert.equal(await frame.locator('#menu').textContent(), 'Leave');
  await voltx('skip()');
  await results();
  await page.screenshot({ path: `captures/voltx-${name}-result.png` });
  assert.match((await frame.locator('#results footer button').first().textContent())!, /Back to Motorsport World/);
  await frame.click('#results footer button');
  await page.waitForFunction(() => (window as never as { exit: unknown }).exit !== null);
  const exit = await page.evaluate(() => (window as never as { exit: RaceScreenExit }).exit);
  assert.equal(await page.locator('iframe').count(), 0, 'the frame is gone once the race is handed back');

  const shown = exit.result!;
  assert.equal(shown.source, mode === 'calls' ? 'played' : 'watched');
  assert.equal(shown.rows.length, 24);
  assert.equal(shown.orders.some(order => order.kind === 'plan'), mode === 'calls');
  const quiet = await voltxRunner.run(setup, shown.orders, data);
  assert.equal(shown.checksum, quiet.checksum, 'the race on screen is the race without a picture');
  assert.deepEqual(shown.rows, quiet.rows);
  assert.deepEqual([shown.pole, shown.fastestLap], [quiet.pole, quiet.fastestLap]);
  console.log(name, track, 'checksum', shown.checksum, 'winner', shown.rows[0]!.entryId, 'orders', shown.orders.length);
}

try {
  await weekend('watched', 'voltx-hong-kong', 'watch');
  await weekend('played', 'voltx-bern', 'calls');
  assert.deepEqual(errors, []);
  console.log('VoltX race screen inside Motorsport World: watched and played weekends match the runner');
} finally {
  await browser.close();
  await server.close();
}
