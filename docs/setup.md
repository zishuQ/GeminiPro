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
node src/cli.mjs setup
```

向导默认保存并启动，下次执行 `npm start`。如果希望配置随源码目录隔离，先复制 `.env.example` 为 `.env` 再运行向导。管理命令分别为 `npm run status`、`npm run code`、`npm run revoke`。没有公网域名时也可以直接运行 `npm test`。

**从 0.1.0 升级**时，旧版源码目录里的 `.env` 仍然有效。改用全局命令前先停止旧进程，用 `geminipro init` 创建用户配置，并核对两个文件中的域名、端口、目录和权限。如果希望复用授权，请保持原配置与链接目标一致。使用 `type -a geminipro` 检查是否有同名旧脚本排在 npm 命令前面。

**从 0.3 升级**时，配置和状态目录都可以沿用。缺少 `TUNNEL` 等同于 `none`。已有系统服务时直接 `geminipro start`，无需重新登录 Cloudflare。若已有同名脚本，在 PowerShell 用 `Get-Command geminipro -All`，在 Bash 用 `type -a geminipro` 确认启动的是哪个版本。

### 配置参考

命令行版读取 `~/.config/geminipro/config.env`。源码版优先读取仓库根目录下的 `.env`。程序不会自动读取当前工作项目的 `.env`。

```dotenv
TUNNEL=none
PUBLIC_ORIGIN=https://mcp.your-domain.com
PORT=8787
PROJECTS_DIR=~/geminipro-projects
STATE_DIR=~/.local/state/geminipro
ACCESS=read
```

`geminipro setup` 和 `geminipro settings set` 写入配置，`start` 参数只对这一次生效。运行时命令行参数优先于 `GEMINIPRO_` 环境变量，最后才是配置文件。使用 `GEMINIPRO_CONFIG_FILE` 可指定独立的绝对配置路径。同时运行多个实例还需分别设置端口、工作目录、状态目录和公网入口。

```bash
geminipro setup --yes --no-start --tunnel none --hostname mcp.example.org --port 8787 --access read
geminipro settings set --project ~/work/web --project ~/work/api
geminipro settings show
geminipro start
```

将示例域名和路径换成自己的。`--root` 设置主目录，`--project` 可重复使用。`--remove-project` 从额外目录列表删除指定路径，`--clear-projects` 清空整个额外列表。若主目录下仍有指向该项目的非隐藏目录链接，它还会出现在授权范围里。工作区变化后重启并核对 `geminipro status`，再去 Gemini 重新关联。

## 公网入口

推荐用独立子域名，例如 `mcp.example.com`。为它配置可信 HTTPS 证书，保留请求方法、请求体、Origin、Authorization、WWW-Authenticate 和响应状态码。关闭缓存，避免在 OAuth 接口前插入额外的网页登录或验证码。不要把端口绑定到所有网卡。

### 提前准备 cloudflared

选 Quick 或 Named 时，向导会在确认后准备所需的 cloudflared。选 ngrok、Tailscale Funnel 或 External HTTPS 时不会下载或启动 cloudflared。没有必要在 npm 安装阶段为每台机器都装一份。

| 想做什么 | 运行命令 | 下一步 |
| --- | --- | --- |
| 只安装或重新下载固定版本 | `geminipro install-cloudflared` | 记下输出的路径，首次运行 `geminipro setup` |
| 先保存配置，暂不开端口 | `geminipro setup --no-start` | 准备好后用 `geminipro start` |
| 离线保存配置 | `geminipro setup --no-start --no-install-cloudflared` | 手动安装后用 `geminipro start --cloudflared 绝对路径` |
| 恢复自动下载 | `geminipro settings set --install-cloudflared` | 用 `geminipro start` 启动 |

预装命令只写入用户缓存，不修改系统 PATH 或隧道配置。如果机器上有多个版本，向导可以用 `geminipro setup --cloudflared 绝对路径` 固定要使用的文件。看到 `Saved` 后即使下载失败，配置也已保存。检查 GitHub 连接后可直接运行 `geminipro start` 重试。校验失败时不要手动执行未通过验证的文件。

### 临时测试

第一次运行 `geminipro setup` 选择 1。也可以用下列命令只试一次，已有配置不会被覆盖。请使用空的专用目录，已有配置中的额外项目仍会生效，除非加上 `--clear-projects`。

```bash
geminipro quick --root ~/geminipro-demo --clear-projects --access read --port 8788
```

启动时程序先占用本地回环端口，再启动 [Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)，从子进程读取临时地址并设置 OAuth。无需登录 Cloudflare。按 `q` 退出，程序会停止本次启动的连接器。地址变化时需要更新 Gemini 应用并重新关联。Quick 的授权存在 `STATE_DIR/quick`，不影响相同端口的固定域名授权。使用临时参数时，管理命令也带上对应参数，例如 `geminipro doctor --tunnel cloudflare --port 8788`。

程序按 `--cloudflared` 指定路径、PATH、用户缓存的顺序查找。缺少程序时，会从 [Cloudflare 官方 Release](https://github.com/cloudflare/cloudflared/releases/tag/2026.12.2) 下载适配的文件，在解压或执行前核对 SHA-256，安装到 `~/.local/share/geminipro/bin/2026.12.2`。Windows ARM 等缺少对应安装包的平台请自行安装并指定路径。`--no-install-cloudflared` 禁止下载，`--install-cloudflared` 重新允许下载。Quick 不提供稳定地址或可用性保证。如果已有 cloudflared 配置导致临时隧道启动失败，请保留原配置，选外部转发或使用独立环境。

### 固定域名

以 [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) 为例，先将域名接入 Cloudflare。以下名称以英文控制台为例。

1. 进入 Cloudflare 控制台的 **Networking → Tunnels**，点击 **Create a tunnel**，填写隧道名称，例如 `geminipro`。已有隧道可跳到第 3 步。以下步骤采用系统服务管理连接器，希望随 GeminiPro 启停时，请参阅 [README 的第 2 项](../README.md#2-选择公网入口)。
2. 选择本机操作系统，按控制台生成的命令安装并启动连接器，确认隧道在线。命令含私密令牌，切勿贴进聊天、Issue 或仓库。WSL 用户可将 cloudflared 与 GeminiPro 运行在同一发行版。
3. 在隧道中打开 **Routes → Add route → Published application**。选择域名，子域填 `mcp`，**Path 留空**。Service URL 填 `http://127.0.0.1:8787`。若界面将协议和地址分开，选 HTTP，地址只填 `127.0.0.1:8787`。
4. 保存后，在 `geminipro setup` 选择 5，输入完整公网地址（例如 `https://mcp.example.org`）并确认启动。Gemini 表单使用终端里的完整 **Server URL**，示例为 `https://mcp.example.org/mcp`。示例域名请换成自己的。
5. 使用自建代理时同样转发整站。保留 OAuth 发现、注册、授权、回调流程中的原始请求方法和标头，不要将所有请求重写到 `/mcp`。

