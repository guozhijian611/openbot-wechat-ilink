# OpenBot WeChat iLink

本机运行的微信 iLink 桥接 CLI。需要 Node.js 22+、同一台电脑上的 OpenBot，以及在 OpenBot 权限设置中为所选 Agent 开启 **Local scripts**。

## 使用

```sh
npm start -- agents
npm start -- run --agent <agent-id>
npm test
```

先用 `agents` 查看允许 Local scripts 的 Agent，再明确指定主 Agent。运行后会显示扫码链接；扫码授权后开始接收微信文本消息。Ctrl+C 停止。仅将 Agent 最终答复发回原始发送人和 `context_token` 对应会话，不主动发起新会话。

## 安全与部署

OpenBot Local scripts 默认关闭，须由用户/管理员在 Agent 的 Permissions 中启用。它只监听 `127.0.0.1`，令牌文件位于 `%APPDATA%\\OpenBot\\automation`（Windows）、`~/Library/Application Support/OpenBot/automation`（macOS）或 `~/.config/OpenBot/automation`（Linux）。桥接须在 OpenBot 主机以同一 OS 用户运行；远程/托管部署不能访问回环 API，不支持把令牌代理到网络。

当前 iLink token、更新游标和去重集合只保存在内存。重启后需重新扫码；断开/解绑命令、持久化凭证与去重状态、手机验证码交互和二维码自动刷新尚未实现。遇到扫码过期、消息处理失败或发送失败时请停止并重新运行；游标在处理成功前不确认，消息会在下一轮重试。Node 进程崩溃时可能再次处理最近消息，因此 Agent 请求使用稳定 `clientMessageId` 幂等键。

## 实现范围

扫码、iLink 长轮询、文本消息路由、最终回复和 CLI 均有 mock 测试；尚未使用真实微信账号验证。图片、语音、文件和群聊未纳入本版。

## 参考

- [OpenBot Local scripts API](https://github.com/nightly-labs/openbot/blob/main/docs/automation.md)
- [腾讯 iLink 官方插件（MIT）](https://github.com/Tencent/openclaw-weixin)
