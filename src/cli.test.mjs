import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from './cli.mjs';

test('parses list and explicitly selected agent commands', () => {
  assert.deepEqual(parseArgs(['agents']), { command: 'agents' });
  assert.deepEqual(parseArgs(['run', '--agent', 'agent-1']), { command: 'run', agentId: 'agent-1' });
  assert.equal(parseArgs(['run']), null);
  assert.equal(parseArgs(['run', '--agent']), null);
  assert.equal(parseArgs(['run', '--agent', 'a', 'extra']), null);
});