**已有系统隧道时到这里就可以了。** 不要再启动同一隧道的第二个连接器。`--tunnel none` 只启动本机服务，保留 TUN、DNS、代理和隧道设置。

**希望 CLI 管理连接器**时，先在 Cloudflare 完成域名、隧道和路由配置，并确保没有其他服务负责这个连接器。下列三种启动方式选择一种。临时运行用 `stable`，长期保存把 `stable` 换成 `setup --tunnel cloudflare-named`。

```bash
# 控制台管理的隧道。Token 文件只存令牌，放在工作区外
geminipro stable --hostname mcp.example.org --cloudflare-token-file ~/.cloudflared/geminipro-token

# 本地管理的隧道。YAML 文件包含隧道 ID、凭据路径和转发规则
geminipro stable --hostname mcp.example.org --cloudflare-config ~/.cloudflared/geminipro.yml

# 已有本地命名隧道、名称解析凭据和 DNS 路由
geminipro stable --hostname mcp.example.org --tunnel-name geminipro
```

`--stable` 等同于 `--tunnel cloudflare-named`。`--url` 和 `--hostname` 可互换，填写站点根地址，省略 `/mcp`。Token 文件模式和 YAML 模式的回源端口由控制台或 YAML 决定，请与 `--port` 保持一致。应用不会创建 Cloudflare 账户、隧道或 DNS 记录。不要直接在命令行里粘贴 Token。

### 其他公网入口

以下是单次启动的示例。用向导选 3 或 4 可保存配置。示例主机名需要替换。

