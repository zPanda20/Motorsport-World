import assert from 'node:assert/strict';
import { test } from 'node:test';
import { data } from '../src/universe/api.ts';
import { raceOf, races } from '../src/view/playlist/races.ts';
import { zip } from '../src/view/playlist/notes.ts';
import { canShow } from '../src/view/raceScreens.ts';
import { parseTrial } from '../src/race/trial.ts';

test('the playlist has one race on every track, and every kind of car early on', () => {
  assert.deepEqual(races.map(r => r.id).sort(), data.tracks.map(t => t.id).sort());
  const first = (kind: string) => races.findIndex(r => r.kind.startsWith(kind));
  for (const kind of ['gp1', 'r500', 'stock', 'endurance', 'gt3', 'c1', 'voltx', 'rallyx']) assert.ok(first(kind) >= 0 && first(kind) < 10, kind + ' comes at ' + first(kind));
  for (const kind of new Set(races.map(r => r.kind))) assert.ok(first(kind) < 30, kind + ' comes at ' + first(kind));
});

test('every race of the playlist can be shown, is short, and is the same one each time', () => {
  // One world number for all, and car by car: a new world for every race takes a minute and a half.
  for (const given of [...races].sort((a, b) => a.kind.localeCompare(b.kind))) {
    const race = { ...given, seed: 1001 }, made = raceOf(race);
    if (typeof made === 'string') { const trial = parseTrial(new URLSearchParams(made.slice(3))); assert.deepEqual([trial.track, trial.laps], [race.id, race.laps]); continue; }
    const { setup, screen } = made.ticket, series = data.series.find(s => s.id === setup.seriesId)!, track = data.tracks.find(t => t.id === race.id)!;
    assert.equal(screen, series.screen);
    assert.equal(canShow(series, track, setup, data), true, race.id);
    if (screen !== 'viewer' && screen !== 'stock') assert.equal(track.source?.catalogue, screen, race.id);
    if (!race.kind.startsWith('rallyx')) assert.equal(setup.laps, race.laps);
    if (race.kind === 'gt3-late') assert.equal(setup.year, 2020);
    assert.ok(race.minutes < 10, race.id + ' takes ' + race.minutes);
  }
  const ids = () => { const made = raceOf(races[0]!); return typeof made === 'string' ? made : JSON.stringify(made.ticket.setup); };
  assert.equal(ids(), ids());
});

test('the notes go into a zip that says what is in it', async () => {
  const bytes = new DataView(await zip([['a.txt', new TextEncoder().encode('123456789')]]).arrayBuffer());
  assert.equal(bytes.getUint32(0, true), 0x04034b50);
  assert.equal(bytes.getUint32(14, true), 0xcbf43926);     // the known check number of these nine digits
});
