import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createDpapi } from './state-store.mjs';

test('DPAPI store fails closed outside Windows', () => {
  assert.throws(() => createDpapi({ platform: 'linux', directory: '/tmp/x' }), /Windows only/);
});

test('encrypted state survives store recreation and logout clears it', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'ilink-state-'));
  try {
    const fakeExec = (_exe, args) => {
      const child = new EventEmitter();
      child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
      let input = '';
      child.stdin.setEncoding('utf8').on('data', (chunk) => { input += chunk; });
      child.stdin.on('end', () => {
        const method = args.at(-1).includes("if('protect'") ? 'protect' : 'unprotect';
        const plain = Buffer.from(input, 'base64');
        const output = method === 'protect' ? Buffer.concat([Buffer.from('dpapi-mock:'), Buffer.from(plain).reverse()]) : Buffer.from(plain.subarray('dpapi-mock:'.length)).reverse();
        child.stdout.end(output.toString('base64'));
        child.emit('close', 0);
      });
      return child;
    };
    const first = createDpapi({ platform: 'win32', directory, exec: fakeExec });
    const state = { token: 'secret-never-logged', cursor: 'opaque-cursor', seen: ['m1'] };
    await first.save(state);
    const raw = await readFile(first.filePath, 'utf8');
    assert.equal(raw.includes(state.token), false);
    assert.equal(raw.includes(state.cursor), false);
    const restarted = createDpapi({ platform: 'win32', directory, exec: fakeExec });
    assert.deepEqual(await restarted.load(), state);
    await restarted.clear();
    assert.equal(await restarted.load(), null);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
