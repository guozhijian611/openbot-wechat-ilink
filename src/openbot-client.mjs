import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_AUTOMATION_DIR = process.env.APPDATA
  ? `${process.env.APPDATA}\\OpenBot\\automation`
  : `${process.env.HOME}/.config/OpenBot/automation`;

export class OpenBotApiError extends Error {
  constructor(message, { status, body } = {}) {
    super(message);
    this.name = 'OpenBotApiError';
    this.status = status;
    this.body = body;
  }
}

export class OpenBotClient {
  constructor({ baseUrl, token, fetchImpl = fetch, pollIntervalMs = 1000 } = {}) {
    if (!baseUrl || !token) throw new TypeError('baseUrl and token are required');
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1') {
      throw new TypeError('OpenBot Local scripts must use the 127.0.0.1 HTTP endpoint');
    }
    this.baseUrl = parsed.origin;
    this.token = token;
    this.fetch = fetchImpl;
    this.pollIntervalMs = pollIntervalMs;
  }

  static async fromAutomationFiles({ directory = process.env.OPENBOT_AUTOMATION_DIR ?? DEFAULT_AUTOMATION_DIR, ...options } = {}) {
    const [baseUrl, token] = await Promise.all([
      readFile(`${directory}/url`, 'utf8'), readFile(`${directory}/token`, 'utf8'),
    ]);
    return new OpenBotClient({ ...options, baseUrl: baseUrl.trim(), token: token.trim() });
  }

  async #request(path, { method = 'GET', body, signal } = {}) {
    let response;
    try {
      response = await this.fetch(`${this.baseUrl}${path}`, {
        method, signal,
        headers: { Authorization: `Bearer ${this.token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new OpenBotApiError(`OpenBot request failed: ${error.message}`);
    }
    const text = await response.text();
    let data;
    try { data = text ? JSON.parse(text) : null; }
    catch { throw new OpenBotApiError('OpenBot returned invalid JSON', { status: response.status }); }
    if (!response.ok) throw new OpenBotApiError(data?.error ?? `OpenBot returned HTTP ${response.status}`, { status: response.status, body: data });
    return data;
  }

  async listAgents({ signal } = {}) {
    const agents = await this.#request('/v1/agents', { signal });
    if (!Array.isArray(agents)) throw new OpenBotApiError('OpenBot returned an invalid agent list');
    return agents;
  }

  async sendMessage(agentId, text, { clientMessageId, signal } = {}) {
    if (!agentId || !text || typeof text !== 'string') throw new TypeError('agentId and non-empty text are required');
    if (!clientMessageId || clientMessageId.length > 128) throw new TypeError('clientMessageId (1–128 characters) is required');
    const result = await this.#request(`/v1/agents/${encodeURIComponent(agentId)}/messages`, {
      method: 'POST', body: { text, clientMessageId }, signal,
    });
    if (!Array.isArray(result?.deliveries)) throw new OpenBotApiError('OpenBot returned an invalid message receipt');
    const delivery = result.deliveries.find((item) => item.recipientAgentId === agentId) ?? result.deliveries[0];
    if (!delivery?.id) throw new OpenBotApiError('OpenBot did not return a delivery ID');
    return { messageId: result.messageId, deliveryId: delivery.id };
  }

  async getDelivery(agentId, deliveryId, { signal } = {}) {
    return this.#request(`/v1/agents/${encodeURIComponent(agentId)}/deliveries/${encodeURIComponent(deliveryId)}`, { signal });
  }

  async waitForAnswer(agentId, deliveryId, { timeoutMs = 30 * 60_000, pollIntervalMs = this.pollIntervalMs, signal } = {}) {
    const deadline = Date.now() + timeoutMs;
    while (true) {
      if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');
      const delivery = await this.getDelivery(agentId, deliveryId, { signal });
      if (['completed', 'failed', 'interrupted', 'cancelled'].includes(delivery.status)) {
        if (delivery.status !== 'completed') throw new OpenBotApiError(`Agent delivery ${delivery.status}: ${delivery.error ?? 'no details'}`, { body: delivery });
        if (typeof delivery.answer !== 'string') throw new OpenBotApiError('Agent completed without a text answer', { body: delivery });
        return delivery.answer;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new OpenBotApiError('Timed out waiting for the agent; delivery may still be running');
      await delay(Math.min(pollIntervalMs, remaining), undefined, { signal });
    }
  }

  async ask(agentId, text, { clientMessageId, timeoutMs, signal } = {}) {
    const receipt = await this.sendMessage(agentId, text, { clientMessageId, signal });
    return { ...receipt, answer: await this.waitForAnswer(agentId, receipt.deliveryId, { timeoutMs, signal }) };
  }
}
