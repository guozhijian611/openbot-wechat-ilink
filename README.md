# OpenBot WeChat iLink

Local bridge CLI. Requires Node.js 22+, OpenBot running as the same OS user, and Local scripts enabled on the chosen agent.

## Run

```sh
npm start -- agents
npm start -- run --agent <agent-id>
```

`agents` lists agents that opted in to OpenBot Local scripts. Choose the intended primary agent explicitly, then run. The bridge prints the iLink QR URL; scan it using WeChat. `Ctrl+C` stops polling. The current version keeps the iLink credential and deduplication cursor in memory only, so a restart requires a fresh QR login and previously seen message IDs may be processed again. Do not run multiple copies for the same account.

The initial CLI does not persist credentials or state. Phone verification code prompts, QR auto-refresh, durable deduplication, disconnect/credential deletion, and account management are not implemented yet. Only text messages with an original `context_token` are routed. The final agent answer is sent only to its inbound sender/chat context; there is no proactive send operation.

## Local scripts permissions and deployment

Enable **Local scripts** for the selected agent in its OpenBot Permissions settings. The permission is off by default. OpenBot exposes its API only on `127.0.0.1`; the bridge must run on the OpenBot host as the same OS user. Remote/hosted deployment is unsupported because it cannot reach that loopback API. Never expose or proxy its bearer token.

The client reads `%APPDATA%\\OpenBot\\automation\\url` and `token` on Windows, `~/Library/Application Support/OpenBot/automation/` on macOS, and `~/.config/OpenBot/automation/` on Linux. `OPENBOT_AUTOMATION_DIR` overrides the folder.

## Tests

```sh
npm test
```

## References

- [OpenBot Local scripts API](https://github.com/nightly-labs/openbot/blob/main/docs/automation.md)
- [Tencent iLink plugin reference](https://github.com/Tencent/openclaw-weixin) (MIT licensed, OpenClaw integration)
