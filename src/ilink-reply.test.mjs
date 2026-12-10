import test from 'node:test';
import assert from 'node:assert/strict';
import { sendReply, createInboundRouter, replyClientId } from './ilink-reply.mjs';

const incoming = (overrides = {}) => ({ message_id: 'm1', from_user_id: 'chat-1', context_token: 'ctx-secret', item_list: [{ type: 1, text_item: { text: 'Hi' } }], ...overrides });

test('sends reply only to provided chat and context', async () => {
  let request;
  await sendReply({ token: 'test', chatId: 'chat-1', contextToken: 'ctx-1', text: 'Hello', messageId: 'm1', fetchImpl: async (_url, init) => { request = JSON.parse(init.body); return new Response('{"ret":0}', { status: 200 }); } });
  assert.equal(request.msg.to_user_id, 'chat-1');
  assert.equal(request.msg.context_token, 'ctx-1');
  assert.equal(request.msg.item_list[0].text_item.text, 'Hello');
  assert.equal(request.msg.client_id, replyClientId('m1'));
});

test('reply id is stable across router restarts/retries for the same inbound message', async () => {
  const ids = [];
  for (let n = 0; n < 2; n++) {
    const handle = createInboundRouter({ agentId: 'a', agentClient: { ask: async () => ({ answer: 'reply' }) }, send: async ({ clientId }) => ids.push(clientId) });
    await handle(incoming());
  }
  assert.equal(ids[0], ids[1]);
});

test('routes once and suppresses duplicate inbound message', async () => {
  let asks = 0; let sends = 0;
  const handle = createInboundRouter({ agentId: 'selected-agent', agentClient: { ask: async (_agent, text, opts) => { asks++; assert.equal(text, 'Hi'); assert.equal(opts.clientMessageId, 'wechat:m1'); return { answer: 'Hello back' }; } }, send: async (reply) => { sends++; assert.equal(reply.chatId, 'chat-1'); assert.equal(reply.contextToken, 'ctx-secret'); assert.equal(reply.text, 'Hello back'); } });
  assert.equal((await handle(incoming())).status, 'replied');
  assert.equal((await handle(incoming())).status, 'duplicate');
  assert.equal(asks, 1); assert.equal(sends, 1);
});

test('Bot failure and missing context never send a reply', async () => {
  let sends = 0;
  const handle = createInboundRouter({ agentId: 'a', agentClient: { ask: async () => { throw new Error('agent failed'); } }, send: async () => { sends++; } });
  await assert.rejects(handle(incoming()), /agent failed/);
  assert.deepEqual(await handle(incoming({ message_id: 'm2', context_token: '' })), { status: 'ignored' });
  assert.equal(sends, 0);
});

test('never initiates a conversation without inbound source context', async () => {
  let asks = 0; let sends = 0;
  const handle = createInboundRouter({ agentId: 'a', agentClient: { ask: async () => { asks++; return { answer: 'x' }; } }, send: async () => { sends++; } });
  assert.deepEqual(await handle({}), { status: 'ignored' });
  assert.equal(asks, 0); assert.equal(sends, 0);
});
