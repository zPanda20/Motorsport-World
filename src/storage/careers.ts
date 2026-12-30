// Saved careers. The page uses IndexedDB, scripts and tests use memory. Same interface.
import type { Save, World } from '../universe/types.ts';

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
