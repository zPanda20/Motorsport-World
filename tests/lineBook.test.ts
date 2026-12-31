import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { promisify } from 'node:util';

test('every series finds its racing lines in content/lines.json (else: npm run lines)', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/lines.ts', '--check']);
  assert.match(stdout, /, 0 new/);
});
