// Saves the whole game on this device, so that its address also opens without internet (sw.js answers then).
// Only in the alpha's build (VITE_ALPHA): elsewhere <offline-copy> stays empty.
export const ALPHA = import.meta.env.VITE_ALPHA === '1';
const FILES = 'motorsport-world-files', STATE = 'motorsport-world-copy';
type Copy = { version: string; built: string; /** missing in copies from before the bar */ bar?: true; files: [path: string, bytes: number, key: string][] };
type State =
  | { at: 'checking' } | { at: 'impossible' }
  | { at: 'none' | 'old' | 'half'; size: number; error?: string; built?: string }
  | { at: 'saving'; done: number; size: number; update: boolean }
  | { at: 'saved'; built: string; online: boolean };

const base = new URL(import.meta.env.BASE_URL, location.href).href;
const marker = base + 'offline.json', address = (key: string) => base + '__saved/' + key;
let state: State = { at: 'checking' }, latest: Copy | undefined;
/** When this page was built, and whether a newer one is out. The page can be old without a saved copy too: a tab that stayed open. */
const mine = document.querySelector<HTMLMetaElement>('meta[name=built]')?.content ?? '';
const behind = () => !!latest && !!mine && latest.built > mine;
const shown = new Set<{ draw(): void }>();
const set = (next: State) => { state = next; for (const el of shown) el.draw(); };
const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1e6)) + ' MB';

const saved = async () => (await (await caches.open(STATE)).match(marker))?.json() as Promise<Copy | undefined>;
async function missing(copy: Copy) {
  const have = new Set((await (await caches.open(FILES)).keys()).map(r => r.url)), want = new Map<string, Copy['files'][number]>();
  for (const file of copy.files) if (!have.has(address(file[2]))) want.set(file[2], file);
  return [...want.values()];
}
const total = (files: Copy['files']) => files.reduce((sum, f) => sum + f[1], 0);

async function look() {
  if (state.at === 'saving') return;
  const copy = await saved();
  try {
    const reply = await fetch(marker + '?fresh=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!reply.ok) throw Error(String(reply.status));
    latest = await reply.json() as Copy;
  } catch { latest = undefined; }
  if ((state as State).at === 'saving') return;
  const plan = latest ?? copy;
  if (!plan) return set({ at: 'impossible' });
  const left = await missing(plan);
  if (copy && !left.length && copy.version === plan.version) return set({ at: 'saved', built: copy.built, online: !!latest });
  // The browser may have thrown files away. Without internet there is nothing to do about it but say so.
  if (!latest) return set({ at: 'half', size: total(left), error: 'Part of the saved copy is gone. Connect to the internet and save it again.' });
  set({ built: copy?.built, at: copy ? 'old' : left.length && total(left) < total(plan.files) * .97 ? 'half' : 'none', size: total(left) });
  // With such an early copy sw.js opens the newest page, whose careers the early version can't read. So bring it up to date at once.
  if (copy && !copy.bar) void save();
}

async function fetchFile([path, bytes, key]: Copy['files'][number], store: Cache) {
  for (let attempt = 1; ; attempt++) try {
    const reply = await fetch(base + path.split('/').map(encodeURIComponent).join('/') + '?fresh=' + key, { cache: 'no-store', signal: AbortSignal.timeout(120000) });
    if (!reply.ok) throw Error(path + ': ' + reply.status);
    const body = await reply.arrayBuffer();
    const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map(b => b.toString(16).padStart(2, '0')).join('');
    if (!key.startsWith(sum.slice(0, 24))) throw Error('A newer version came out while saving. Reload the page and save again.');
    await store.put(address(key), new Response(body, { headers: { 'Content-Type': reply.headers.get('Content-Type') ?? '', 'Content-Length': String(bytes) } }));
    return;
  } catch (error) {
    if (attempt === 4 || error instanceof DOMException && error.name === 'QuotaExceededError') throw error;
    await new Promise(done => setTimeout(done, 700 * attempt));
  }
}

async function save() {
  if (!latest || state.at === 'saving') return;
  const copy = latest, had = await saved();
  let left: Copy['files'] = [], failed: unknown;
  try {
    left = await missing(copy);
    const size = total(left), store = await caches.open(FILES);
    set({ at: 'saving', done: 0, size, update: !!had });
    // Ask the browser not to throw the copy, or the careers, away when the disk fills up.
    void navigator.storage?.persist?.().catch(() => false);
    const queue = [...left];
    let done = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let file; !failed && (file = queue.shift());) try {
        await fetchFile(file, store);
        set({ at: 'saving', done: done += file[1], size, update: !!had });
      } catch (error) { failed ??= error; }
    }));
    if (failed) throw failed;
    const lost = await missing(copy);
    if (lost.length) throw Error('This browser did not keep every file. Is the disk nearly full?');
    // From here on the game runs from this copy.
    await (await caches.open(STATE)).put(marker, new Response(JSON.stringify(copy), { headers: { 'Content-Type': 'application/json' } }));
    await tellWorker();
    const keep = new Set(copy.files.map(f => address(f[2])));
    for (const old of await store.keys()) if (!keep.has(old.url)) await store.delete(old);
    if (had) return location.reload();   // the page itself is still the old version
    set({ at: 'saved', built: copy.built, online: true });
  } catch (error) {
    console.error(error);
    const text = error instanceof Error ? error.name === 'QuotaExceededError' ? 'There is not enough free space on this device.' : error.message : String(error);
    set({ at: 'half', built: had?.built, size: total(await missing(copy).catch(() => left)), error: 'Saving stopped. ' + text });
  }
}
async function tellWorker() {
  const worker = (await navigator.serviceWorker.ready).active;
  if (!worker) throw Error('Reload the page and try again.');
  await new Promise<void>((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve();
    setTimeout(() => reject(Error('Reload the page and try again.')), 10000);
    worker.postMessage('changed', [port2]);
  });
}

