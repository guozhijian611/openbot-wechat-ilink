import { OpenBotClient } from './openbot-client.mjs';
import { requestQr, pollQrStatus, applyQrStatus, ILINK_BASE_URL } from './ilink-qr.mjs';
import { fetchUpdates, UpdateConsumer, pollOnceWithRetry } from './ilink-updates.mjs';
import { createInboundRouter, sendReply } from './ilink-reply.mjs';
import { createDpapi } from './state-store.mjs';

export function parseArgs(args) {
  if (args[0] === 'agents' && args.length === 1) return { command: 'agents' };
  if (args[0] === 'logout' && args.length === 1) return { command: 'logout' };
  if (args[0] === 'run') {
    const i = args.indexOf('--agent');
    if (i >= 0 && args[i + 1] && args.length === i + 2) return { command: 'run', agentId: args[i + 1] };
  }
  return null;
}

export async function runBridge({ agentId, client, io = console, fetchImpl = fetch, signal, store = createDpapi(), onQr = () => {}, onQrStatus = () => {} } = {}) {
  const saved = await store.load();
  if (saved?.credentials?.token) return runAuthenticated({ agentId, client, io, fetchImpl, signal, store, credentials: saved.credentials, saved });
  const qr = await requestQr({ fetchImpl });
  onQr({ url: qr.url });
  io.log(`Scan this WeChat QR URL with WeChat: ${qr.url}`);
  let session = qr.qrcode;
  let apiBaseUrl = ILINK_BASE_URL;
  let credentials;
  while (!signal?.aborted) {
    const status = await pollQrStatus({ qrcode: session, baseUrl: apiBaseUrl, fetchImpl, signal });
    const mapped = applyQrStatus(status, apiBaseUrl);
    onQrStatus({ state: mapped.state, verifyCodeRequired: mapped.state === 'need_verifycode' });
    apiBaseUrl = mapped.nextBaseUrl;
    if (mapped.state === 'confirmed') { credentials = mapped; break; }
    if (['expired', 'verify_code_blocked', 'binded_redirect'].includes(mapped.state)) throw new Error(`QR login ended: ${mapped.state}`);
    if (mapped.state === 'need_verifycode') throw new Error('This account requires a phone verification code; interactive PIN entry is not implemented in this CLI.');
  }
  if (!credentials) return;
  await runAuthenticated({ agentId, client, io, fetchImpl, signal, store, credentials, saved: null });
}

async function runAuthenticated({ agentId, client, io, fetchImpl, signal, store, credentials, saved }) {
  const router = createInboundRouter({ agentClient: client, agentId, send: (opts) => sendReply({ ...opts, fetchImpl, token: credentials.token, baseUrl: credentials.nextBaseUrl }) });
  const consumer = new UpdateConsumer(saved?.updates ?? {});
  if (!saved) await store.save({ agentId, credentials, updates: consumer.snapshot() });
  while (!signal?.aborted) {
    const batch = await pollOnceWithRetry({ fetchImpl, baseUrl: credentials.nextBaseUrl, token: credentials.token, cursor: consumer.cursor, signal });
    const fresh = consumer.accept(batch);
    const processed = [];
    for (const message of fresh) {
      try { await router(message); processed.push(message); }
      catch (error) { io.error(`Message processing failed; will retry from the same cursor: ${error.message}`); break; }
    }
    consumer.commit(batch, processed);
    if (processed.length > 0 || consumer.cursor !== saved?.updates?.cursor) await store.save({ agentId, credentials, updates: consumer.snapshot() });
  }
}

async function main(args) {
  const parsed = parseArgs(args);
  if (!parsed) { console.error('Usage: npm start -- agents | logout | run --agent <agent-id>'); process.exitCode = 2; return; }
  const store = createDpapi();
  if (parsed.command === 'logout') { await store.clear(); console.log('Local WeChat authorization and state cleared.'); return; }
  const client = await OpenBotClient.fromAutomationFiles();
  if (parsed.command === 'agents') {
    for (const agent of await client.listAgents()) console.log(`${agent.id}\t${agent.name}`);
    return;
  }
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
  try { await runBridge({ agentId: parsed.agentId, client, signal: controller.signal, store }); }
  finally { process.off('SIGINT', stop); process.off('SIGTERM', stop); }
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href) await main(process.argv.slice(2));
