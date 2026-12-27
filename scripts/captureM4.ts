import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { restore, type Save } from '../src/world/season.ts';
import { decisions, type Plan, type Role } from '../src/world/career.ts';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors: string[] = [];
const observed = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(e.message));
page.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url()); });
page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url()); });
page.on('dialog', d => d.accept());
await mkdir('captures', { recursive: true });
const shot = (name: string) => page.screenshot({ path: 'captures/m4-' + name + '.png' });
const ready = (selector: string) => page.waitForSelector('.championship:not([inert]) ' + selector, { timeout: 360000 });
const saved = (key = 'career') => page.evaluate(key => new Promise<{ revision: number; save: Save }>((resolve, reject) => {
  const r = indexedDB.open('motorsport-world-c1');
  r.onsuccess = () => {
    const db = r.result;
    const read = db.transaction('seasons').objectStore('seasons').get(key);
    read.onsuccess = () => { db.close(); resolve(read.result); };
    read.onerror = () => reject(read.error);
  };
}), key);

const scenarios: [Role, Plan][] = [
  ['factory', { factory: 'back' }], ['independent', { supplier: 'mazda', customer: 'coach' }],
  ['manufacturer', { support: 'works' }], ['spectator', {}],
];
try {
  await page.goto(new URL('?m3', url).href);
  await page.click('#new-24');
  await page.waitForSelector('h1:text-matches("24 cars")');
  const legacy = await saved('trial');
  await page.goto(new URL('?m4', url).href);
  await ready('#start-factory');
  await shot('start');
  for (const [role, plan] of scenarios) {
    if (await page.locator('#change-career').count()) await page.click('#change-career');
    await page.click('#start-' + role);
    await ready('#commit');
    const initial = await saved();
    assert.equal(initial.save.version, 2);
    assert.equal(initial.save.career.role, role);
    assert.equal(await page.locator('#next').count(), 0);
    // Ask the real simulation worker to commit a rival's choice. It must look
    // up the employer in the save even when a message claims a different role.
    const rejection = await page.evaluate(({ workerUrl, revision, role }) => new Promise<string>((resolve, reject) => {
      const worker = new Worker(workerUrl, { type: 'module' });
      worker.onmessage = e => { worker.terminate(); resolve(e.data.error); };
      worker.onerror = e => reject(e.message);
      worker.postMessage({ type: 'plan', revision, role: 'factory',
        plan: role === 'factory' ? { support: 'works' } : { factory: 'request' } });
    }), { workerUrl: page.workers()[0].url(), revision: initial.revision, role });
    assert.match(rejection, /authority/);
    assert.deepEqual(await saved(), initial);
    for (const [key, value] of Object.entries(plan)) await page.selectOption('#' + key, value);
    await shot(role + '-plan');
    await page.click('#commit');
    await ready('#weekend');
    const frozen = await saved();
    await page.reload();
    await ready('#weekend');
    assert.deepEqual(await saved(), frozen);
    await page.selectOption('#report-view', 'manufacturer');
    assert.equal(await page.locator('#commit').count(), 0);
    assert.deepEqual(await saved(), frozen);
    await page.click(role === 'manufacturer' ? '#auto' : '#weekend');
    await ready('#report table');
    const result = await saved();
    const s = restore(result.save);
    assert.equal(s.log.length, role === 'manufacturer' ? 15 : 5);
    assert.equal(s.career!.role, role);
    assert.deepEqual(s.career!.plans[0], plan);
    assert.equal(s.standings.payments.length, s.log.length / 5 * 54);
    if (role === 'independent') assert.equal(await page.locator('#supplier').count(), 0);
    const reportRows = { factory: 3, independent: 2, manufacturer: 5, spectator: 5 };
    assert.equal(await page.locator('#report tbody tr').count(), reportRows[role]);
    await shot(role);
    const checksums = s.log.filter(r => r.checksum).map(r => r.checksum);
    const choices = decisions(s.career!, s.standings.payments);
    observed.push({ role, checksums, choices });
    console.log(role, checksums.join(' '), choices.at(-1)!.after);
    const reference = JSON.parse(await readFile('docs/evidence/m4-roles.json', 'utf8'))
      .find((r: { role: Role }) => r.role === role);
    assert.deepEqual(checksums, reference.weekends.flatMap((w: { checksums: string[] }) => w.checksums));
    assert.deepEqual(choices, reference.choices);
    await page.reload();
    await ready('#report table');
    assert.deepEqual(await saved(), result);
    if (role === 'independent') {
      await page.selectOption('#session', 'feature');
      await page.click('#replay');
      await page.waitForSelector('#play:enabled', { timeout: 120000 });
      assert.match(page.url(), /[?&]m4&watch=/);
      const mia = page.locator('#rows button').filter({ hasText: 'Mia Koch' });
      assert.match(await mia.innerText(), /mazda/i);
      await mia.click();
      await shot('grid');
      await page.click('#play');
      let previous = '';
      for (let i = 0; i < 3; i++) {
        await page.waitForFunction(prev => {
          const status = document.querySelector('output')!.textContent!;
          const t = status.match(/(\d+):(\d+\.\d+)/);
          return t && +t[1] * 60 + +t[2] > 5 && status !== prev;
        }, previous);
        await shot('motion-' + i);
        previous = await page.innerText('output');
      }
      await page.click('a:text-is("Championship")');
      await ready('#report table');
      assert.deepEqual(await saved(), result);
    }
    assert.deepEqual(await saved('trial'), legacy);
  }
  assert.deepEqual(errors, []);
} catch (err) {
  await shot('failure');
  console.error(await page.locator('body').innerText().then(t => t.slice(0, 370)), errors);
  throw err;
} finally {
  await writeFile('captures/m4-browser.json', JSON.stringify({ browser: browser.version(), observed, errors }, null, 2));
  await browser.close();
}
