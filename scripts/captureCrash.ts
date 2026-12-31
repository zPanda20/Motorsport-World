// Pictures of a huge crash in the multi-class trial, for a look on a phone: frames and a short film.
//   npx vite --port 5173 &   then   tsx scripts/captureCrash.ts [seed=51] [at=150.6] [car=29] [name=le-mans]
// The times of a seed's crashes come from the race itself: run it once and read the "crash" events.
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { pauseAt } from './frames.ts';

const opt = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const seed = opt.seed ?? '51', at = Number(opt.at ?? 150.6), car = opt.car === 'tv' ? null : Number(opt.car ?? 29), name = opt.name ?? 'le-mans';
const track = opt.track ?? 'le-mans', seconds = Number(opt.seconds ?? 16), fps = Number(opt.fps ?? 30);
const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.setDefaultTimeout(240000);
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
try {
  await page.goto(`http://127.0.0.1:5173/?mixed=setup&track=${track}&size=40&laps=5&seed=${seed}`);
  await page.click('#load-mixed');
  await page.waitForSelector('#play:enabled');
  // The same race with tyre barriers and huge crashes.
  await page.goto(page.url() + '&crashes=' + (opt.crashes ?? 3));
  await page.waitForSelector('#play:enabled');
  await page.selectOption('nav select', '30');
  await pauseAt(page, at - 4);
  if (car !== null) await page.locator('#rows button').nth(car).click();
  await page.selectOption('nav select', '1');
  const dir = 'captures/crash-' + name;
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  // Thirty pictures for every race second, so the film is smooth: the page is paused for each, so a slow machine films as well as a fast one.
  for (let i = 0; i < seconds * fps; i++) {
    await pauseAt(page, at - 3 + i / fps);
    await page.screenshot({ path: `${dir}/${String(i).padStart(3, '0')}.png` });
  }
  console.log(await page.innerText('#caution').catch(() => ''), '·', await page.innerText('output'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', dir + '/%03d.png', '-pix_fmt', 'yuv420p', `captures/crash-${name}.mp4`]);
  await writeFile(dir + '/errors.json', JSON.stringify(errors, null, 1));
  console.log('captures/crash-' + name + '.mp4', errors.length ? errors.slice(0, 3) : 'no page errors');
} finally { await browser.close(); }
