import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchUpdates, pollOnceWithRetry, UpdateConsumer } from './ilink-updates.mjs';

function response(body, status = 200) { return new Response(JSON.stringify(body), { status }); }

test('posts cursor and returns messages with next opaque cursor', async () => {
  let req;
  const batch = await fetchUpdates({ token: 't', cursor: 'c0', fetchImpl: async (url, init) => { req = { url: String(url), init }; return response({ msgs: [{ message_id: '7' }], get_updates_buf: 'c1' }); } });
  assert.match(req.url, /getupdates$/);
  assert.deepEqual(JSON.parse(req.init.body), { get_updates_buf: 'c0' });
  assert.equal(batch.cursor, 'c1');
  assert.equal(batch.msgs[0].message_id, '7');
});

test('empty long poll preserves cursor and is not an error', async () => {
  const batch = await fetchUpdates({ token: 't', cursor: 'c', fetchImpl: async () => response({ msgs: [], get_updates_buf: 'c2' }) });
  assert.deepEqual(batch, { msgs: [], cursor: 'c2', timedOut: false });
});

test('deduplicates message ids and advances opaque cursor', () => {
  const consumer = new UpdateConsumer({ cursor: 'old' });
  const batch = { msgs: [{ message_id: '1' }, { message_id: '1' }, { message_id: '2' }], cursor: 'next' };
  assert.equal(consumer.accept(batch).length, 2);
  consumer.commit(batch, batch.msgs);
  assert.equal(consumer.accept({ msgs: [{ message_id: '2' }], cursor: 'later' }).length, 0);
  consumer.commit({ msgs: [{ message_id: '2' }], cursor: 'later' }, []);
  assert.equal(consumer.cursor, 'later');
});

test('does not confirm cursor on failed processing and allows successful retry', () => {
  const consumer = new UpdateConsumer({ cursor: 'c0' });
  const batch = { msgs: [{ message_id: '42' }], cursor: 'c1' };
  assert.equal(consumer.accept(batch).length, 1);
  consumer.commit(batch, []);
  assert.equal(consumer.cursor, 'c0');
  assert.equal(consumer.accept(batch).length, 1);
  consumer.commit(batch, batch.msgs);
  assert.equal(consumer.cursor, 'c1');
  assert.equal(consumer.accept(batch).length, 0);
});

test('retries transient HTTP failures with bounded backoff', async () => {
  let calls = 0; let sleeps = 0;
  const result = await pollOnceWithRetry({ token: 't', fetchImpl: async () => ++calls === 1 ? response({}, 503) : response({ msgs: [], get_updates_buf: 'c' }) }, { attempts: 3, sleep: async () => { sleeps++; } });
  assert.equal(calls, 2); assert.equal(sleeps, 1); assert.equal(result.cursor, 'c');
});
