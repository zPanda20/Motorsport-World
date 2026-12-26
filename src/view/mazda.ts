import { setup } from '../race/grid.ts';
import { loadField } from './factory.ts';

export async function loadMazda() {
  return (await loadField([setup.entries[0]]))[0];
}
