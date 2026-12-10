# Marketplace submission draft

`plugin.json` follows the OpenBot catalog's one-app-per-plugin format. It is a source draft for the OpenBot Marketplace pull request, not an indication that the app is listed.

The stdio command uses `npx --package` with a codeload tarball URL containing a full immutable Git commit SHA. It does not use a floating branch, a `latest` tag, credentials, or private environment values. A direct `github:owner/repo#SHA` npx spec failed on the target Node 22/npm 10 environment with `GitFetcher requires an Arborist constructor to pack a tarball`; the codeload tarball route completed a real MCP `initialize` handshake. Publishing new code requires an explicit review that updates this SHA and the listing version together. The package manifest has `private` removed and the executable has a Node shebang so npm can create a working stdio command shim.

## Installation and permissions

- Windows and Node.js 22 or newer are required. The local MCP process and OpenBot Local scripts API run on the same computer and OS user.
- The package is installed from the immutable commit URL declared in `plugin.json`; Node.js must be available on the host process `PATH` (restart OpenBot after installing Node.js if needed).
- In OpenBot Agent Permissions, enable Local scripts for the selected primary agent only.
- `bridge_start` returns a temporary QR login URL for the user to scan and confirm. The URL is a one-time authorization artifact and must not be pasted into shared logs or public issues.
- The bridge runs while the local OpenBot MCP host is running. `bridge_stop` stops it; `npm start -- logout` removes the encrypted local state.

## Privacy and functional limits

Incoming text is sent to the selected OpenBot agent using its local Automation API and may be delegated under that agent's settings. The final answer goes only to the original WeChat chat context. There is no tool for starting a new WeChat conversation. Authorization and cursor state are protected with Windows DPAPI CurrentUser. No telemetry or hosted relay is included. Message bodies, bot tokens, and QR tickets are not intentionally written to logs. See [PRIVACY.md](../PRIVACY.md).

The bridge has not been verified with a real WeChat account. Phone verification codes, media messages, and group chats are not supported. The listing must remain a draft until the maintainers review catalog eligibility and an operator completes the documented account acceptance checklist.
