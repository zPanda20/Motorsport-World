import { createRaceContext, initPhysics, Track, type RulesPlugin, type TrackDef } from 'race-manager-3d-engine';
import hockenheim from '../../content/hockenheim.json' with { type: 'json' };
import { c1Rules } from '../rules/c1/rules.ts';
import { lineBook } from './lineBook.ts';

export async function prepareContext(rules: RulesPlugin = c1Rules, definition: unknown = hockenheim) {
  await initPhysics();
  // JSON imports widen coordinate pairs to number[]; Track validates the definition.
  const track = new Track(definition as TrackDef);
  const ctx = createRaceContext(track, rules, await lineBook());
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
