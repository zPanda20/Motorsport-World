import { createRaceContext, initPhysics, Track, type RulesPlugin, type TrackDef } from 'race-manager-3d-engine';
import hockenheim from '../../content/hockenheim.json' with { type: 'json' };
import { linesFromJson, unpack } from '../../content/generated/parc-ferme/server/src/sim/packedLines.ts';
import { prototypeRules } from '../rules/lmp900.ts';
import { c1Rules } from '../rules/c1/rules.ts';

export async function prepareContext(rules: RulesPlugin = c1Rules, definition: unknown = hockenheim) {
  await initPhysics();
  // Node computes fresh reference lines. The championship worker uses the same
  // inputs packed by npm run content, with all float64 values preserved.
  // JSON imports widen coordinate pairs to number[]; Track validates the definition.
  const track = new Track(definition as TrackDef);
  const assets = import.meta.env && (rules === c1Rules || rules === prototypeRules)
    ? import.meta.glob<string>('../../content/generated/*.lines', { query: '?url', eager: true, import: 'default' })
    : undefined;
  const prefix = rules === prototypeRules ? 'lmp900-' : '';
  const file = assets?.['../../content/generated/' + prefix + track.def.id + '.lines'];
  const ctx = file ? { track, rules, slower: new Map(),
    ...unpack(linesFromJson(await (await fetch(file)).text()), track),
  } : createRaceContext(track, rules);
  const line = ctx.lines.main;
  for (let i = 0; i < line.path.count; i++) {
    const edge = Math.abs(line.d[i]) + rules.vehicle.width / 2;
    // With kerbs on, the outer wheels may run past the white line.
    const kerb = rules.lines?.kerbs ? rules.vehicle.width / 2 - rules.lines.kerbs.margin : 0;
    if (!(edge <= line.path.halves[i] + kerb + 1e-9) || !Number.isFinite(line.vCap[i]) || line.vCap[i] <= 0) {
      throw new Error(`Invalid ${rules.id} racing line at sample ${i}`);
    }
  }
  return ctx;
}
