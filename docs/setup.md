# 配置与排障

## 安装选项

**命令行版**使用 GitHub Release 中的预构建包。按 [README](../README.md) 安装后，可从任意目录运行 `geminipro`。升级时用新版安装命令覆盖同名包即可，用户配置与授权保存在安装目录之外。使用 `npm uninstall -g geminipro` 卸载程序前，先停止服务并撤销授权。

| 系统 | 项目目录示例 | 复制地址 / 打开浏览器 | 完整模式的 Bash |
| --- | --- | --- | --- |
| Windows 原生 | `D:/work/repo` | `clip.exe` / `explorer.exe` | Git for Windows |
| Linux | `~/work/repo` | `wl-copy`、`xclip` 或 `xsel` / `xdg-open` | 系统 Bash |
| macOS | `~/work/repo` | `pbcopy` / `open` | 系统 Bash |
| WSL | `~/work/repo` | `clip.exe` / `explorer.exe` | 发行版内的 Bash |

Windows 原生使用本地盘符绝对路径或 `~/`，不支持 UNC 共享路径。默认配置位于 `%USERPROFILE%\.config\geminipro\config.env`。状态目录使用独立 NTFS 目录，保留系统自带的 Windows PowerShell 以检查访问控制。若 Git Bash 安装在自定义位置，可指定 `BASH_EXECUTABLE=C:/Program Files/Git/bin/bash.exe`。Git 相关操作需要安装 Git。

**源码版**适合需要修改代码或本地测试的人。先安装 Node.js 24 和 Git。

```bash
git clone https://github.com/zishuQ/GeminiPro.git
cd GeminiPro
npm ci --ignore-scripts
npm run build
cp .env.example .env
```

用自己的 HTTPS 地址替换 `.env` 里的示例域名，执行 `npm start`。管理命令分别为 `npm run status`、`npm run code`、`npm run revoke`。没有公网域名时也可以直接运行 `npm test`。

**从 0.1.0 升级**时，旧版源码目录里的 `.env` 仍然有效。改用全局命令前先停止旧进程，用 `geminipro init` 创建用户配置，并核对两个文件中的域名、端口、目录和权限。如果希望复用授权，请保持原配置与链接目标一致。使用 `type -a geminipro` 检查是否有同名旧脚本排在 npm 命令前面。

### 配置参考

命令行版读取 `~/.config/geminipro/config.env`。源码版优先读取仓库根目录下的 `.env`。程序不会自动读取当前工作项目的 `.env`。

```dotenv
PUBLIC_ORIGIN=https://mcp.your-domain.com
PORT=8787
PROJECTS_DIR=~/geminipro-projects
STATE_DIR=~/.local/state/geminipro
ACCESS=read
```

## 公网入口

推荐用独立子域名，例如 `mcp.example.com`。为它配置可信 HTTPS 证书，保留请求方法、请求体、Origin、Authorization、WWW-Authenticate 和响应状态码。关闭缓存，避免在 OAuth 接口前插入额外的网页登录或验证码。不要把端口绑定到所有网卡。

使用 Cloudflare 时，按[官方隧道指南](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/)在运行 GeminiPro 的机器上安装并连接 cloudflared。在隧道中添加公开应用路由，主机名填你的子域名，服务类型选 HTTP，目标填 `127.0.0.1:8787`，路径留空。WSL 用户可以将两个进程都运行在同一 WSL 发行版。

在另一个终端执行下列命令。把示例地址换成你的域名。Windows 用户可在 Git Bash 中执行，或在 PowerShell 中使用 `$origin = "https://mcp.example.com"` 并将 `curl` 换成 `curl.exe`。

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

终端快捷键包括 Enter 打开关联页面、c 复制网址、u 显示网址、o 查看本地状态、h 帮助、q 退出。没有图形界面时直接复制 Server URL。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 没有创建自定义应用入口 | 先核对 [Google 的账号和地区要求](https://support.google.com/gemini/answer/17209137?hl=en) |
| Cloudflare 1033 | 检查隧道连接、网络和 DNS。使用 TUN 时先检查隧道日志，切换网络后可重启隧道进程再测试 |
| 端口占用 | 停掉旧实例，或同时调整配置文件的 PORT 和代理目标 |
| 表单提示请求过期 | 待确认请求仅在内存保留 5 分钟，服务重启或重复提交也会失效。请重新从 Gemini 发起 |
| 来源不匹配 | 核对 PUBLIC_ORIGIN、浏览器地址和代理是否保留 Origin。请保留来源校验 |
| 已关联但看不到文件 | 查看 geminipro status 输出的根目录和软链接目标，显式传入 open_workspace 返回的 workspace_id |
| 重复确认 | 在 Gemini 关联应用中打开 GeminiPro，逐项检查操作权限。[Google 权限说明](https://support.google.com/gemini/answer/18766567?hl=zh-Hans) |
| 需要停用 | 先停止服务，再运行 geminipro revoke，并在 Gemini 中断开连接。长期停用时同时移除公网路由 |

所有配置键都支持带 `GEMINIPRO_` 前缀的环境变量覆盖，例如 `GEMINIPRO_PORT=9000`。请在运行管理命令时使用同样的配置。Linux、macOS 和 WSL 的专用状态目录权限为 700。Windows 下若已有目录允许其他普通用户访问，程序会拒绝启动，请使用新的专用目录。更换端口或状态目录会使用另一份数据库，请先在旧配置下撤销不再需要的授权。

## 开发与测试

在 Node.js 24 下运行以下命令。测试使用临时工作区和模拟 Google 回调，预留本机 18787 与 18789 端口。

```bash
npm ci --ignore-scripts
npm test
npm run test:install
npx playwright install --only-shell chromium
npm run test:browser
npm audit
```

已有 Chromium 可通过 CHROMIUM_PATH 指定可执行文件。浏览器测试使用真实表单和模拟的 Google 端点，不会登录个人账号。正式关联需要自行提供 HTTPS 域名和可用的 Gemini 账号。

[scripts/build.mjs](../scripts/build.mjs) 只处理 npm 安装的 codexpro 0.30.2，在 .runtime 下生成适配后的服务器。构建会校验上游版本和补丁位置，不改全局安装。package.json 覆盖上游的 minimatch 和 zod 版本，构建适配 Zod 4 的记录类型。升级时检查补丁、工具可见性与 OAuth 测试，避免直接编辑生成物。

### 发布包

运行 `npm pack` 生成 npm 安装包，`npm run test:install` 在临时目录中验证全局命令、初始化及三档工具权限。维护者推送与 package.json 版本一致的 `vX.Y.Z` 标签后，GitHub Actions 会构建、验证并在 GitHub Releases 发布 `geminipro.tgz` 和 `SHA256SUMS`。这个工作流不会发布到 npm 注册表。
