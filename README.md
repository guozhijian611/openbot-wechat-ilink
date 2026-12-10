# OpenBot WeChat iLink

本机运行的微信 iLink 桥接 CLI。Node.js 22+，当前持久化仅支持 Windows（使用当前 Windows 用户 DPAPI）。本项目由社区独立维护，不代表腾讯或 OpenBot 官方产品。

## 使用

```sh
npm start -- agents
npm start -- run --agent <agent-id>
npm start -- logout
npm test
```

初次使用前，在 OpenBot 的 Settings → Agent → Permissions 中为目标 Agent 打开 Local scripts。仅在本机使用并选择已授权 Agent ID；扫码时由用户在微信中确认。

先在 OpenBot 的 Agent Permissions 中为目标主 Bot 开启 Local scripts，然后查看 agents 并指定 Agent。扫码后 CLI 持续处理文本消息，仅将最终答复回发到原微信会话。Ctrl+C 停止。`logout` 删除本地 iLink 凭证和游标/去重状态。

## 安全与部署

Windows 上授权状态通过 PowerShell 调用 `ProtectedData`，按 `CurrentUser` 范围加密；进程标准输入传递待加密数据，磁盘只写密文并原子替换文件。DPAPI 密文保存在 `%APPDATA%\\OpenBot\\WeChatILink\\wechat-ilink.state.dpapi`。不要复制该文件到其他用户配置或仓库。非 Windows 平台拒绝持久化，不回退明文。

OpenBot Local scripts 默认关闭，需由用户/管理员开启；其服务仅监听 `127.0.0.1`。桥接须运行在 OpenBot 主机、同一 OS 用户下。远程/托管部署不支持，不要代理 Local scripts bearer token。

客户端仅处理文本，按 message_id 去重；只有回复成功后才确认 cursor。重启后恢复游标与已处理 ID。Agent 处理中断但回复尚未成功时，会沿用 `wechat:<message_id>` 幂等键重试。

## 隐私、限制与验收

扫码、长轮询、Agent 路由、原会话回复和 Windows DPAPI 的逻辑均由 mock 测试覆盖；未用真实微信账号测试。手机验证码交互、二维码自动刷新、非 Windows 持久化及图片/语音/文件/群聊暂不支持。详情见 [隐私与人工验收](PRIVACY.md)。

```sh
npm test
```

## 参考

- [OpenBot Local scripts API](https://github.com/nightly-labs/openbot/blob/main/docs/automation.md)
- [腾讯 iLink 官方插件（MIT）](https://github.com/Tencent/openclaw-weixin)
