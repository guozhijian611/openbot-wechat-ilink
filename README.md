# OpenBot WeChat iLink

本机微信 iLink bridge 与只读 MCP stdio façade。需要 Node.js 22+、Windows（持久化使用当前用户 DPAPI）以及 OpenBot Local scripts 权限。

## 安装与使用

```sh
npm install
npm start -- agents
npm start -- run --agent <agent-id>
npm start -- logout
```

MCP client 可通过已安装的 `openbot-wechat-ilink-mcp` 命令启动本 façade。工具包括 `list_agents`、`bridge_status`、`bridge_start` 和 `bridge_stop`；启动后须在本机终端完成微信扫码确认。工具不返回 token 或微信正文，也不支持主动发送微信消息。

## 权限与隐私

在 OpenBot Agent Permissions 为目标 Agent 启用 Local scripts。API 只绑定 127.0.0.1，bridge 必须与 OpenBot 在同一主机和 OS 用户运行。授权状态存为 Windows DPAPI CurrentUser 密文，`npm start -- logout` 清理。非 Windows 不支持持久化。数据处理详情见 [PRIVACY.md](PRIVACY.md)。

## 测试与范围

```sh
npm test
```

mock 测试覆盖 MCP stdio 握手、工具发现/调用、stdout 协议纯净性及业务协议；没有真实微信联调。实际扫码由用户执行：启用 Local scripts 后运行 `npm start -- run --agent <agent-id>`，用微信扫描并确认二维码，再发测试消息。当前不支持手机验证码、自动刷新二维码、媒体或群聊。

OpenBot Marketplace 目录集成尚待审查，本仓库不声称已上架。项目为独立社区项目，非 OpenBot 或腾讯官方产品。

参考：[OpenBot Local scripts](https://github.com/nightly-labs/openbot/blob/main/docs/automation.md)、[Marketplace catalog](https://github.com/nightly-labs/openbot/blob/main/marketplace/plugin-catalog/README.md)、[腾讯 iLink plugin](https://github.com/Tencent/openclaw-weixin)。
