import assert from 'node:assert/strict';
import { decisions, type Plan, type Role } from '../src/world/career.ts';
import { entrants, lockPlan, needsPlan, resolve, restore, snapshot, startCareer } from '../src/world/season.ts';
import { eventFor, simulate } from '../src/race/championship.ts';

const scenarios: Record<Role, Plan> = {
  factory: { factory: 'back' },
  independent: { supplier: 'mazda', customer: 'coach' },
  manufacturer: { support: 'works' },
  spectator: {},
};
const results = [];
for (const role of Object.keys(scenarios) as Role[]) {
  let s = startCareer(role);
  // Play the same opening weekend from every seat. Finish the manufacturer's
  // season with the other decisions delegated to check long-term commitments.
  const rounds = role === 'manufacturer' || process.argv.includes('--full') ? 3 : 1;
  while (s.next && s.weekends.length <= rounds) {
    if (needsPlan(s)) s = lockPlan(s, s.log.length ? {} : scenarios[role]);
    const event = eventFor(s, s.weekends.at(-1)!, s.next!);
    const report = await simulate(event);
    const next = resolve(s, report);
    assert.equal(resolve(next, report), next);
    s = restore(JSON.parse(JSON.stringify(snapshot(next))));
    assert.deepEqual(s, next);
    console.error(role, event.track, event.stage, report.checksum ?? report.rows.length);
  }
  const choices = decisions(s.career!, s.standings.payments);
  const teams = entrants(s).filter(e => ['bmw-works-racing', 'gipfel'].includes(e.organisationId));
  results.push({ role, choices, weekends: s.weekends.slice(0, rounds).map(w => ({
    track: w.track, checksums: s.log.filter(r => r.id === w.id && r.checksum).map(r => r.checksum),
    cars: teams.map(e => ({
      driver: e.driver.name, make: e.make,
      qualifying: w.qualifying!.findIndex(r => r.entryId === e.entryId) + 1,
      lapMs: w.qualifying!.find(r => r.entryId === e.entryId)!.timeMs,
      feature: w.feature!.findIndex(r => r.entryId === e.entryId) + 1 || null,
      pit: w.feature!.find(r => r.entryId === e.entryId)?.pit,
    })),
  })) });
}
assert.equal(new Set(results.map(r => r.weekends[0].checksums.at(-1))).size, 4);
console.log(JSON.stringify(results, null, 2));
