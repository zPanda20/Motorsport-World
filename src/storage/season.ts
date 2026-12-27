import { newSeason, restore, snapshot, type Save, type Season } from '../world/season.ts';

export type SlotName = 'trial' | 'career' | 'years';
type Slot = { revision: number; save: Save };
const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('motorsport-world-c1', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('seasons');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function load(key: SlotName) {
  const db = await database;
  const slot = await new Promise<Slot | undefined>((resolve, reject) => {
    const read = db.transaction('seasons').objectStore('seasons').get(key);
    read.onsuccess = () => resolve(read.result);
    read.onerror = () => reject(read.error);
  });
  if (slot && slot.save.version !== ({ trial: 1, career: 2, years: 3 })[key]) throw Error('Wrong save version');
  return { revision: slot?.revision ?? 0, season: slot ? restore(slot.save) : newSeason() };
}

// Compare and write inside the same transaction. A stale racing tab may
// never undo a result or overwrite a season started in another tab.
export async function commit(season: Season, revision: number) {
  const key: SlotName = season.tour ? 'years' : season.career ? 'career' : 'trial';
  const db = await database;
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction('seasons', 'readwrite');
    const store = tx.objectStore('seasons');
    const prior = store.get(key);
    tx.oncomplete = () => resolve(revision + 1);
    tx.onabort = () => reject(tx.error ?? Error('Season changed in another tab. Reload before continuing.'));
    prior.onsuccess = () => {
      if ((prior.result?.revision ?? 0) !== revision) return tx.abort();
      store.put({ revision: revision + 1, save: snapshot(season) } satisfies Slot, key);
    };
  });
}
