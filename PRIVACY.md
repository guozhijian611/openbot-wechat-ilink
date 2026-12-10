# Privacy and data handling

This is an independently maintained local bridge. It is not published by Tencent or OpenBot.

- iLink authentication state, update cursor, and processed message IDs are stored in a Windows DPAPI CurrentUser encrypted blob under `%APPDATA%/OpenBot/WeChatILink/`.
- WeChat message text is sent to the one Agent explicitly selected by the operator through OpenBot Local scripts. The Agent may use its configured tools and delegate to other Agents according to its own settings.
- The bridge sends the Agent's final answer to the originating WeChat sender and the original message's `context_token` only.
- The bridge does not intentionally write message bodies, tokens, QR tickets, or context tokens to logs. OpenBot Local scripts logs agent/run metadata, not payload text, per its documentation.
- No telemetry, analytics, or hosted relay is included. The bridge requires the OpenBot host and runs as the same OS user.
- `npm start -- logout` removes the local encrypted authorization/state blob. It does not revoke WeChat authorization on the server side; use WeChat's own connected-device/plugin controls for server-side revocation if available.
- On non-Windows systems persistent storage is unsupported and fails closed. No plaintext fallback is used.

## Human acceptance checklist

1. Enable Local scripts only for the intended Agent in OpenBot Permissions.
2. Run `npm start -- agents` and verify the intended Agent ID.
3. Run `npm start -- run --agent <agent-id>`, inspect the displayed QR URL, and scan/confirm it with WeChat.
4. Send one harmless test message from the authorized WeChat account; confirm the selected Agent answers in the same chat.
5. Send a second message and confirm other chats receive no reply.
6. Stop with Ctrl+C, restart with the same Agent, and confirm the bridge resumes without printing credentials.
7. Run `npm start -- logout` and confirm local authorization is cleared; restart should request a new QR login.

Real-account behavior, server-side revocation, and the whole human flow must be verified by an operator before release. Mock tests do not establish those facts.
