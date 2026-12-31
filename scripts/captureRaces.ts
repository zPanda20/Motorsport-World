// A race of every series, opened from a career in a real browser on the build in dist/ (npm run build:alpha):
// the player's team makes a call, the race is left early, and the world must finish it and show the result.
//   npm run capture:races [-- gp1 stock] [--wet] [--watch] [--finish] [--staff=20]     --staff: the staff run it after so many seconds on its page
//     --finish stays to the flag at the viewer's highest speed
import assert from 'node:assert/strict';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { chromium } from 'playwright';
import { newWorld, openRace } from '../src/universe/api.ts';
import type { World } from '../src/universe/types.ts';
import { toSave } from '../src/storage/careers.ts';

const flag = (name: string) => process.argv.includes('--' + name), wet = flag('wet'), finish = flag('finish'), staff = process.argv.find(a => a.startsWith('--staff='))?.slice(8);
const named = process.argv.slice(2).filter(a => !a.startsWith('--'));
const all = ['gp1', 'r500', 'stock', 'endurance-world', 'endurance-europe', 'gt3-world', 'rallyx-europe', 'voltx'];
const port = 7100 + Math.floor(Math.random() * 500), root = '/Motorsport-World/alpha/', base = `http://127.0.0.1:${port}${root}`;
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = createServer((request, response) => {
  let path = decodeURIComponent(new URL(request.url!, base).pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = 'dist/' + path.slice(root.length);
  if (!path.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1');

const start = Number(process.env.START ?? 2015);
const fresh = newWorld({ seed: Number(process.env.SEED ?? 7), name: 'Racer', mode: 'spectator', start });
/** The world in the week of a series' first race (its first wet one), with a team from the middle of the grid as the player's. */
function eve(series: string): [World, string, string] | undefined {
  const world = structuredClone(fresh);
  for (const event of world.calendar.filter(e => e.seriesId === series).sort((a, b) => a.week - b.week)) {
    const before = event.status;
    event.status = 'open';
    const { setup } = openRace(world, event.id, 'watch');
    if (wet === (setup.weather === 'dry')) { event.status = before; continue; }
    world.date.week = event.week;
    if (!flag('watch')) { world.player.mode = 'owner'; world.player.orgIds = [setup.entries[setup.entries.length >> 1].orgId]; }
    return [world, event.id, `${setup.trackId}, ${setup.entries.length} cars, ${setup.weather}`];
  }
}

await mkdir('captures', { recursive: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--enable-unsafe-swiftshader', '--no-sandbox'] });
let failed = 0;
for (const id of named.length ? named : all) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } }), page = await context.newPage();
  page.setDefaultTimeout(Number(process.env.WAIT ?? 150) * 1000);
  const errors: string[] = [], t0 = Date.now(), tag = id + (wet ? '-wet' : '');
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text() + ' ' + m.location().url); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const since = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
  try {
    const found = eve(id);
    if (!found) { console.log(id, 'has no such race in', start); continue; }
    const [world, eventId, about] = found;
    await page.goto(base + '#saves');
    await page.locator('[data-import]').setInputFiles({ name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(toSave('Eve of ' + id, world))) });
    await page.locator('.bar').waitFor();
    await page.evaluate(to => { location.hash = to; }, 'race/' + eventId);
    await page.locator('.choices button').first().waitFor();
    const offers = await page.locator('.choices button').allTextContents(), choice = offers[0];
    if (!staff) assert.notEqual(offers.length, 1, 'cannot be watched: ' + await page.locator('.choices').textContent());
    const notes: string[] = [];
    if (staff) await page.waitForTimeout(Number(staff) * 1000);
    await page.locator('.choices button')[staff ? 'last' : 'first']().click();
    if (staff) notes.push('staff, after ' + staff + ' s on the page');
    else if (id.startsWith('rallyx')) {
      if (choice.includes('calls')) {
        const skip = page.locator('.rxe button', { hasText: 'Skip to my next race' });
        if (await skip.count()) { await skip.click(); await page.locator('.rxe fieldset').first().waitFor(); }
        await page.locator('.rxe select').first().selectOption('late');
        notes.push(await page.locator('.rxe fieldset').count() + ' cars to call');
      }
      await page.locator('.rxe button', { hasText: 'Watch this race' }).click();
      await page.frameLocator('iframe').locator('canvas').first().waitFor();
      await page.waitForTimeout(25000);
      await page.screenshot({ path: `captures/races-${tag}.png` });
      // The heat can only be left through its result; the event is left from its own page.
      await page.reload();
      await page.locator('[data-open]').first().click();
      await page.locator('.bar').waitFor();
      await page.evaluate(to => { location.hash = to; }, 'race/' + eventId);
      await page.locator('.choices button').first().click();
      await page.locator('.rxe button', { hasText: 'Leave the event' }).click();
    } else {
      const frame = page.frameLocator('iframe');
      await frame.locator('canvas').first().waitFor();
      if (id === 'voltx') {
        await page.waitForTimeout(12000);
        await page.screenshot({ path: `captures/races-${tag}.png` });
        await page.mouse.move(600, 500);                     // its buttons fade while the mouse rests
        await page.mouse.move(640, 520);
        await frame.locator('#menu').click();
      } else {
        await frame.locator('#play:enabled').waitFor();
        notes.push('ready after ' + since());
        const speeds = await frame.locator('nav select').first().locator('option').evaluateAll(o => o.map(x => (x as HTMLOptionElement).value));
        await frame.locator('nav select').first().selectOption(speeds.at(-1)!);
        await frame.locator('#play').click();
        await page.waitForTimeout(5000);
        if (choice.includes('calls')) {
          const calls = frame.locator('#calls button:enabled');
          notes.push(await calls.count() + ' call buttons');
          await calls.first().click();
          await page.waitForTimeout(3000);
        }
        await page.screenshot({ path: `captures/races-${tag}.png` });
        if (finish) await frame.locator('#leave', { hasText: 'result' }).waitFor({ timeout: 900000 });
        await frame.locator('#leave').click();
      }
    }
    const left = Date.now();
    await page.locator('.stage, header').first().waitFor();
    await page.locator('.board').waitFor();
    notes.push('result ' + ((Date.now() - left) / 1000).toFixed(1) + (staff ? ' s after the click' : ' s after leaving'));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `captures/races-${tag}-result.png` });
    const rows = await page.locator('.board tbody tr').count(), mine = await page.locator('.board tr.mine').count();
    assert.ok(rows > 10, rows + ' rows in the result');
    if (!flag('watch')) assert.ok(mine > 0, 'the own team is not in the result');
    assert.deepEqual(errors, []);
    console.log(`${id}: ok (${about}; ${staff ? offers.at(-1) : choice}; ${notes.join('; ')}; ${rows} rows, ${mine} own) in ${since()}`);
  } catch (error) {
    failed++;
    console.log(`${id}: FAILED after ${since()}: ${(error as Error).message.split('\n').slice(0, 4).join(' ')}`, errors.slice(0, 5));
    await page.screenshot({ path: `captures/races-${tag}-failed.png` }).catch(() => {});
  }
  await context.close();
}
await browser.close();
server.close();
if (failed) process.exitCode = 1;
