import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { OpenBotClient } from './openbot-client.mjs';
import { createDpapi } from './state-store.mjs';
import { runBridge } from './cli.mjs';

export function createMcpServer({ clientFactory = () => OpenBotClient.fromAutomationFiles(), storeFactory = () => createDpapi() } = {}) {
  const server = new Server({ name: 'openbot-wechat-ilink', version: '0.1.0' }, { capabilities: { tools: {} } });
  let bridge = { state: 'stopped', agentId: null, controller: null };
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [
    { name: 'list_agents', description: 'List OpenBot agents that have Local scripts enabled. Read-only.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
    { name: 'bridge_status', description: 'Read whether the local WeChat iLink bridge has saved authorization. Never returns credentials.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
    { name: 'bridge_start', description: 'Start the local bridge for one opted-in agent. The operator must complete QR confirmation in WeChat.', inputSchema: { type: 'object', properties: { agentId: { type: 'string' } }, required: ['agentId'], additionalProperties: false } },
    { name: 'bridge_stop', description: 'Stop the local bridge polling process. This does not revoke WeChat authorization.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  ] }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      if (request.params.name === 'list_agents') {
        const agents = await (await clientFactory()).listAgents();
        return { content: [{ type: 'text', text: JSON.stringify(agents.map(({ id, name }) => ({ id, name }))) }] };
      }
      if (request.params.name === 'bridge_status') {
        const state = await (await storeFactory()).load();
        return { content: [{ type: 'text', text: JSON.stringify({ running: bridge.state === 'running', state: bridge.state, agentId: bridge.agentId ?? state?.agentId ?? null, authorized: Boolean(state?.credentials?.token) }) }] };
      }
      if (request.params.name === 'bridge_start') {
        if (bridge.state === 'running') return { content: [{ type: 'text', text: JSON.stringify({ started: false, state: 'already_running', agentId: bridge.agentId }) }] };
        const agentId = request.params.arguments?.agentId;
        const client = await clientFactory();
        const agents = await client.listAgents();
        if (!agents.some((agent) => agent.id === agentId)) throw new Error('Selected agent is unavailable or Local scripts is disabled.');
        const controller = new AbortController();
        bridge = { state: 'running', agentId, controller };
        void runBridge({ agentId, client, store: await storeFactory(), signal: controller.signal, io: { log: (text) => console.error(text), error: (text) => console.error(text) } })
          .then(() => { if (bridge.controller === controller) bridge = { state: 'stopped', agentId: null, controller: null }; })
          .catch((error) => { console.error(`WeChat bridge stopped: ${error.message}`); if (bridge.controller === controller) bridge = { state: 'error', agentId, controller: null }; });
        return { content: [{ type: 'text', text: JSON.stringify({ started: true, state: 'starting', agentId, instruction: 'Complete QR confirmation in the local host terminal.' }) }] };
      }
      if (request.params.name === 'bridge_stop') {
        const agentId = bridge.agentId;
        bridge.controller?.abort();
        bridge = { state: 'stopped', agentId: null, controller: null };
        return { content: [{ type: 'text', text: JSON.stringify({ stopped: true, previousAgentId: agentId }) }] };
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
  await server.connect(new StdioServerTransport());
}
