# 配置与排障

## 公网入口

推荐用独立子域名，例如 `mcp.example.com`。为它配置可信 HTTPS 证书，保留请求方法、请求体、Origin、Authorization、WWW-Authenticate 和响应状态码。关闭缓存，避免在 OAuth 接口前插入额外的网页登录或验证码。不要把端口绑定到所有网卡。

使用 Cloudflare 时，按[官方隧道指南](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/)在运行 GeminiPro 的机器上安装并连接 cloudflared。在隧道中添加公开应用路由，主机名填你的子域名，服务类型选 HTTP，目标填 `127.0.0.1:8787`，路径留空。WSL 用户可以将两个进程都运行在同一 WSL 发行版。

在另一个终端执行下列命令。把示例地址换成你的域名。

```bash
origin=https://mcp.example.com
curl -i http://127.0.0.1:8787/.well-known/oauth-protected-resource/mcp
curl -i "$origin/.well-known/oauth-protected-resource/mcp"
curl -i "$origin/.well-known/oauth-authorization-server"
curl -i "$origin/mcp"
```

前三项应返回 HTTP 200 和 JSON。最后一项未携带令牌，应返回 HTTP 401，并包含 `WWW-Authenticate`。这一步可以确认匿名调用被拒绝。

## 如何判断连接成功

- **Local MCP ready** 表示回环端口开始监听。
- **本机确认完成** 表示 PIN 校验成功，仍要等待 Google 回调和令牌兑换。
- **OAuth 令牌已签发** 表示授权或刷新请求成功。
- **收到通过认证的 MCP 工具请求** 表示 Gemini 已经发起工具发现或调用。请再核对示例文件返回值。

终端快捷键包括 Enter 打开关联页面、c 复制网址、u 显示网址、o 查看本地状态、h 帮助、q 退出。打开网页依赖 WSL 的 explorer.exe 或 Linux 的 xdg-open，复制依赖 clip.exe 或 wl-copy。没有图形界面时直接复制 Server URL。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 没有创建自定义应用入口 | 先核对 [Google 的账号和地区要求](https://support.google.com/gemini/answer/17209137?hl=en) |
| Cloudflare 1033 | 检查隧道连接、网络和 DNS。使用 TUN 时先检查隧道日志，切换网络后可重启隧道进程再测试 |
| 端口占用 | 停掉旧实例，或同时调整 .env 的 PORT 和代理目标 |
| 表单提示请求过期 | 待确认请求仅在内存保留 5 分钟，服务重启或重复提交也会失效。请重新从 Gemini 发起 |
| 来源不匹配 | 核对 PUBLIC_ORIGIN、浏览器地址和代理是否保留 Origin。请保留来源校验 |
| 已关联但看不到文件 | 查看 npm run status 输出的根目录和软链接目标，显式传入 open_workspace 返回的 workspace_id |
| 重复确认 | 在 Gemini 关联应用中打开 GeminiPro，逐项检查操作权限。[Google 权限说明](https://support.google.com/gemini/answer/18766567?hl=zh-Hans) |
| 需要停用 | 先停止服务，再运行 npm run revoke，并在 Gemini 中断开连接。长期停用时同时移除公网路由 |

所有配置键都支持带 `GEMINIPRO_` 前缀的环境变量覆盖，例如 `GEMINIPRO_PORT=9000`。请在运行管理命令时使用同样的配置。使用专用状态目录，权限为 700。更换端口或状态目录会使用另一份数据库，请先在旧配置下撤销不再需要的授权。

## 开发与测试

在 Node.js 24 下运行以下命令。测试使用临时工作区和模拟 Google 回调，预留本机 18787 与 18789 端口。

```bash
npm ci --ignore-scripts
npm test
npx playwright install --only-shell chromium
npm run test:browser
npm audit
```

已有 Chromium 可通过 CHROMIUM_PATH 指定可执行文件。浏览器测试使用真实表单和模拟的 Google 端点，不会登录个人账号。正式关联需要自行提供 HTTPS 域名和可用的 Gemini 账号。

[scripts/build.mjs](../scripts/build.mjs) 只处理 npm 安装的 codexpro 0.30.2，在 .runtime 下生成适配后的服务器。构建会校验上游版本和补丁位置，不改全局安装。package.json 覆盖上游的 minimatch 和 zod 版本，构建适配 Zod 4 的记录类型。升级时检查补丁、工具可见性与 OAuth 测试，避免直接编辑生成物。
