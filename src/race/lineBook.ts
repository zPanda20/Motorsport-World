// The racing lines of every series and track, worked out ahead of time (npm run lines). An entry is found by a code
// for the road and the car, so a line that is not here, or no longer fits, is simply worked out as before: slower, never wrong.
import type { LineBook } from 'race-manager-3d-engine';

const known = new Map<string, Uint8Array>();
let loading: Promise<LineBook> | undefined;

/** The book itself. One file for all, read once by each worker. */
export function lineBook(): Promise<LineBook> {
  return loading ??= (async () => {
    let entries: Record<string, string>;
    if (import.meta.env) {
      const url = (await import('../../content/lines.json?url')).default;
      const response = await fetch(url);
      entries = response.ok ? await response.json() : {};
    } else {
      const { readFile } = await import(/* @vite-ignore */ 'node:' + 'fs/promises');
      entries = JSON.parse(await readFile(new URL('../../content/lines.json', import.meta.url), 'utf8'));
    }
    for (const [key, moves] of Object.entries(entries)) known.set(key, Uint8Array.from(atob(moves), c => c.charCodeAt(0)));
    return { get: (key: string) => known.get(key) };
  })().catch(error => { console.warn('No stored racing lines:', error); return { get: () => undefined }; });
}
