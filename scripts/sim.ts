import assert from 'node:assert/strict';
import { prepareSmoke, runSmoke } from '../src/race/smoke.ts';

const context = await prepareSmoke();
const runs = [runSmoke(context), runSmoke(context)];
console.log(JSON.stringify(runs, null, 2));
assert.deepStrictEqual(runs[0], runs[1], 'Seed 27 failed to reproduce');
