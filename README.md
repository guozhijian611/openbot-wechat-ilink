# OpenBot WeChat iLink

本机微信 iLink bridge 与只读 MCP stdio façade。需要 Node.js 22+、Windows（持久化使用当前用户 DPAPI）以及 OpenBot Local scripts 权限。

## 安装与使用

OpenBot Marketplace 目录提交尚在准备中，尚未上架。目录草稿通过固定 Git 提交 SHA 的 `npx` 命令安装，不依赖 npm 上可变的 `latest` 标签。独立运行/开发时：

```sh
npm install
npm start -- agents
npm start -- run --agent <agent-id>
npm start -- logout
```

MCP client 可通过已安装的 `openbot-wechat-ilink-mcp` 命令启动本 façade。工具包括 `list_agents`、`bridge_status`、`bridge_start`、`bridge_qr_status` 和 `bridge_stop`。`bridge_start` 返回供微信扫描的二维码 URL，`bridge_qr_status` 读取扫码状态；请尽快扫码并在手机确认，过期后停止并重新启动以换新码。需要手机验证码的账号暂不支持。二维码 URL 是短时授权材料，请勿转发或记录到公开日志。工具不返回 bot token 或微信正文，也不支持主动发送微信消息。

## 权限与隐私

在 OpenBot Agent Permissions 为目标 Agent 启用 Local scripts。API 只绑定 127.0.0.1，bridge 必须与 OpenBot 在同一主机和 OS 用户运行。授权状态存为 Windows DPAPI CurrentUser 密文，`npm start -- logout` 清理。非 Windows 不支持持久化。数据处理详情见 [PRIVACY.md](PRIVACY.md)。

## 测试与范围

```sh
npm test
```

mock 测试覆盖 MCP stdio 握手、工具发现/调用、扫码交互、停止等待后台轮询退出、stdout 协议纯净性及业务协议；没有真实微信联调。实际扫码由用户在 MCP 客户端执行 `bridge_start` 后完成，并可通过 `bridge_qr_status` 查询，再发测试消息。当前不支持手机验证码、自动刷新二维码、媒体或群聊。

OpenBot Marketplace 目录集成尚待审查，本仓库不声称已上架。项目为独立社区项目，非 OpenBot 或腾讯官方产品。

参考：[OpenBot Local scripts](https://github.com/nightly-labs/openbot/blob/main/docs/automation.md)、[Marketplace catalog](https://github.com/nightly-labs/openbot/blob/main/marketplace/plugin-catalog/README.md)、[腾讯 iLink plugin](https://github.com/Tencent/openclaw-weixin)。