```bash
geminipro ngrok --hostname your-domain.ngrok-free.dev
geminipro tailscale --hostname your-device.your-tailnet.ts.net
```

- [ngrok](https://ngrok.com/docs/agent/cli/) 需要已配置凭据的客户端和可用域名。可通过 `--ngrok-config` 指定配置文件，用 `--ngrok` 指定程序路径。
- [Tailscale Funnel](https://tailscale.com/docs/reference/tailscale-cli/funnel) 需要本机已登录、具备 Funnel 权限和 HTTPS 域名。用 `--tailscale` 指定程序路径。支持 443、8443、10000。Funnel 会公开该端口，使用前先确认端口没有其他发布规则。

### 登录自启

默认关闭。先用默认配置文件保存固定地址，确认 `geminipro doctor` 和实际文件读取都通过，再按需安装。示例中的前两条命令用于启用和查看状态。

```bash
geminipro autostart install
geminipro autostart status
```

Windows 写入当前用户启动文件夹的快捷方式，macOS 写入用户 LaunchAgent，Linux / WSL 写入 systemd 用户单元并创建启用链接。需要对应用户会话，WSL 仍需先启动发行版。登录环境的 PATH 可能不同，建议保存客户端的绝对路径。自启使用保存的权限和工作区，后台运行时可在交互终端执行 `geminipro code`。

`geminipro autostart uninstall` 移除本工具创建的登录项。安装和移除都不接管当前进程。更换 Node 安装路径或卸载 CLI 前先移除登录项。Quick 地址、临时配置文件覆盖和临时命令参数不适合自启。

### 验证公网入口

启动后在另一个终端运行 `geminipro doctor`，也可用 `geminipro connection-test`。它检查客户端程序、本机响应、两份 OAuth 发现文档、匿名请求的 401 和认证响应头，并比对同一进程的实例标识。`doctor --local` 仅检查本机。`start --no-public-check` 可跳过启动时的公网探测，不会阻止所选隧道对外提供服务。

在另一个终端执行下列命令。把示例地址换成你的域名。Windows 用户可在 Git Bash 中执行，或在 PowerShell 中使用 `$origin = "https://mcp.example.org"` 并将 `curl` 换成 `curl.exe`。

```bash
origin=https://mcp.example.org
curl -i http://127.0.0.1:8787/.well-known/oauth-protected-resource/mcp
curl -i "$origin/.well-known/oauth-protected-resource/mcp"
curl -i "$origin/.well-known/oauth-authorization-server"
curl -i "$origin/mcp"
```

前三项应返回 HTTP 200 和 JSON。最后一项未携带令牌，应返回 HTTP 401，并包含 `WWW-Authenticate`。这一步可以确认匿名调用被拒绝。若返回的是代理登录页或 HTML 验证码，请检查代理规则。公网发现文档中的 resource 必须等于实际 Server URL。

[返回 README 继续网页授权](../README.md#在-gemini-中关联)

### 新隧道首次连接

v0.4.3 起，启动检查会在连接重置、超时或部分临时网关错误后重试当前失败的请求。三个检查共用最多 8 次重试，间隔从 1 秒逐步增加到 10 秒，整个公网检查最多 60 秒。`geminipro doctor` 的公网部分最多 20 秒、重试 3 次。本机检查、OAuth 授权、令牌兑换和工具调用均不使用这套重试策略。

看到 `OK Public HTTPS` 即可继续。若最终仍报 `ECONNRESET`，保持服务运行，用 `geminipro doctor --local` 和 `geminipro doctor` 区分本机与公网问题。若仅公网失败，检查隧道和代理日志。实例不一致、发现文档错误或匿名访问未按要求返回 401 等校验失败需要检查配置。无需先撤销授权或关闭 TUN。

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
| Cloudflare 1033 | 检查隧道连接、网络和 DNS。使用 TUN 时保留 TUN，先对照本机和公网检查结果，再查看对应连接器的日志与路由 |
| 未能自动向此服务器注册 | 用 `geminipro --version` 核对运行版本。v0.4.2 修复了 Gemini 同时提交正式和测试回调地址时的注册错误。升级后用当前 Server URL 重试，客户端 ID 和密钥留空。仍失败时检查代理是否允许 `POST /register` 直达服务 |
| 重启后又看到 PIN | 新 PIN 用于新的关联请求。先运行 `geminipro status`，核对端口、状态目录和项目范围，再从原应用读取测试文件。详见[自动续期](../README.md#自动续期与重新关联) |
| 终端出现 `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` | 这是代理转发头与限流配置相关的警告。检查正在运行的服务版本及脚本指定的 CLI 路径。v0.4.3 起按实例和接口计数，转发头不影响额度。是否真的超限，请查同一时间段的 HTTP 429 响应 |
| OAuth 接口返回 429 | 同一服务的请求按接口共享限额。检查重复注册或异常请求，等限流窗口恢复。请在可信入口另设按来源限流，详见[安全说明](../SECURITY.md#授权生命周期) |
| Gemini 连接时报 401 | 不带令牌直接访问 /mcp 返回 401 是预期行为。若关联一直失败，确认代理保留 WWW-Authenticate 和 Authorization，且发现文档指向当前域名 |
| 授权页 403 | 从 Gemini 重新发起，核对 PUBLIC_ORIGIN 与地址栏域名，并确认代理保留 Origin。授权期间请勿重启服务 |
| 隧道返回 502 | 先确认本机发现地址能返回 JSON，再检查隧道目标的协议、端口和所在系统。容器内的 127.0.0.1 指向容器自身 |
| 端口占用 | 停掉旧实例，或同时调整配置文件的 PORT 和代理目标 |
| 表单提示请求过期 | 待确认请求仅在内存保留 5 分钟，服务重启或重复提交也会失效。请重新从 Gemini 发起 |
| 来源不匹配 | 核对 PUBLIC_ORIGIN、浏览器地址和代理是否保留 Origin。请保留来源校验 |
| 已关联但看不到文件 | 先核对 geminipro status，再让 Gemini 调用 list_workspaces 并把项目的 workspace_id 传给 read。失效链接会跳过，新增目录须重启后生效 |
| 重复确认 | 在 Gemini 关联应用中打开 GeminiPro，逐项检查操作权限。[Google 权限说明](https://support.google.com/gemini/answer/18766567?hl=zh-Hans) |
| 需要停用 | 先停止服务，再运行 geminipro revoke，并在 Gemini 中断开连接。长期停用时同时移除公网路由 |

所有配置键都支持带 `GEMINIPRO_` 前缀的环境变量覆盖，例如 `GEMINIPRO_PORT=9000`。请在运行管理命令时使用同样的配置。Linux、macOS 和 WSL 的专用状态目录权限为 700。Windows 下若已有目录允许其他普通用户访问，程序会拒绝启动，请使用新的专用目录。更换端口或状态目录会使用另一份数据库，请先在旧配置下撤销不再需要的授权。

## 开发与测试

在 Node.js 24 下运行以下命令。测试使用临时工作区和模拟 Google 回调，预留本机 18787 与 18789 端口。

```bash
npm ci --ignore-scripts
npm test
npm run test:install
npm run test:download
npx playwright install --only-shell chromium
npm run test:browser
npm audit
```

`npm run test:download` 在临时目录下载真实 cloudflared，检查校验和与可执行性。隧道生命周期使用模拟子进程，登录项测试写入临时目录。Linux 和 macOS 可用 `python3 test/terminal.py` 在伪终端验证首次启动、快捷键和隧道退出。已有 Chromium 可通过 CHROMIUM_PATH 指定可执行文件。浏览器测试使用真实表单和模拟的 Google 端点，不会登录个人账号。正式关联需要自行提供 HTTPS 域名和可用的 Gemini 账号。

[scripts/build.mjs](../scripts/build.mjs) 只处理 npm 安装的 codexpro 0.30.2，在 .runtime 下生成适配后的服务器。构建会校验上游版本和补丁位置，不改全局安装。package.json 覆盖上游的 minimatch 和 zod 版本，构建适配 Zod 4 的记录类型。升级时检查补丁、工具可见性与 OAuth 测试，避免直接编辑生成物。

### 发布包

运行 `npm pack` 生成 npm 安装包，`npm run test:install` 在临时目录中验证全局命令、初始化及三档工具权限。维护者推送与 package.json 版本一致的 `vX.Y.Z` 标签后，GitHub Actions 会构建、验证并在 GitHub Releases 发布 `geminipro.tgz` 和 `SHA256SUMS`。这个工作流不会发布到 npm 注册表。
