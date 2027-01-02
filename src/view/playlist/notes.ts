// What is said and drawn during the playlist. It stays in this browser (IndexedDB) until it is saved as a file.
/** When and where something was said or drawn. `clock` is what the race's own screen shows: the lap and the time. */
export type Stamp = { race: string; at: number; clock: string };
export type Note = Stamp & ({ kind: 'text'; text: string } | { kind: 'picture'; blob: Blob } | { kind: 'voice'; take: string; blob: Blob });

let db: Promise<IDBDatabase> | undefined;
const open = () => db ??= new Promise((resolve, reject) => {
  const ask = indexedDB.open('motorsport-world-playlist', 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore('notes', { autoIncrement: true });
  ask.onsuccess = () => resolve(ask.result);
  ask.onerror = () => reject(ask.error);
});
async function notes<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await open()).transaction('notes', mode), request = work(tx.objectStore('notes'));
  return new Promise<T>((resolve, reject) => { tx.oncomplete = () => resolve(request.result); tx.onerror = tx.onabort = () => reject(tx.error); });
}
export const keep = (note: Note) => notes('readwrite', s => s.add(note));
export const all = () => notes<Note[]>('readonly', s => s.getAll());
export const forget = () => notes('readwrite', s => s.clear());

// ── the voice ──
/** Chrome's own listening: words as they are spoken, but the sound goes to Google for it. Not in TypeScript's list of the browser. */
type Listener = { lang: string; continuous: boolean; interimResults: boolean; start(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const Listening = (globalThis as { webkitSpeechRecognition?: new () => Listener }).webkitSpeechRecognition;
export const canListen = Boolean(Listening);

export type Voice = { /** A new recording, for the next race. */ cut(): void; stop(): void; level(): number };
/** Records the microphone, one recording for each race, and if wanted writes down what is said. */
export async function listen(o: { write: boolean; stamp(): Stamp; heard(text: string): void; trouble(text: string): void }): Promise<Voice> {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  let recorder: MediaRecorder | undefined, over = false;
  const cut = () => {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    const from = o.stamp(), take = from.race + '-' + from.at;
    recorder = new MediaRecorder(mic, { audioBitsPerSecond: 24000 });
    // In pieces of ten seconds, so that a closed tab loses no more than that.
    recorder.ondataavailable = e => { if (e.data.size) keep({ ...from, kind: 'voice', take, blob: e.data }).catch(error => o.trouble('Voice not saved: ' + error)); };
    recorder.start(10000);
  };
  cut();
  mic.getAudioTracks()[0]!.onended = () => { if (!over) o.trouble('The microphone stopped'); };
  const sound = new AudioContext(), meter = sound.createAnalyser(), wave = new Uint8Array(meter.fftSize = 512);
  sound.createMediaStreamSource(mic).connect(meter);

  let ear: Listener | undefined;
  if (o.write && Listening) {
    ear = new Listening();
    Object.assign(ear, { lang: 'en-US', continuous: true, interimResults: true });
    let began: Stamp | undefined, pause = 200;
    ear.onresult = e => {
      began ??= o.stamp();                                // the moment the sentence began, not the one it ended
      pause = 200;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i]![0]!.transcript.trim();
        if (text) o.heard(text);
        if (!e.results[i]!.isFinal) continue;
        if (text) keep({ ...began!, kind: 'text', text }).catch(error => o.trouble('Words not saved: ' + error));
        began = undefined;
        if (i < e.results.length - 1) began = o.stamp();
      }
    };
    ear.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      pause = 5000;
      o.trouble('Your voice is recorded, but not written down (' + e.error + ')');
    };
    // Chrome stops listening after a silence, and about once a minute.
    ear.onend = () => { if (!over) setTimeout(() => { if (!over) try { ear!.start(); } catch { /* still on */ } }, pause); };
    ear.start();
  }
  return {
    cut,
    stop() { over = true; ear?.abort(); if (recorder?.state !== 'inactive') recorder?.stop(); mic.getTracks().forEach(t => t.stop()); void sound.close(); },
    level() { meter.getByteTimeDomainData(wave); return wave.reduce((most, v) => Math.max(most, Math.abs(v - 128)), 0) / 128; },
  };
}

