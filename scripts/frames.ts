import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import type { Page } from 'playwright';

// Pause in the page as soon as the clock crosses the target. A screenshot on
// a software-rendered CI runner can otherwise consume several race seconds.
export async function pauseAt(page: Page, sec: number) {
  await page.evaluate(() => {
    const play = document.querySelector<HTMLButtonElement>('#play')!;
    if (play.textContent === 'Resume' || play.textContent === 'Start race') play.click();
  });
  await page.waitForFunction(s => {
    const t = document.querySelector('output')!.textContent!.match(/(\d+):(\d+\.\d+)/);
    if (!t) return false;
    const remaining = s - (+t[1] * 60 + +t[2]);
    const rate = document.querySelector<HTMLSelectElement>('nav select')!;
    if (remaining < 18 && +rate.value > 3) {
      rate.value = '3';
      rate.dispatchEvent(new Event('change'));
    }
    if (remaining > 0) return false;
    const play = document.querySelector<HTMLButtonElement>('#play')!;
    if (play.textContent === 'Pause') play.click();
    return true;
  }, sec, { timeout: 240000 });
  assert.equal(await page.innerText('#play'), 'Resume');
}

export async function motion(page: Page, label: string) {
  const renders = await page.evaluate(async () => {
    const play = document.querySelector<HTMLButtonElement>('#play')!;
    play.click();
    const canvas = document.querySelector('canvas')!;
    const sequence: string[] = [];
    // Opaque WebGL canvases can read back as solid black between draws.
    // Mixed races expose the last rendered clock. Older views use alpha.
    let last = canvas.dataset.raceTime;
    const sample = document.createElement('canvas').getContext('2d')!;
    for (let j = 0; j < 120 && sequence.length < 3; j++) {
      await new Promise<number>(resolve => requestAnimationFrame(resolve));
      if (last !== undefined) {
        if (last === canvas.dataset.raceTime) continue;
        last = canvas.dataset.raceTime;
        sequence.push(canvas.toDataURL('image/png').split(',')[1]);
        continue;
      }
      sample.drawImage(canvas, canvas.width / 2, canvas.height / 2, 1, 1, 0, 0, 1, 1);
      if (sample.getImageData(0, 0, 1, 1).data[3])
        sequence.push(canvas.toDataURL('image/png').split(',')[1]);
    }
    play.click();
    return sequence;
  });
  assert.equal(renders.length, 3);
  for (const [index, png] of renders.entries()) {
    assert.ok(png.length > 30000, 'Empty rendered frame');
    await writeFile('captures/' + label + '-' + index + '.png', Buffer.from(png, 'base64'));
  }

  assert.equal(new Set(renders).size, 3);
}

// Follow the overtaking car from six seconds before the change of order.
export async function watchClassPass(page: Page, circuit: string, group: 'lmp900' | 'gt1',
  number: number, change: number, shot: (name: string) => Promise<void>) {
  await page.selectOption('#classification', group);
  const clock = async () => Number(await page.locator('canvas[data-race-time]').getAttribute('data-race-time'));
  const original = await clock();
  await page.click('#class-pass');
  await page.waitForSelector('#play:enabled', { timeout: 420000 });
  assert.equal(await page.innerText('#play'), 'Resume');
  assert.equal(await page.inputValue('nav select'), '1');
  assert.ok((await page.innerText('#focus')).includes('Follow · #' + number + ' '));
  assert.ok((await page.innerText('#focus')).includes(group.toUpperCase()));
  const before = await clock();
  assert.ok(before > original && Math.abs(before + 6 - change) < 0.05, 'Unexpected approach at ' + before);
  await shot('class-approach');
  await pauseAt(page, before + 5);
  await motion(page, circuit + '-class');
  await shot('class-alongside');
  await pauseAt(page, before + 10);
  await shot('class-clear');
  await page.selectOption('#classification', '');
}
