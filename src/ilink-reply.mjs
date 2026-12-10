import { createHash } from 'node:crypto';
import { ILinkQrError, ILINK_BASE_URL } from './ilink-qr.mjs';

export function replyClientId(messageId) {
  if (!messageId) throw new TypeError('messageId is required');
  return `obwx-${createHash('sha256').update(String(messageId)).digest('hex').slice(0, 40)}`;
}

export async function sendReply({ fetchImpl = fetch, baseUrl = ILINK_BASE_URL, token, chatId, contextToken, text, messageId, clientId = messageId ? replyClientId(messageId) : undefined, signal } = {}) {
  if (!token || !chatId || !contextToken || !text || !clientId) throw new TypeError('token, chatId, contextToken, text and stable clientId are required');
  const url = new URL('/ilink/bot/sendmessage', baseUrl);
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, AuthorizationType: 'ilink_bot_token' },
      body: JSON.stringify({ msg: {
        from_user_id: '', to_user_id: chatId, client_id: clientId, message_type: 2, message_state: 2,
        context_token: contextToken,
        item_list: [{ type: 1, text_item: { text } }],
      } }),
    });
  } catch (error) { throw new ILinkQrError(`iLink sendmessage request failed: ${error.message}`); }
  let data;
  try { data = await response.json(); } catch { throw new ILinkQrError('iLink sendmessage returned invalid JSON', { status: response.status }); }
  if (!response.ok || (data.ret && data.ret !== 0)) throw new ILinkQrError(`iLink sendmessage failed${data.ret ? ` ret=${data.ret}` : ` HTTP ${response.status}`}`, { status: response.status, body: data });
  return data;
}

/** Process only a user text message, invoke the selected Agent once, then reply to its original context. */
export function createInboundRouter({ agentClient, agentId, send = sendReply, sendOptions, seenLimit = 5000 } = {}) {
  if (!agentClient || !agentId) throw new TypeError('agentClient and the user-selected agentId are required');
  const seen = new Set();
  const inFlight = new Map();
  return async function handle(message) {
    const id = String(message?.message_id ?? '');
    const chatId = message?.from_user_id;
    const contextToken = message?.context_token;
    const text = message?.item_list?.filter((item) => item?.type === 1).map((item) => item.text_item?.text ?? '').join('');
    if (!id || !chatId || !contextToken || !text) return { status: 'ignored' };
    if (seen.has(id)) return { status: 'duplicate' };
    if (inFlight.has(id)) return inFlight.get(id);
    const work = (async () => {
      const { answer } = await agentClient.ask(agentId, text, { clientMessageId: `wechat:${id}` });
      if (!answer?.trim()) return { status: 'empty_answer' };
      await send({ ...sendOptions, messageId: id, clientId: replyClientId(id), chatId, contextToken, text: answer });
      seen.add(id);
      if (seen.size > seenLimit) seen.delete(seen.values().next().value);
      return { status: 'replied' };
    })();
    inFlight.set(id, work);
    try { return await work; } finally { inFlight.delete(id); }
  };
}
