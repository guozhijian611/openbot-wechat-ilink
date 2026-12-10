# OpenBot WeChat iLink

A local WeChat iLink bridge for OpenBot. The first implementation stage provides a tested OpenBot Local scripts API client. It lists opted-in agents, submits an idempotent message to a selected agent, and waits for that delivery's final answer. QR login and WeChat transport are a later stage.

## Requirements

- Node.js 18 or later (uses built-in `fetch`).
- OpenBot running on the same computer and operating-system user as this bridge.
- The selected agent must have **Local scripts** enabled in its OpenBot settings under Permissions. This permission is off by default and must be enabled by the owner/admin.

## Local API security and deployment

OpenBot exposes Local scripts only on `127.0.0.1`, with a bearer token in `%APPDATA%\\OpenBot\\automation\\token` on Windows, `~/Library/Application Support/OpenBot/automation/token` on macOS, or `~/.config/OpenBot/automation/token` on Linux. The bridge reads `url` and `token` from the same folder (or `OPENBOT_AUTOMATION_DIR`). The token is sensitive; do not log it, put it in command-line arguments, or commit it. Local scripts grants the same-OS-user process access to message the enabled agent and perform other documented local-script operations. Disable it in OpenBot to revoke access.

This bridge must run on the OpenBot host as the same OS user. A remote or hosted deployment cannot connect to the loopback API and is unsupported unless OpenBot provides a separate authenticated remote interface. Do not expose or proxy the local bearer token over a network.

## Client usage

```js
import { OpenBotClient } from './src/openbot-client.mjs';

const client = await OpenBotClient.fromAutomationFiles();
const agents = await client.listAgents();
// Select an agent the user explicitly chose from `agents`.
const result = await client.ask('agent-id', 'Inbound message text', {
  clientMessageId: 'wechat:conversation-id:message-id',
  timeoutMs: 30 * 60_000,
});
// result.answer is the selected agent's final answer; only send it to the source chat.
```

Keep `clientMessageId` stable when retrying one inbound WeChat message, and use a new key for new messages. OpenBot retains the first receipt for 24 hours. A wait timeout does not cancel the agent's work; poll the same delivery later rather than resubmitting under a new key. The bridge must never create a new conversation proactively.

## Test

```sh
node --test src/openbot-client.test.mjs
```

## Current scope

Implemented: Local scripts HTTP client and unit tests. Not implemented yet: QR login, iLink polling/sending, encrypted WeChat credential storage, persistent inbound deduplication, and user-facing agent selection. No WeChat credentials or private chat content are included.

## References

- [OpenBot Local scripts API](https://github.com/nightly-labs/openbot/blob/main/docs/automation.md)
- [Tencent iLink plugin reference](https://github.com/Tencent/openclaw-weixin) (OpenClaw integration, not an OpenBot plugin SDK)
