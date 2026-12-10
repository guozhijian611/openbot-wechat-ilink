#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { OpenBotClient } from './openbot-client.mjs';
import { createDpapi } from './state-store.mjs';
import { runBridge } from './cli.mjs';

const textResult = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });

export function createMcpServer({ clientFactory = () => OpenBotClient.fromAutomationFiles(), storeFactory = () => createDpapi(), bridgeRunner = runBridge } = {}) {
  const server = new Server({ name: 'openbot-wechat-ilink', version: '0.1.0' }, { capabilities: { tools: {} } });
  let bridge = { state: 'stopped', agentId: null, controller: null, task: null, qr: null };
  const stopBridge = async () => {
    const current = bridge;
    current.controller?.abort();
    if (current.task) await current.task.catch(() => {});
    if (bridge === current) bridge = { state: 'stopped', agentId: null, controller: null, task: null, qr: null };
  };
  server.stopBridge = stopBridge;
  server.onclose = () => { void stopBridge(); };
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [
    { name: 'list_agents', description: 'List OpenBot agents that have Local scripts enabled. Read-only.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
    { name: 'bridge_status', description: 'Read whether the local WeChat iLink bridge has saved authorization. Never returns credentials.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
    { name: 'bridge_start', description: 'Start local QR login or resume the bridge for one opted-in agent. Returns a short-lived QR login ticket URL for scanning; never returns the bot token.', inputSchema: { type: 'object', properties: { agentId: { type: 'string' } }, required: ['agentId'], additionalProperties: false } },
    { name: 'bridge_qr_status', description: 'Read QR login state. Scan promptly; expired QR must be restarted. Phone verification is not supported.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
    { name: 'bridge_stop', description: 'Stop and await the local bridge polling task. This does not revoke saved WeChat authorization.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  ] }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      if (request.params.name === 'list_agents') {
        const agents = await (await clientFactory()).listAgents();
        return textResult(agents.map(({ id, name }) => ({ id, name })));
      }
      if (request.params.name === 'bridge_status') {
        const state = await (await storeFactory()).load();
        return textResult({ running: bridge.state === 'running' || bridge.state === 'starting', state: bridge.state, agentId: bridge.agentId ?? state?.agentId ?? null, authorized: Boolean(state?.credentials?.token) });
      }
      if (request.params.name === 'bridge_qr_status') {
        const qr = bridge.qr;
        return textResult(qr ? { state: qr.state, qrUrl: qr.url, verifyCodeRequired: qr.verifyCodeRequired, guidance: qr.state === 'expired' ? 'QR expired; call bridge_stop, then bridge_start for a fresh QR.' : qr.verifyCodeRequired ? 'This account requires a phone verification code; this bridge does not support entering it.' : 'Scan the QR promptly with WeChat and confirm on the phone.' } : { state: bridge.state === 'running' ? 'authenticated' : bridge.state, qrUrl: null, verifyCodeRequired: false });
      }
      if (request.params.name === 'bridge_start') {
        if (bridge.state === 'running' || bridge.state === 'starting') return textResult({ started: false, state: 'already_running', agentId: bridge.agentId, qrUrl: bridge.qr?.url ?? null });
        const agentId = request.params.arguments?.agentId;
        const client = await clientFactory();
        const agents = await client.listAgents();
        if (!agents.some((agent) => agent.id === agentId)) throw new Error('Selected agent is unavailable or Local scripts is disabled.');
        const store = await storeFactory();
        const controller = new AbortController();
        let qrResolve;
        const qrReady = new Promise((resolve) => { qrResolve = resolve; });
        const current = { state: 'starting', agentId, controller, task: null, qr: null };
        bridge = current;
        current.task = Promise.resolve().then(() => bridgeRunner({ agentId, client, store, signal: controller.signal,
          io: { log: () => {}, error: () => {} },
          onQr: ({ url }) => { current.qr = { state: 'wait', url, verifyCodeRequired: false }; qrResolve(); },
          onQrStatus: ({ state, verifyCodeRequired }) => { current.qr = { ...(current.qr ?? {}), state, verifyCodeRequired }; },
        })).then(() => { if (bridge === current) current.state = 'stopped'; })
          .catch(() => { if (bridge === current) current.state = 'error'; });
        const saved = await store.load();
        if (saved?.credentials?.token) { current.state = 'running'; return textResult({ started: true, state: 'running', agentId }); }
        await Promise.race([qrReady, current.task.then(() => {})]);
        return textResult({ started: true, state: current.qr?.state ?? current.state, agentId, qrUrl: current.qr?.url ?? null, instruction: 'Scan promptly with WeChat and confirm on the phone. QR expires; restart to obtain a fresh one. Phone verification is unsupported.' });
      }
      if (request.params.name === 'bridge_stop') {
        const agentId = bridge.agentId;
        await stopBridge();
        return textResult({ stopped: true, previousAgentId: agentId });
      }
      return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${request.params.name}` }] };
    } catch (error) {
      return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
  });
  return server;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  const shutdown = async () => { await server.stopBridge(); await server.close().catch(() => {}); process.exit(0); };
  process.once('SIGINT', shutdown); process.once('SIGTERM', shutdown);
  await server.connect(transport);
}
