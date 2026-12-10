import { setTimeout as delay } from 'node:timers/promises';
import { ILinkQrError, ILINK_BASE_URL } from './ilink-qr.mjs';

export async function fetchUpdates({ fetchImpl = fetch, baseUrl = ILINK_BASE_URL, token, cursor = '', signal, timeoutMs = 40_000 } = {}) {
  if (!token) throw new TypeError('token is required');
  let response;
  try {
    response = await fetchImpl(new URL('/ilink/bot/getupdates', baseUrl), {
      method: 'POST', signal: signal ?? AbortSignal.timeout(timeoutMs),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, AuthorizationType: 'ilink_bot_token' },
      body: JSON.stringify({ get_updates_buf: cursor }),
    });
  } catch (error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return { msgs: [], cursor, timedOut: true };
    throw new ILinkQrError(`iLink getupdates request failed: ${error.message}`);
  }
  let data;
  try { data = await response.json(); } catch { throw new ILinkQrError('iLink getupdates returned invalid JSON', { status: response.status }); }
  if (!response.ok) throw new ILinkQrError(`iLink getupdates returned HTTP ${response.status}`, { status: response.status, body: data });
  if (data.ret && data.ret !== 0) throw new ILinkQrError(`iLink getupdates ret=${data.ret}`, { body: data });
  return { msgs: Array.isArray(data.msgs) ? data.msgs : [], cursor: data.get_updates_buf ?? cursor, timedOut: false };
}

/** In-memory cursor and message-id deduplicator. Persist cursor only after accepted messages are durable. */
export class UpdateConsumer {
  constructor({ cursor = '', seen = [], seenLimit = 5000 } = {}) {
    this.cursor = cursor;
    this.seenLimit = seenLimit;
    this.seen = new Set(seen.map(String));
  }

  accept(batch) {
    const fresh = [];
    const pending = new Set();
    for (const msg of batch.msgs ?? []) {
      const id = msg?.message_id;
      if (id == null) continue;
      const key = String(id);
      if (this.seen.has(key) || pending.has(key)) continue;
      fresh.push(msg);
      pending.add(key);
    }
    return fresh;
  }

  /** Confirm only messages whose downstream processing succeeded; keep cursor unchanged on any failure. */
  commit(batch, processedMessages) {
    const processed = new Set(processedMessages.map((msg) => String(msg.message_id)));
    const allProcessed = (batch.msgs ?? []).every((msg) => msg?.message_id == null || this.seen.has(String(msg.message_id)) || processed.has(String(msg.message_id)));
    for (const id of processed) {
      this.seen.add(id);
      if (this.seen.size > this.seenLimit) this.seen.delete(this.seen.values().next().value);
    }
    if (allProcessed) this.cursor = batch.cursor ?? this.cursor;
  }

  snapshot() { return { cursor: this.cursor, seen: [...this.seen] }; }
}

export async function pollOnceWithRetry(options, { attempts = 3, backoffMs = 100, sleep = delay } = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { return await fetchUpdates(options); }
    catch (error) {
      lastError = error;
      if (attempt + 1 < attempts) await sleep(backoffMs * 2 ** attempt);
    }
  }
  throw lastError;
}
