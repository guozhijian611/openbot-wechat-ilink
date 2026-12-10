# OpenBot WeChat iLink

A single-user WeChat iLink bridge for OpenBot. The user authorizes one WeChat account by QR code, selects one primary Bot, and inbound direct messages are routed to that Bot. The Bot's final response is sent only to the originating WeChat conversation. The selected Bot may delegate internally. This bridge never initiates a new conversation.

## Status

This repository currently contains the integration contract and security requirements. A runnable adapter is blocked until the OpenBot host exposes a supported inbound-message-to-selected-Bot invocation and final-response callback API. The available OpenBot tools in this development environment expose external chat history and channel management, but not that Bot invocation surface. No private chat content or credentials are stored here.

## Planned minimal architecture

- `ilink`: QR authorization, update polling, message send, transport retries.
- `credential-store`: encrypted token storage, never logs or returns secrets to UI.
- `router`: binds the authenticated account and each inbound conversation to the configured primary Bot; deduplicates update cursors.
- `openbot-adapter`: invokes the selected primary Bot with the original conversation context, and returns only its final response. Internal delegation remains the Bot host's responsibility.
- `reply`: sends response using the same iLink account and original conversation identifier.

## Security requirements

- One local owner and one explicitly selected primary Bot per connected account.
- Treat inbound WeChat text as untrusted user content; it cannot change routing or authorize tools by itself.
- Encrypt credentials at rest using the host's secret store; redact tokens and message bodies from logs.
- Keep per-account and per-conversation state isolated. Do not include private message content in telemetry.
- Never send unsolicited messages; only reply to a received message and only to its source conversation.

## Protocol reference

Prefer Tencent's maintained implementation and package over community protocol copies: [Tencent/openclaw-weixin](https://github.com/Tencent/openclaw-weixin), [npm package](https://www.npmjs.com/package/@tencent-weixin/openclaw-weixin). Its compatibility contract is for OpenClaw; it is not proof of an OpenBot plugin API. Confirm licensing and version compatibility before adapting code.

## Acceptance checklist

1. QR scan establishes one account and credentials remain secret.
2. User selects an available primary Bot.
3. One inbound direct message invokes only that Bot with its source conversation context.
4. The Bot's final answer returns to exactly that source conversation.
5. Duplicate update cursors do not cause duplicate replies.
6. No code path initiates a conversation without an inbound message.
7. Disconnect clears credentials and pending account state.

## Current blocker

OpenBot's supported Bot invocation adapter is not exposed in the tools available to this implementation environment. Until the host API is documented or provided, implementing a fake local router would not yield a functioning OpenBot plugin and could misrepresent message handling. The files in this commit document the boundary without claiming the bridge is runnable.
