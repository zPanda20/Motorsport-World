// The game's own viewer as a race screen of the alpha world, in a real browser: an endurance
// race of a new career are watched to the flag and must hand back the result their runner gives without a picture.
//   npm run capture:endurance [endurance-asia-pacific|endurance-world]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import type { RaceScreenExit } from '../src/universe/screen.ts';
import { openRace } from '../src/universe/api.ts';
import { DATA } from '../src/universe/data/index.ts';
import { sampleWorld } from '../src/universe/sample.ts';
import { runners } from '../src/universe/runners.ts';

const only = process.argv[2];
const server = await createServer({ server: { port: 5197, strictPort: true }, logLevel: 'warn' });
await server.listen();
const base = 'http://localhost:5197/';
const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(600000);
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
await page.route(base + '__viewer-check.html', route => route.fulfill({
  contentType: 'text/html',
  body: `<!doctype html><title>Check</title><body style="margin:0"><div id="host" style="width:100vw;height:100vh"></div>
<script type="module">
import { raceScreens } from '/src/view/raceScreens.ts';
window.openRace = async (ticket, data) => { window.exit = null; const screen = await raceScreens[ticket.screen](); window.exit = await screen.open(ticket, document.getElementById('host'), { data }); };
</script>`,
}));
await mkdir('captures', { recursive: true });

const world = sampleWorld('new');
try {
  for (const seriesId of ['endurance-asia-pacific', 'endurance-world']) {
    if (only && only !== seriesId) continue;
    const event = world.calendar.find(e => e.seriesId === seriesId && (e.status = 'open') && openRace(world, e.id, 'watch').setup.weather === 'dry');
    assert.ok(event, 'no ' + seriesId + ' event in a new career');
    // The check does not play the weeks before it.
    event.status = 'open';
    const ticket = openRace(world, event.id, 'watch');
    const series = DATA.series.find(s => s.id === seriesId)!;
    assert.equal(ticket.screen, series.screen);
    const runner = runners.find(r => r.id === series.runner)!;
    assert.ok(runner.canRun(ticket.setup, DATA), seriesId + ' cannot run ' + ticket.setup.trackId);
    console.log(seriesId, ticket.setup.trackId, ticket.setup.entries.length, 'cars');
    const expected = await runner.run(ticket.setup, [], DATA);
    console.log('background race done');

    await page.goto(base + '__viewer-check.html');
    await page.waitForFunction(() => 'openRace' in window);
    await page.evaluate(([t, d]) => void (window as never as { openRace(t: unknown, d: unknown): void }).openRace(t, d), [ticket, DATA] as const);
    const frame = (await (await page.waitForSelector('iframe')).contentFrame())!;
    const tell = setInterval(() => void frame.locator('output').first().textContent().then(t => console.log('  ' + t, errors.slice(-2))).catch(() => {}), 20000);
    await frame.waitForFunction(() => !document.querySelector<HTMLButtonElement>('#play')?.disabled || /failed/.test(document.querySelector('output')?.textContent ?? ''));
    assert.doesNotMatch(await frame.locator('output').first().textContent() ?? '', /failed/);
    clearInterval(tell);
    await frame.selectOption('nav select', '30');
    await frame.click('#play');
    if (await frame.locator('#classification').count()) await frame.selectOption('#classification', { index: 2 });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `captures/viewer-${seriesId}.png` });
    await frame.waitForFunction(() => /result/.test(document.querySelector('#leave')?.textContent ?? ''));
    await page.screenshot({ path: `captures/viewer-${seriesId}-finish.png` });
    await frame.click('#leave');
    await page.waitForFunction(() => (window as never as { exit: unknown }).exit);
    const exit = await page.evaluate(() => (window as never as { exit: RaceScreenExit }).exit);
    assert.ok(exit.result, 'no result from the screen');
    assert.equal(exit.result.source, 'watched');
    assert.equal(exit.result.checksum, expected.checksum, seriesId + ': the watched race differs from the background one');
    assert.deepEqual(exit.result.rows, expected.rows);
    assert.equal(await page.locator('iframe').count(), 0);
    console.log(JSON.stringify({ series: seriesId, track: ticket.setup.trackId, cars: ticket.setup.entries.length,
      winner: exit.result.rows[0].entryId, checksum: exit.result.checksum }));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