const day = (built: string) => new Date(built).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
class OfflineCopy extends HTMLElement {
  connectedCallback() {
    shown.add(this);
    this.onclick = e => { if ((e.target as HTMLElement).closest('button')) { e.stopPropagation(); void save(); } };
    this.draw();
  }
  disconnectedCallback() { shown.delete(this); }
  draw() {
    const p = document.createElement('p'), s = state;
    const button = (label: string) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'main'; b.textContent = label; return b; };
    if (s.at === 'checking') p.textContent = 'Looking for a saved copy…';
    else if (s.at === 'impossible') p.textContent = 'This can’t be set up right now. Check the internet connection and reload the page.';
    else if (s.at === 'saving') {
      const bar = document.createElement('progress');
      bar.max = s.size; bar.value = s.done;
      p.append(bar, ` Saving, ${Math.floor(s.done / Math.max(1, s.size) * 100)}% of ${megabytes(s.size)}. Keep this page open.`);
    } else if (s.at === 'saved') {
      const strong = document.createElement('strong');
      strong.textContent = 'Ready to play without internet. ';
      p.append(strong, `This is the alpha of ${day(s.built)}${s.online ? ', the newest one' : ''}. Open the same address on the plane.`);
    } else {
      p.append(s.error ?? (s.at === 'old' ? 'A newer alpha is out. Your careers stay.' : s.at === 'half' ? 'The game is only partly saved on this device.' : 'Save the whole game on this device, and this address also opens on a plane.'), ' ');
      if (latest) p.append(button((s.at === 'old' ? 'Update, ' : s.at === 'half' ? 'Carry on, ' : 'Save the game, ') + megabytes(s.size)));
    }
    this.replaceChildren(p);
  }
}

/** Which version this is, on the first page. */
class AlphaVersion extends HTMLElement {
  connectedCallback() { shown.add(this); this.draw(); }
  disconnectedCallback() { shown.delete(this); }
  draw() {
    if (mine) this.textContent = `This is the alpha of ${day(mine)}${behind() ? `. A newer one is out, of ${day(latest!.built)}` : latest ? ', the newest one' : ''}.`;
  }
}
/** The bar at the foot of every page as long as a newer version is out. career.css hides it during a race. */
class NewVersion extends HTMLElement {
  #failed = '';
  #copy = false;                                          // a saved copy has to be updated, not only the page
  connectedCallback() {
    shown.add(this);
    this.setAttribute('role', 'status');
    this.onclick = e => {
      if (!(e.target as HTMLElement).closest('button')) return;
      if (this.#copy) void save(); else location.reload();
    };
    this.draw();
  }
  disconnectedCallback() { shown.delete(this); }
  draw() {
    const s = state, text = document.createElement('span'), button = document.createElement('button');
    button.type = 'button';
    if (s.at === 'half' && s.error) this.#failed = s.error;
    const updating = s.at === 'saving' && s.update, copy = this.#copy = s.at === 'old' || s.at === 'half' && !!s.built && !!latest;
    this.hidden = !(updating || copy || behind());
    if (this.hidden) return;
    if (updating) {
      const bar = document.createElement('progress');
      bar.max = s.size; bar.value = s.done;
      text.textContent = `Updating, ${Math.floor(s.done / Math.max(1, s.size) * 100)}% of ${megabytes(s.size)}. Keep this page open.`;
      return this.replaceChildren(text, bar);
    }
    if (copy) {
      text.textContent = `${this.#failed ? this.#failed + ' ' : ''}A newer alpha is out, of ${day(latest!.built)}. The one saved on this device is of ${day(s.built!)}. Your careers stay.`;
      button.textContent = `Update now, ${megabytes(s.size)}`;
    } else {
      text.textContent = `A newer alpha is out, of ${day(latest!.built)}. Your careers stay.`;
      button.textContent = 'Load it now';
    }
    this.replaceChildren(text, button);
  }
}

if (ALPHA) {
  customElements.define('offline-copy', OfflineCopy);
  customElements.define('alpha-version', AlphaVersion);
  customElements.define('new-version', NewVersion);
  document.body.append(document.createElement('new-version'));
  // A tab can stay open for days, above all on a tablet: look again when the player comes back to it, and now and then.
  let looked = Date.now();
  const again = () => {
    if (document.hidden || Date.now() - looked < 60000) return;
    looked = Date.now();
    void look().catch(console.error);
  };
  document.addEventListener('visibilitychange', again);
  setInterval(again, 600000);
  if (!('serviceWorker' in navigator) || !('caches' in globalThis)) set({ at: 'impossible' });
  else void navigator.serviceWorker.register(base + 'sw.js').then(look).catch(error => { console.error(error); void look().catch(() => set({ at: 'impossible' })); });
}
