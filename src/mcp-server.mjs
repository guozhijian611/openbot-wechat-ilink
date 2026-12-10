import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { OpenBotClient } from './openbot-client.mjs';
import { createDpapi } from './state-store.mjs';

export function createMcpServer({ clientFactory = () => OpenBotClient.fromAutomationFiles(), storeFactory = () => createDpapi() } = {}) {
  const server = new Server({ name: 'openbot-wechat-ilink', version: '0.1.0' }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [
    { name: 'list_agents', description: 'List OpenBot agents that have Local scripts enabled. Read-only.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
    { name: 'bridge_status', description: 'Read whether the local WeChat iLink bridge has saved authorization. Never returns credentials.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  ] }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      if (request.params.name === 'list_agents') {
        const agents = await (await clientFactory()).listAgents();
        return { content: [{ type: 'text', text: JSON.stringify(agents.map(({ id, name }) => ({ id, name }))) }] };
      }
      if (request.params.name === 'bridge_status') {
        const state = await (await storeFactory()).load();
        return { content: [{ type: 'text', text: JSON.stringify({ connected: Boolean(state?.credentials?.token), agentId: state?.agentId ?? null }) }] };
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
