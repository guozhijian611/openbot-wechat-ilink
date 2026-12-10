import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from './mcp-server.mjs';

test('stdio MCP initialize and read-only tool calls keep stdout protocol-only', async () => {
  const child = spawn(process.execPath, [path.resolve('src/mcp-server.mjs')], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, APPDATA: process.env.APPDATA } });
  let stdout = ''; let stderr = ''; let buffer = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; buffer += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
  const readResponse = async (id) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const lines = buffer.split('\n');
      if (lines.length > 1) {
        buffer = lines.slice(1).join('\n');
        for (const line of lines.slice(0, -1)) {
          if (!line.trim()) continue;
          const parsed = JSON.parse(line);
          if (parsed.id === id) return parsed;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`Timed out waiting for response ${id}; stderr=${stderr}`);
  };
  const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);
  try {
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
    const initialized = await readResponse(1);
    assert.equal(initialized.result.serverInfo.name, 'openbot-wechat-ilink');
    send({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    const listed = await readResponse(2);
    assert.deepEqual(listed.result.tools.map((tool) => tool.name).sort(), ['bridge_qr_status', 'bridge_start', 'bridge_status', 'bridge_stop', 'list_agents']);
    send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'bridge_status', arguments: {} } });
    const called = await readResponse(3);
    assert.deepEqual(JSON.parse(called.result.content[0].text), { running: false, state: 'stopped', agentId: null, authorized: false });
    assert.equal(stdout.split('\n').filter(Boolean).every((line) => JSON.parse(line).jsonrpc === '2.0'), true);
  } finally { child.kill(); await once(child, 'exit'); }
});

test('MCP tools expose QR state without credentials and stop awaits bridge termination', async () => {
  let finished = false;
  const store = { load: async () => null };
  const server = createMcpServer({
    clientFactory: async () => ({ listAgents: async () => [{ id: 'agent-1', name: 'Main' }] }),
    storeFactory: async () => store,
    bridgeRunner: async ({ signal, onQr, onQrStatus }) => {
      onQr({ url: 'https://weixin.example/qr?ticket=public-scan-content' });
      onQrStatus({ state: 'scaned', verifyCodeRequired: false });
      await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }));
      finished = true;
    },
  });
  const client = new Client({ name: 'test-client', version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const listed = await client.listTools();
    assert(listed.tools.some((tool) => tool.name === 'bridge_qr_status'));
    const start = await client.callTool({ name: 'bridge_start', arguments: { agentId: 'agent-1' } });
    const startPayload = JSON.parse(start.content[0].text);
    assert.equal(startPayload.qrUrl, 'https://weixin.example/qr?ticket=public-scan-content');
    assert.equal(JSON.stringify(start).includes('bot_token'), false);
    const qrStatus = await client.callTool({ name: 'bridge_qr_status', arguments: {} });
    assert.deepEqual(JSON.parse(qrStatus.content[0].text), {
      state: 'scaned', qrUrl: 'https://weixin.example/qr?ticket=public-scan-content', verifyCodeRequired: false,
      guidance: 'Scan the QR promptly with WeChat and confirm on the phone.',
    });
    const stopped = await client.callTool({ name: 'bridge_stop', arguments: {} });
    assert.equal(JSON.parse(stopped.content[0].text).stopped, true);
    assert.equal(finished, true);
    assert.equal(JSON.stringify(qrStatus).includes('bot_token'), false);
  } finally {
    await client.close();
    await server.close();
  }
});
