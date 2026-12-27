import { newSeason, restore, snapshot, type Save, type Season } from '../world/season.ts';

import type { RoundSlot } from './overlap.ts';
export type SlotName = 'trial' | 'career' | 'years';
type Slots = Record<SlotName, Save> & { overlap: RoundSlot };
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('motorsport-world-c1', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('seasons');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function readSlot<K extends keyof Slots>(key: K) {
  const db = await database;
  return new Promise<{ revision: number; save: Slots[K] } | undefined>((resolve, reject) => {
    const read = db.transaction('seasons').objectStore('seasons').get(key);
    read.onsuccess = () => resolve(read.result);
    read.onerror = () => reject(read.error);
  });
}

export async function load(key: SlotName) {
  const slot = await readSlot(key);
  if (slot && slot.save.version !== ({ trial: 1, career: 2, years: 3 })[key]) throw Error('Wrong save version');
  return { revision: slot?.revision ?? 0, season: slot ? restore(slot.save) : newSeason() };
}

// Compare and write inside the same transaction. A stale racing tab may
// never undo a result or overwrite a season started in another tab.
export async function commit(season: Season, revision: number) {
  const key: SlotName = season.tour ? 'years' : season.career ? 'career' : 'trial';
  return writeSlot(key, snapshot(season), revision);
}

export async function writeSlot<K extends keyof Slots>(key: K, save: Slots[K], revision: number) {
  const db = await database;
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction('seasons', 'readwrite');
    const store = tx.objectStore('seasons');
    const prior = store.get(key);
    tx.oncomplete = () => resolve(revision + 1);
    tx.onabort = () => reject(tx.error ?? Error('Season changed in another tab. Reload before continuing.'));
    prior.onsuccess = () => {
      if ((prior.result?.revision ?? 0) !== revision) return tx.abort();
      store.put({ revision: revision + 1, save }, key);
    };
  });
}
