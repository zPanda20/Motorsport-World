import assert from 'node:assert/strict';
import { test } from 'node:test';
import sources from '../content/sources.json' with { type: 'json' };
import { stockTracks } from '../src/race/stockTracks.ts';
import { parseExhibition } from '../src/race/trial.ts';
import { bumpRisk, stockRules } from '../src/rules/stock.ts';
import { c1Rules } from '../src/rules/c1/rules.ts';
import { FUEL } from '../content/generated/parc-ferme-gen4/config/ovals.ts';

test('only Gen 4 trials admit the oval catalogue, each with matched cameras', () => {
  const query = 'stock=race&format=stock&seed=27&laps=12&track=';
  const parse = (s: string) => parseExhibition(new URLSearchParams(s));
  const pins = Object.keys(sources.sha256).filter(k => /^parc-ferme-gen4\/tracks\/[^/]+\.json$/.test(k))
    .filter(k => !k.endsWith('/monaco.json')); // Monaco is pinned from the same commit for GP1, not for the stock cars
  assert.equal(pins.length, 14);
  for (const id of Object.keys(stockTracks)) {
    assert.equal(parse(query + id).track, id);
    if (id === 'watkins-glen-short') continue;
    assert.ok(pins.includes('parc-ferme-gen4/tracks/' + id + '.json'));
    assert.ok('parc-ferme-gen4/tracks/cameras/' + id + '.json' in sources.sha256);
    assert.throws(() => parse('m6=race&model=mazda&format=works&track=' + id));
  }
  for (const id of ['daytona', 'monaco', 'constructor', 'berlin', 'charlotte-roval', 'daytona-oval&mixed=race'])
    assert.throws(() => parse(query + id));
  for (const invalid of [query.replace('27', '99'), query.replace('12', '0'), query.replace('format=stock', 'format=mixed')])
    assert.throws(() => parse(invalid + 'bristol-oval'));
});

test('handling differs by circuit and sprint fuel covers every distance', () => {
  const plate = stockRules('daytona-oval'), short = stockRules('bristol-oval');
  assert.notEqual(plate.vehicle.mass, c1Rules.vehicle.mass);
  assert.ok(plate.tuning.ovalGrip.most < short.tuning.ovalGrip.most);
  assert.ok(25 + FUEL.spare <= FUEL.tank);
  assert.ok(5 * FUEL.modes.push <= 5 + FUEL.spare);
});

test('a loaded rear tyre is vulnerable to an offset hit, never a guaranteed wreck', () => {
  const risk = bumpRisk(1.2, 0.8, 0.0035, 1.5);
  assert.equal(bumpRisk(1.2, 0, 0, 0), 0);
  assert.equal(bumpRisk(-0.1, 0.8, 0.0035, 1), 0);
  assert.ok(risk > bumpRisk(1.2, 0.8, 0, 1.5));
  assert.ok(risk > bumpRisk(1.2, 0.8, 0.0035, 0));
  assert.ok(risk > bumpRisk(1.2, 0.1, 0.0035, 1.5));
  assert.ok(risk < 1);
  assert.equal(risk, bumpRisk(1.2, -0.8, -0.0035, -1.5));
});
