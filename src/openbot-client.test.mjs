import test from 'node:test';
import assert from 'node:assert/strict';
import { OpenBotClient, OpenBotApiError } from './openbot-client.mjs';

function fakeFetch(responses) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init });
    const next = responses.shift();
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200 });
  };
  return { fetchImpl, calls };
}

test('lists opted-in agents', async () => {
  const fake = fakeFetch([{ body: [{ id: 'a', name: 'Main' }] }]);
  const client = new OpenBotClient({ baseUrl: 'http://127.0.0.1:4321', token: 'secret', fetchImpl: fake.fetchImpl });
  assert.deepEqual(await client.listAgents(), [{ id: 'a', name: 'Main' }]);
  assert.equal(fake.calls[0].init.headers.Authorization, 'Bearer secret');
});

test('sends stable idempotency key and waits for final answer', async () => {
  const fake = fakeFetch([
    { status: 202, body: { messageId: 'm1', deliveries: [{ id: 'd1', recipientAgentId: 'agent/a' }] } },
    { body: { id: 'd1', status: 'running', answer: null } },
    { body: { id: 'd1', status: 'completed', answer: 'Done' } },
  ]);
  const client = new OpenBotClient({ baseUrl: 'http://127.0.0.1:4321', token: 't', fetchImpl: fake.fetchImpl, pollIntervalMs: 1 });
  const receipt = await client.sendMessage('agent/a', 'hello', { clientMessageId: 'wx:chat1:msg1' });
  assert.deepEqual(receipt, { messageId: 'm1', deliveryId: 'd1' });
  assert.deepEqual(JSON.parse(fake.calls[0].init.body), { text: 'hello', clientMessageId: 'wx:chat1:msg1' });
  assert.equal(await client.waitForAnswer('agent/a', 'd1', { timeoutMs: 100 }), 'Done');
});

test('rejects non-loopback base URL and invalid idempotency key', async () => {
  assert.throws(() => new OpenBotClient({ baseUrl: 'http://0.0.0.0:1234', token: 'x' }), /127.0.0.1/);
  const client = new OpenBotClient({ baseUrl: 'http://127.0.0.1:1234', token: 'x' });
  await assert.rejects(client.sendMessage('a', 'hello'), /clientMessageId/);
});

test('surfaces HTTP errors and non-completed deliveries', async () => {
  const bad = fakeFetch([{ status: 403, body: { error: 'Local scripts disabled' } }]);
  const client = new OpenBotClient({ baseUrl: 'http://127.0.0.1:4321', token: 'x', fetchImpl: bad.fetchImpl });
  await assert.rejects(client.listAgents(), (e) => e instanceof OpenBotApiError && e.status === 403);
  const failed = fakeFetch([{ body: { id: 'd', status: 'failed', error: 'provider error' } }]);
  const client2 = new OpenBotClient({ baseUrl: 'http://127.0.0.1:4321', token: 'x', fetchImpl: failed.fetchImpl });
  await assert.rejects(client2.waitForAnswer('a', 'd'), /failed/);
});

test('times out without claiming the running work was cancelled', async () => {
  const fake = fakeFetch([{ body: { id: 'd', status: 'running' } }]);
  const client = new OpenBotClient({ baseUrl: 'http://127.0.0.1:4321', token: 'x', fetchImpl: fake.fetchImpl });
  await assert.rejects(client.waitForAnswer('a', 'd', { timeoutMs: 0 }), /may still be running/);
});