// ── the files ──
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
/** A zip that squeezes nothing: pictures and sound are small already. Names are plain ASCII. */
export function zip(files: [name: string, data: Uint8Array<ArrayBuffer>][], now = new Date()) {
  const fields = (...list: [bytes: 2 | 4, value: number][]) => {
    const view = new DataView(new ArrayBuffer(list.reduce((n, [bytes]) => n + bytes, 0)));
    let to = 0;
    for (const [bytes, value] of list) { if (bytes === 2) view.setUint16(to, value, true); else view.setUint32(to, value, true); to += bytes; }
    return new Uint8Array(view.buffer);
  };
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, day = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
  const parts: Uint8Array<ArrayBuffer>[] = [], index: Uint8Array<ArrayBuffer>[] = [];
  const size = (list: Uint8Array[]) => list.reduce((n, p) => n + p.length, 0);
  let at = 0;
  for (const [name, bytes] of files) {
    let crc = -1;
    for (const byte of bytes) crc = TABLE[(crc ^ byte) & 255]! ^ crc >>> 8;
    const title = new TextEncoder().encode(name);
    const about = [[2, 10], [2, 0], [2, 0], [2, time], [2, day], [4, ~crc >>> 0], [4, bytes.length], [4, bytes.length], [2, title.length], [2, 0]] as [2 | 4, number][];
    index.push(fields([4, 0x02014b50], [2, 10], ...about, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), title);
    const head = fields([4, 0x04034b50], ...about);
    parts.push(head, title, bytes);
    at += head.length + title.length + bytes.length;
  }
  return new Blob([...parts, ...index, fields([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size(index)], [4, at], [2, 0])], { type: 'application/zip' });
}

/** The notes as one zip (what was said, with the pictures) and the recordings as another, which is much larger. */
export async function pack(list: Note[], races: readonly { id: string; n: number; track: string; cars: string; state: string }[]) {
  const bytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
  const name = (r: { id: string; n: number }) => String(r.n).padStart(2, '0') + '-' + r.id, words: [string, Uint8Array<ArrayBuffer>][] = [], sound: typeof words = [], lines = ['# Playlist notes, ' + new Date().toLocaleString('en-GB'), ''], log: object[] = [];
  for (const race of races) {
    const own = list.filter(x => x.race === race.id).sort((a, b) => a.at - b.at);
    if (!own.length && race.state === 'not watched') continue;
    lines.push(`## ${race.n}. ${race.track} · ${race.cars} (${race.state === "not watched" ? "not to the end" : race.state})`, '');
    let pictures = 0;
    for (const x of own) {
      if (x.kind === 'text') lines.push(`- [${x.clock}] ${x.text}`);
      if (x.kind === 'picture') {
        const file = `pictures/${name(race)}-${++pictures}.jpg`;
        words.push([file, await bytes(x.blob)]);
        lines.push(`- [${x.clock}] DRAWING ![${file}](${file})`);
      }
      if (x.kind !== 'voice') log.push({ n: race.n, track: race.id, cars: race.cars, clock: x.clock, at: new Date(x.at).toISOString(), ...(x.kind === 'text' ? { text: x.text } : { picture: `pictures/${name(race)}-${pictures}.jpg` }) });
    }
    for (const take of new Set(own.flatMap(x => x.kind === 'voice' ? x.take : []))) {
      const pieces = own.flatMap(x => x.kind === 'voice' && x.take === take ? x : []);
      sound.push([`voice/${name(race)}-${new Date(pieces[0]!.at).toISOString().slice(11, 19).replaceAll(':', '')}.webm`, await bytes(new Blob(pieces.map(p => p.blob)))]);
    }
    lines.push('');
  }
  const text = (s: string) => new TextEncoder().encode(s);
  return { notes: zip([['notes.md', text(lines.join('\n'))], ['notes.json', text(JSON.stringify(log, null, 1))], ...words]), voice: sound.length ? zip(sound) : undefined };
}
