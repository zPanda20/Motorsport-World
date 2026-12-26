import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { RaceSummary } from '../src/race/protocol.ts';
import { prepareContext } from '../src/race/context.ts';
import { strategyRules } from '../src/rules/c1/management.ts';
import { replayOrders } from '../src/race/session.ts';

export async function checkStrategy(page: Page, log: string[], shot: (name: string) => Promise<void>,
    pauseAt: (goal: string | number) => Promise<void>) {
  const speed = page.locator('nav select');
  const team = page.locator('#team');
  assert.equal(await team.inputValue(), '');
  for (const model of ['mazda','peugeot','volvo','lamborghini']) {
    await team.selectOption(model);
    assert.equal(await page.locator('#orders .choices').count(), 3);
  }
  for (const [i, pace] of ['save','balanced','push'].entries()) {
    await page.selectOption('#pace-' + (63 + i), pace);
    await page.selectOption('#stop-' + (63 + i), '1');
  }
  await shot('m2-grid');
  await speed.selectOption('30');
  await pauseAt(84);
  assert(await team.isDisabled());
  await page.locator('#rows button').filter({ hasText: '#65' }).click();
  await speed.selectOption('6');
  await pauseAt(105);
  await shot('m2-entry');
  await pauseAt(117);
  await speed.selectOption('1');
  // Optional evidence from the rendered WebGL canvas. No camera or
  // simulation overrides are needed to record the shared stop.
  const clip = process.env.PIT_CLIP === '1' ? await page.evaluateHandle(() => {
    const stream = document.querySelector('canvas')!.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const parts: Blob[] = [];
    recorder.ondataavailable = e => parts.push(e.data);
    recorder.start();
    return () => new Promise<string>(resolve => {
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(new Blob(parts, { type: 'video/webm' }));
      };
      recorder.stop();
    });
  }) : null;
  await pauseAt(123.6);
  const state = page.locator('#state-65');
  console.log('Queue', await state.innerText());
  assert.match(await state.innerText(), /Queued/);
  await shot('m2-queue');
  await pauseAt(128);
  assert.match(await state.innerText(), /Changing tyres/);
  await shot('m2-service');
  await pauseAt(132);
  if (clip) {
    const encoded = await clip.evaluate(stop => stop());
    await writeFile('captures/m2-pit.webm', Buffer.from(encoded, 'base64'));
    await clip.dispose();
  }
  await pauseAt(140);
  for (let i = 0; i < 5; i++) {
    await pauseAt(141 + i * 0.8);
    await shot('m2-exit-' + i);
  }
  assert(await page.locator('#stop-65').isDisabled());
  await page.selectOption('#pace-65', 'balanced');
  await page.selectOption('#pace-65', 'save');
  await page.selectOption('#pace-63', 'push');
  await page.selectOption('#pace-63', 'auto');
  await pauseAt(146);
  assert.match(await state.innerText(), /save/);
  assert.match(await page.innerText('#strategy-notice'), /Accepted/);
  await shot('m2-live');
  await page.click('#tv');
  await speed.selectOption('30');
  await page.click('#play');
  await page.locator('#debrief').waitFor({ timeout: 240000 });
  await shot('m2-results');
  const line = log.find(l => l.startsWith('info M2 result '));
  assert(line, 'Missing classification');
  const result: RaceSummary = JSON.parse(line.slice('info M2 result '.length));
  assert.equal(result.orders?.length, 5);
  assert.equal(result.team, 'lamborghini');
  assert.equal(result.classification.filter(c => c.status === 'finished').length, 12);
  assert.deepEqual(replayOrders(await prepareContext(strategyRules), result), result);
  console.log('Matched all 12 results and live orders', result.checksum);
}
