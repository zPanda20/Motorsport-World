// Saved careers. The page uses IndexedDB, scripts and tests use memory. Same interface.
import type { Save, World } from '../universe/types.ts';
import { SAVE_VERSION } from '../universe/types.ts';
import { DATA } from '../universe/data/index.ts';
import { makeCtx } from '../universe/build.ts';
import { packRows } from '../universe/rows.ts';
import { modules } from '../universe/modules.ts';

export type SaveInfo = { id: string; name: string; saved: string; year: number; week: number; revision: number; version: number };
export type SaveStore = {
  list(): Promise<SaveInfo[]>;
  create(name: string, world: World): Promise<SaveInfo>;
  /** Refuses to overwrite a newer revision than the one this world came from. */
  write(id: string, world: World): Promise<SaveInfo>;
  load(id: string): Promise<World>;
  remove(id: string): Promise<void>;
  exportFile(id: string): Promise<Save>;
  importFile(save: Save): Promise<SaveInfo>;
};

/** Steps that bring an older save up to date, by the version they start from. None yet: version 1 is the first. */
const MIGRATIONS: Record<number, (world: World) => void> = {};

/** Bring a save up to date: older versions step by step, and any module that is new to it gets `init`. */
export function upgrade(save: Save): World {
  if (save?.format !== 'motorsport-world' || !save.world) throw Error('This is not a Motorsport World career');
  if (save.version > SAVE_VERSION) throw Error('This career was saved by a newer version of the game');
  const world = structuredClone(save.world);
  for (let v = save.version; v < SAVE_VERSION; v++) { MIGRATIONS[v]?.(world); world.version = v + 1; }
  // Careers from before old results were packed.
  for (const [id, rows] of Object.entries(world.history.results)) if (typeof rows !== 'string') world.history.results[id] = packRows(rows);
  const ctx = makeCtx(world, DATA);
  for (const def of DATA.series) world.series[def.id] ??= { id: def.id, opens: def.opens.from, cycleId: null, health: 70, entryIds: [] };
  for (const m of modules) if (world.modules[m.id] === undefined) { m.init?.(world, ctx); world.modules[m.id] ??= {}; }
  return world;
}
export const toSave = (name: string, world: World): Save => ({ format: 'motorsport-world', version: world.version, name, saved: new Date().toISOString(), world });
const info = (id: string, save: Save): SaveInfo => ({ id, name: save.name, saved: save.saved, year: save.world.date.year, week: save.world.date.week, revision: save.world.revision, version: save.version });
const newId = () => 'career-' + Date.now().toString(36) + '-' + Math.floor(performance.now() * 1000 % 1e6).toString(36);

// A line about each career is kept beside it: a long career is tens of megabytes, too much to read for a list or a check.
type Line = SaveInfo & { seed: number };
const lineOf = (id: string, save: Save): Line => ({ ...info(id, save), seed: save.world.seed });
type Backing = { lines(): Promise<Line[]>; line(id: string): Promise<Line | undefined>; get(id: string): Promise<Save | undefined>; put(id: string, save: Save): Promise<void>; del(id: string): Promise<void> };
function storeOn(db: Backing): SaveStore {
  const need = async (id: string) => { const s = await db.get(id); if (!s) throw Error('There is no saved career ' + id); return s; };
  return {
    list: async () => (await db.lines()).map(({ seed: _seed, ...line }): SaveInfo => line).sort((a, b) => b.saved.localeCompare(a.saved)),
    async create(name, world) { const id = newId(), save = toSave(name, world); await db.put(id, save); return info(id, save); },
    async write(id, world) {
      const old = await db.line(id);
      if (!old) throw Error('There is no saved career ' + id);
      if (old.seed === world.seed && old.revision > world.revision) throw Error('This career was saved from a newer state in another tab. Load it again.');
      const save = toSave(old.name, world); await db.put(id, save); return info(id, save);
    },
    load: async id => upgrade(await need(id)),
    remove: id => db.del(id),
    exportFile: need,
    async importFile(save) { const world = upgrade(save), id = newId(), copy = toSave(save.name ?? 'Imported career', world); await db.put(id, copy); return info(id, copy); },
  };
}

/** Saves that live as long as the process: for scripts and tests. They go through JSON, like real ones. */
export function memorySaves(): SaveStore {
  const map = new Map<string, string>();
  return storeOn({
    lines: async () => [...map].map(([id, text]) => lineOf(id, JSON.parse(text) as Save)),
    line: async id => { const text = map.get(id); return text ? lineOf(id, JSON.parse(text) as Save) : undefined; },
    get: async id => { const text = map.get(id); return text ? JSON.parse(text) as Save : undefined; },
    put: async (id, save) => { map.set(id, JSON.stringify(save)); },
    del: async id => { map.delete(id); },
  });
}

/** Saves in the browser's IndexedDB. Falls back to memory where there is none (private windows, tests). */
export function browserSaves(): SaveStore {
  if (typeof indexedDB === 'undefined') return memorySaves();
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('motorsport-world', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('careers'); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const LINE = 'line:';
  const tx = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const t = db.transaction('careers', mode), request = work(t.objectStore('careers'));
        // A write counts once the whole transaction is on disk: a full disk only shows up then.
        t.oncomplete = () => resolve(request.result);
        t.onabort = t.onerror = () => reject(t.error ?? request.error);
      });
    } finally { db.close(); }
  };
  const get = (id: string) => tx('readonly', s => s.get(id)) as Promise<Save | undefined>;
  const put = async (id: string, save: Save) => { await tx('readwrite', s => { s.put(lineOf(id, save), LINE + id); return s.put(save, id); }); };
  /** The line of a career, made now for one saved before there were lines. */
  const line = async (id: string): Promise<Line | undefined> => {
    const have = await tx('readonly', s => s.get(LINE + id)) as Line | undefined;
    if (have) return have;
    const save = await get(id);
    if (!save) return undefined;
    const made = lineOf(id, save);
    await tx('readwrite', s => s.put(made, LINE + id));
    return made;
  };
  return storeOn({
    async lines() {
      const keys = (await tx('readonly', s => s.getAllKeys()) as string[]).filter(k => !k.startsWith(LINE)), out: Line[] = [];
      for (const k of keys) { const l = await line(k); if (l) out.push(l); }
      return out;
    },
    line, get, put,
    del: async id => { await tx('readwrite', s => { s.delete(LINE + id); return s.delete(id); }); },
  });
}
