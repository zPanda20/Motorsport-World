// Films the same stretch of a race twice, with the engine's own camera glide
// and with the steady camera, on a 60 Hz screen that drops the same pictures
// both times. `npm run capture:jitter -- http://127.0.0.1:5173/` after `npm run dev`;
// it writes captures/jitter-plain and captures/jitter-steady, which ffmpeg joins.
import { mkdir, copyFile, rm } from 'node:fs/promises';
import { chromium, type Page } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const from = Number(process.argv[3] ?? 150), seconds = Number(process.argv[4] ?? 16);
const race = '?mixed=race&track=le-mans&format=mixed&model=audi&gt=viper&seed=27&size=40&laps=5&control=auto';
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader'] });

// The page draws when asked to, and is told how long each picture took.
function manualFrames() {
  let queue: FrameRequestCallback[] = [], now = 0;
  window.requestAnimationFrame = cb => queue.push(cb);
  Object.assign(window, { frame(ms: number) {
    now += ms;
    const run = queue;
    queue = [];
    for (const cb of run) cb(now);
    return Number(document.querySelector('canvas')?.dataset.raceTime ?? 0);
  } });
}
const frame = (page: Page, ms: number) => page.evaluate(n => (window as unknown as { frame(ms: number): number }).frame(n), ms);

for (const camera of ['plain', 'steady']) {
  const dir = 'captures/jitter-' + camera;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(240000);
  page.on('pageerror', e => { throw e; });
  await page.addInitScript(manualFrames);
  await page.goto(new URL(race + '&camera=' + camera, url).href);
  while (await page.locator('#play').isDisabled()) { await frame(page, 16); await page.waitForTimeout(200); }
  await page.selectOption('nav select', '12');
  await page.click('#play');
  // The same pictures on the way there, so both films show the same shots.
  // Slowly enough that the race is always simulated ahead of the picture.
  for (let i = 0; i < (from - 2) / 0.6; i++) { await frame(page, 50); await page.waitForTimeout(60); }
  await page.selectOption('nav select', '1');
  for (let i = 0; i < 120; i++) await frame(page, 1000 / 60);
  await page.addStyleTag({ content: 'aside, footer { display: none !important } canvas { position: fixed; inset: 0; width: 100vw; height: 100vh }' });
  // A screen's beat is 1/60 s. Now and then a picture misses one or two beats.
  let state = 2024, late = 0, last = '';
  const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  for (let beat = 0, waited = 1; beat < seconds * 60; beat++, waited++) {
    const file = dir + '/' + String(beat).padStart(5, '0') + '.jpg';
    if (late > 0) { late--; await copyFile(last, file); continue; }
    await frame(page, waited * 1000 / 60);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
    last = file;
    waited = 0;
    const roll = random();
    late = roll < 0.02 ? 2 : roll < 0.12 ? 1 : 0;
  }
  console.log(camera, await frame(page, 0), await page.innerText('#focus'));
  await page.close();
}
await browser.close();
