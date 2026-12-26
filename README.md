<p align="center"><img src="docs/mark.svg" width="76" alt=""></p>
<h1 align="center">GeminiPro</h1>
<p align="center"><strong>在 Gemini 网页版里，直接审查还没提交的代码。</strong><br>
把本地工作区接入 Gemini，按需搜索代码、查看 Git 差异、修改文件或运行测试。</p>

<p align="center">
  <a href="https://github.com/zishuQ/GeminiPro/releases/latest"><img src="https://img.shields.io/github/v/release/zishuQ/GeminiPro?color=08766b" alt="Release"></a>
  <a href="https://github.com/zishuQ/GeminiPro/actions/workflows/test.yml"><img src="https://github.com/zishuQ/GeminiPro/actions/workflows/test.yml/badge.svg?branch=main" alt="Tests"></a>
  <img src="https://img.shields.io/badge/Node.js-24%2B-08766b" alt="Node.js 24+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-40565c" alt="MIT"></a>
</p>
<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#在-gemini-中关联">网页端图解</a> ·
  <a href="#接入真实项目">项目配置</a> ·
  <a href="#操作权限">操作权限</a> ·
  <a href="#保留原有关联升级">已有用户升级</a> ·
  <a href="docs/setup.md">网络与排障</a> ·
  <a href="docs/README.en.md">English</a>
</p>

<p align="center"><img src="docs/images/task.jpg" width="740" alt="Gemini 网页版输入框中选中 GeminiPro，使用任务模式检查未提交的 Git 差异"></p>

在 Antigravity、VS Code 或其他编辑器里改完代码，切到 Gemini 就能让它检查同一份工作区。无需先提交、推送或手动上传整个仓库。

GeminiPro 是运行在你电脑上的 **MCP 服务**，通过公网 HTTPS 和 OAuth 连接 Gemini 的自定义应用。无需配置 Gemini API Key。默认只读，工具返回的文件内容、路径和命令输出会发送给 Gemini。请先用不含敏感信息的目录测试。

## 快速开始

**先确认账号有入口。** 在电脑浏览器打开 [Gemini 关联应用](https://gemini.google.com/customize/connectors)，确认可以添加自定义应用。Google [当前列出的条件](https://support.google.com/gemini/answer/17209137?hl=en)包括年满 18 岁、位于美国、使用个人 Google 账号且开启历史记录，官方列出的支持语言为英语。下图来自能看到入口的中文界面，账号和界面版本可能有差异。

### 1. 安装 CLI

已经用固定域名关联过 Gemini 的用户，可直接看[保留原有关联升级](#保留原有关联升级)。

Windows、macOS、Linux 和 WSL 均可使用。准备 [Node.js 24+](https://nodejs.org/) 和 npm。查看 Git 差异需安装 Git，Windows 原生执行 Bash 需安装 [Git for Windows](https://gitforwindows.org/)。

```bash
npm install -g https://github.com/zishuQ/GeminiPro/releases/download/v0.4.4/geminipro.tgz
geminipro --version
```

应输出 `0.4.4`。这条命令安装的是 [GitHub Release](https://github.com/zishuQ/GeminiPro/releases/tag/v0.4.4) 提供的预构建包。PowerShell 如果拦截脚本，可使用 `npm.cmd` 和 `geminipro.cmd`。

> **v0.4.4** 支持提前安装 cloudflared。一般用户直接跟着向导操作即可。安装 GeminiPro 本身不会创建隧道或修改系统网络设置。

### 2. 选择公网入口

**第一次用，没买域名？** 运行下面这条命令，选 **1**。安装后直接输入 `geminipro` 也可以，首次在交互终端运行会打开向导。

```bash
geminipro setup
```

| 向导选项 | 适合谁 | 谁负责启动公网入口 |
| --- | --- | --- |
| **1 · Cloudflare Quick** | 想马上试用，没有域名或 Cloudflare 账号 | GeminiPro 自动准备 cloudflared 并申请临时地址 |
| **2 · Cloudflare Named** | 有自己的域名，希望退出 GeminiPro 时一起关闭隧道 | GeminiPro 启动你创建好的固定隧道 |
| **3 · ngrok** | 已有 ngrok 账号，想用分配的开发域名 | GeminiPro 启动本机已登录的 ngrok |
| **4 · Tailscale Funnel** | 电脑已加入 Tailscale，允许公开服务 | GeminiPro 通过本机 Tailscale 发布 HTTPS |
| **5 · External HTTPS** | 已有常驻 Cloudflare Tunnel、Nginx 或其他反向代理 | 现有服务继续转发，GeminiPro 只启动本地 MCP |

**点开与你的情况对应的一项即可。** 以下示例使用本地端口 `8787`。向导里的公网地址填网站根地址，Gemini 网页里才填带 `/mcp` 的 **Server URL**。

<details>
<summary><strong>1 · Cloudflare Quick</strong>　不注册账号，先读一个测试文件</summary>

1. 在向导中输入 `1`，主工作目录先用默认的 `~/geminipro-projects`。第一次测试请确认其中没有私密文件或指向其他项目的链接。
2. 本地端口和权限直接回车，使用 `8787` 和 `read`。核对目录和额外项目，输入 `y`。
3. 缺少 cloudflared 时，GeminiPro 会下载对应平台的官方版本，核对 SHA-256 后放到用户目录。无需自己运行 cloudflared。
4. 看到 `OK Public HTTPS` 后按 Enter 打开 Gemini，或复制终端显示的 `https://随机名称.trycloudflare.com/mcp`。保留这个终端窗口。

按 `q` 会关闭临时隧道。下次启动若地址变了，需要用新地址重新关联。希望长期保留同一个地址，可选 2 或 5。

</details>

<details>
<summary><strong>2 · Cloudflare Named</strong>　用自己的域名，由 GeminiPro 启停隧道</summary>

如果操作系统已经在运行同一条隧道，直接选 **5**。以下步骤适合还没有运行连接器的用户。

1. 将域名接入 Cloudflare。在[控制台](https://dash.cloudflare.com/)打开 **Networking → Tunnels → Create a tunnel**，例如命名为 `geminipro`。用 GeminiPro 管理时，跳过安装常驻系统服务的命令。
2. 打开隧道的 **Routes → Add route → Published application**。选择域名，子域填写 `mcp`，Path 留空。服务类型选 HTTP，目标填 `127.0.0.1:8787`。
3. 在 **Overview → Tunnel token** 复制[隧道令牌](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/remote-tunnel-permissions/)。在项目外新建一个仅自己可读的纯文本文件，例如 `~/geminipro-token.txt`，只保存令牌本身。不要把安装命令或令牌粘贴到向导里。
4. 向导选 `2`，输入刚才配置的公网地址，例如 `https://mcp.example.org`。Token 文件路径填 `~/geminipro-token.txt`。选择工作目录、端口 `8787`、权限 `read`，输入 `y`。
5. 等控制台显示 **Healthy**，终端出现 `OK Public HTTPS`，在 Gemini 里使用自己的 `https://mcp.example.org/mcp`。

已有本地管理的 YAML 或隧道名称？参阅[本地隧道配置示例](docs/setup.md#固定域名)。CLI 能准备连接器，域名、路由和隧道仍需在 Cloudflare 配好。

</details>

<details>
<summary><strong>3 · ngrok</strong>　用账号自带的开发域名</summary>

1. [安装 ngrok](https://ngrok.com/download)，打开[账号的 Authtoken 页面](https://dashboard.ngrok.com/get-started/your-authtoken)，在自己的终端运行页面提供的 `ngrok config add-authtoken` 命令。不要分享含令牌的命令。
2. 运行 `ngrok config check` 检查配置。在 [Domains](https://dashboard.ngrok.com/domains) 找到账号分配的 Dev Domain，例如 `your-name.ngrok-free.dev`。
3. 向导选 `3`，填自己的 `https://your-name.ngrok-free.dev`。选择目录、端口和权限，输入 `y`。GeminiPro 会启动 ngrok，无需另外运行 `ngrok http`。
4. 等 `OK Public HTTPS`。若提示域名已占用，检查是否已有 ngrok 进程发布同一地址。希望沿用它时选 5。

</details>

<details>
<summary><strong>4 · Tailscale Funnel</strong>　用设备的 ts.net 地址</summary>

1. [安装并登录 Tailscale](https://tailscale.com/download)。运行 `tailscale status` 确认本机已连接，再用 `tailscale funnel status` 查看现有发布规则。
2. **Funnel 会向公网开放服务。** 首次启用前确认本机 `8787` 和设备公网 HTTPS 端口没有其他服务占用。运行 `tailscale funnel 8787`，按[官方说明](https://tailscale.com/docs/features/tailscale-funnel)在浏览器确认权限。记下终端显示的 `https://设备名.网络名.ts.net`，按 Ctrl+C 停止这次临时转发。
3. 向导选 `4`，输入刚记下的完整 HTTPS 地址。选择目录、本地端口 `8787` 和权限，输入 `y`。如组织禁止 Funnel，需由管理员先开放权限。
4. 确认终端显示 `OK Public HTTPS`。只有私网设备能访问的 Tailscale Serve 地址不能供 Gemini 网页端使用。

</details>

<details>
<summary><strong>5 · External HTTPS</strong>　已有常驻隧道或反向代理</summary>

1. 保持原来的隧道和代理运行。将独立域名的**全部路径**转发到 `http://127.0.0.1:8787`。Cloudflare 的 Published application 路由中 Path 留空，OAuth 发现、注册和授权也需要经过这个入口。
2. 首次配置选 `5`，填自己的 `https://mcp.example.org`，选择目录和权限。本地端口要与代理目标一致。输入 `y` 后只启动本机服务，沿用原有 DNS、TUN 和系统隧道。
3. 在另一个终端运行 `geminipro doctor`，检查本机和公网。若只有本机通过，请核对[回源地址和代理规则](docs/setup.md#验证公网入口)。

已保存 `TUNNEL=none` 和固定域名的用户，直接沿用原启动脚本或运行 `geminipro start`。旧版固定域名配置未写 `TUNNEL` 时也默认使用此方式。

</details>

**以后怎么启动？** 向导确认后默认已经启动，无需再开一个实例。按 `q` 停止。以后在同一系统账号下运行以下命令，复用已保存的配置。

```bash
geminipro start
```

<details>
<summary>现在只想提前下载 cloudflared，或者先配好、稍后再启动</summary>

下面两种做法任选其一。首次直接用向导的用户可跳过。

- **只预装**。运行 `geminipro install-cloudflared`。下载并校验固定版本，显示安装路径，不改配置、不开端口。之后运行 `geminipro setup`。
- **先配好**。运行 `geminipro setup --no-start`。选 1 或 2 时默认检查并准备 cloudflared，保存配置后退出。需要时运行 `geminipro start`。

不允许自动下载时，使用 `geminipro setup --no-start --no-install-cloudflared`。已有客户端可以用 `--cloudflared` 指定绝对路径。[安装位置和平台说明](docs/setup.md#临时测试)

</details>

### 3. 检查连接

终端出现 `GeminiPro ready` 表示本机已就绪。等待 `OK Public HTTPS`，或保持该窗口运行，在另一个终端执行以下命令。

```bash
geminipro doctor
```

本机和公网检查都通过后，再去 Gemini 关联。下面是固定域名的启动示例。

<p align="center"><img src="docs/images/terminal.jpg" width="720" alt="启动输出节选，① Server URL 用于添加应用，② Owner PIN 是本机一次性授权码，图中已遮挡"></p>

- **① Server URL** 用于添加应用。在交互终端按 `Enter` 打开关联页，按 `c` 复制地址，按 `u` 再次显示地址。
- **② Owner PIN** 是 18 位一次性授权码。仅在你自己的授权页输入，别发到聊天里，也别拼进 URL。找不到时，在另一个交互终端运行 `geminipro code`。

如果只有本机检查通过，请先[排查公网入口](docs/setup.md#验证公网入口)。

## 在 Gemini 中关联

### 1. 打开自定义应用

直接打开 [关联应用](https://gemini.google.com/customize/connectors)，或从 Gemini 网页侧栏进入。第一次添加时也可能直接显示网址输入框。如果终端已打开连接表单，跳到下一步。

| 侧栏 ① 更多 → ② 自定义 | 顶部 ① 关联应用 → ② ＋ 自定义 |
| --- | --- |
| ![更多菜单中的自定义入口](docs/images/sidebar.jpg) | ![关联应用页面的添加按钮](docs/images/connectors.jpg) |

部分界面将入口放在「设置 → 关联应用」或「个性化智能服务」下。若始终没有入口，请先核对[账号要求](https://support.google.com/gemini/answer/17209137?hl=en)。

### 2. 填写服务器地址并完成授权

| Gemini 网页端 | 自己的 GeminiPro 授权页 |
| --- | --- |
| ![MCP 服务器网址与其他设置，客户端 ID 和密钥留空](docs/images/server-url.jpg) | ![核对自己的域名和访问范围，输入本机授权码后确认](docs/images/owner-pin.jpg) |
| **①** 粘贴完整 Server URL。**②** 客户端 ID 和密钥留空，GeminiPro 支持 OAuth 动态注册。**③** 点「下一个」，按提示继续。 | **①** 核对地址栏域名和授权范围。**②** 输入当前 Owner PIN。**③** 点「确认授权并返回 Gemini」。 |

「其他设置」在图中展开是为了展示两个空字段，实际使用时可以保持收起。若页面提示请求已过期，请回到 Gemini 重新发起连接。等待确认的页面有效期为 5 分钟，期间不要重启服务。

### 3. 保存自定义应用

回到 Gemini 后，① 将应用命名为 **GeminiPro**，② 展开「可执行的操作」核对工具，③ 点击右下角的「关联」。看到工具列表后还需要完成这一步。

<p align="center"><img src="docs/images/save.jpg" width="405" alt="保存自定义应用，核对名称、工具列表，点击右下角关联"></p>

图中展示的是 `full` 模式的 28 个工具。**默认只读模式有 10 个工具**，看不到 `write` 和 `bash` 属于正常情况。

### 4. 第一次调用

在关联应用中打开 **GeminiPro**，点 ①「⋯」→ ②「立即使用」。也可以新建对话，输入 `@`，从候选列表选中 **GeminiPro**，切到「任务」模式。

<p align="center"><img src="docs/images/use-now.jpg" width="690" alt="GeminiPro 详情页右上角更多菜单中的立即使用"></p>

第一次建议验证一个只有本机知道的值。在**另一终端**进入默认工作目录，生成一个随机文件。已自定义 `PROJECTS_DIR` 时，第一行改为进入对应目录。

```bash
cd ~/geminipro-projects
node -e "const id = require('node:crypto').randomUUID();
const file = 'probe-' + id.slice(0,8) + '.txt';
const value = id.slice(9);
require('node:fs').writeFileSync(file, value, {flag:'wx'});
console.log(file, value)"
```

把下面的文件名替换为刚打印的文件名，**只给文件名，不要给文件内容**。

> @GeminiPro 请打开当前工作区，读取 probe-12345678.txt，只返回文件原文，不运行命令。

返回值和终端里的随机内容一致，就验证了从 Gemini 到本地文件的完整链路。测试后可删除刚创建的文件。若只看到「已签发令牌」或工具列表，请继续完成这次读取。

### 自动续期与重新关联

**使用固定地址、授权范围不变时，通常只需关联一次。** 重启后即使终端显示新的 Owner PIN，也可以直接在 Gemini 里使用原应用。

访问令牌有效期为 **1 小时**。到期后，Gemini 可以用刷新令牌自动续期。每次成功续期都会替换旧刷新令牌，新令牌从此时起有效 **90 天**。连续 90 天未成功续期、授权被撤销、Quick 临时地址变化或项目权限范围改变，都需要重新关联。

**v0.4.3 网页端实测** · 等访问令牌自然过期后，用原应用读取两个本地项目。Gemini 自动续期，服务同时签发了新的刷新令牌，全程没有要求输入 PIN。返回的 11 行内容与本地文件逐行一致，服务日志中没有出现转发头限流警告，隧道也没有返回 HTTP 429。

想自己验证时，先运行 `geminipro status` 查看本地刷新授权。访问令牌过期后，用原应用读取一个新建的测试文件，核对返回值和服务终端里的 `OK Google OAuth 令牌已签发`。如果遇到 [HTTP 429 或重复授权](docs/setup.md#常见问题)，先检查日志，保留原应用和授权库。

## 接入真实项目

按 `q` 停止 GeminiPro。程序会关闭自己启动的隧道，外部管理的服务继续运行。打开 `geminipro --help` 显示的配置文件，默认是 `~/.config/geminipro/config.env`，Windows 对应 `%USERPROFILE%\.config\geminipro\config.env`。

**单个项目** · 将 `PROJECTS_DIR` 设为项目绝对路径，例如 `PROJECTS_DIR=D:/work/my-project` 或 `PROJECTS_DIR=~/work/my-project`。不要把整个家目录作为工作区。

**多个项目** · 可以直接登记已有目录。将示例路径替换成实际项目目录，Windows 也可用 `D:/work/web`。

```bash
geminipro settings set --project ~/work/web --project ~/work/api
geminipro settings show
geminipro start
```

用 `--remove-project 路径` 删除一项，`--clear-projects` 清空显式登记的列表。两者都会保留磁盘上的文件、主工作目录和目录链接。

**沿用目录链接** · 也可以把每个项目链接到主工作目录下。两种方式可同时使用。

```powershell
# Windows PowerShell
New-Item -ItemType Junction -Path "$HOME\geminipro-projects\my-project" -Target 'D:\work\my-project'
```

```bash
# Linux / macOS / WSL
ln -s "$HOME/work/my-project" "$HOME/geminipro-projects/my-project"
```

运行 `geminipro status` 核对 Workspace 和 Projects，再执行 `geminipro start`。服务会加载工作目录和顶层非隐藏目录链接，跳过失效链接。**域名、访问模式、工作目录或实际项目列表改变后需要重新关联**。如果已经确定项目，首次授权前就配置好可以少关联一次。

`list_workspaces` 直接返回主工作区和所有有效的授权项目，无需逐个打开。`project_count` 只统计额外项目，`count` 包含主工作区。同一项目的多个目录链接合并到 `aliases`，失效链接会跳过。项目同名时可按 `workspace_id` 区分。项目列表不展示绝对路径。

| 场景 | 可以直接发给 Gemini 的指令 |
| --- | --- |
| 列出可用项目 | 调用 `list_workspaces`，列出所有已授权的项目名和快捷方式，单独标明主工作区。 |
| 多项目切换 | 从 `list_workspaces` 中找到 my-project，把对应的 `workspace_id` 传给 `tree` 和 `read`，只读查看 README。 |
| 阅读代码 | 找出登录接口的入口、校验逻辑和对应测试，标明文件路径和行号。 |
| 代码审查 | 分别检查暂存区和未暂存的 Git 差异，按影响程度列出风险和缺失的测试。先别改文件。 |
| 局部修改 | 只修改指定函数，保留工作区的其他改动，完成后展示 diff。需要 edit 或 full。 |

## 操作权限

**本机决定提供哪些工具。** 使用 `geminipro settings set --access edit` 或编辑配置文件中的 `ACCESS`，保存后重启并重新关联。

| 配置 | 工具数 | 能力 |
| --- | ---: | --- |
| `ACCESS=read` 默认 | 10 | 浏览、搜索、读取文件和图片、查看 Git 状态和差异 |
| `ACCESS=edit` | 13 | 额外开放 write、edit、apply_patch |
| `ACCESS=full` | 28 | 额外开放 Bash、项目分析、上下文导出、任务交接等 |

**Gemini 决定何时询问。** 以写文件为例，① 展开核对操作及参数，②「允许一次」只批准当前操作，③「始终允许」会记住该操作的选择。点「查看权限」可检查设置。即使选择始终允许，Gemini 仍可能要求确认部分操作。[Google 操作权限说明](https://support.google.com/gemini/answer/18766567?hl=zh-Hans)

<p align="center"><img src="docs/images/confirm.jpg" width="700" alt="Gemini 请求使用 write，展开操作详情后可选择允许一次或始终允许"></p>

> [!WARNING]
> 完整 Bash 拥有启动服务的系统用户权限，可访问工作区之外的数据。建议在隔离环境中运行，对写入和命令保留人工确认。请勿授权含有凭据的目录、公开授权码或分享完整 OAuth 链接。[安全说明](SECURITY.md)

## 日常使用与升级

日常启动只需运行 `geminipro start`。使用外部转发时，先确认现有隧道在线。关于重启后的 PIN 和授权有效期，见[自动续期说明](#自动续期与重新关联)。

| 命令 | 用途 |
| --- | --- |
| `geminipro setup` | 首次设置或修改配置，确认后启动。加 `--no-start` 只做准备 |
| `geminipro install-cloudflared` | 提前下载并校验连接器，无需先配置域名 |
| `geminipro doctor` | 检查本机、OAuth 和公网转发。加 `--local` 只查本机 |
| `geminipro settings set --project PATH` | 追加项目，可重复指定 |
| `geminipro autostart status` | 查看[登录自启](docs/setup.md#登录自启)，默认关闭 |
| `geminipro init` | 创建初始配置，保留已有配置 |
| `geminipro start` 或 `geminipro` | 前台运行，按 `q` 或 `Ctrl+C` 退出 |
| `geminipro status` | 查看配置、项目和本地刷新授权状态 |
| `geminipro code` | 在另一个交互终端显示当前授权码 |
| `geminipro revoke` | 撤销当前实例的客户端注册与令牌 |
| `geminipro --help` | 查看命令和配置文件路径 |

### 保留原有关联升级

适用于已安装正式版 CLI、使用固定 HTTPS 地址且刷新授权仍有效的用户。升级前先运行 `geminipro status`，核对域名、端口、工作目录、项目列表和权限。用 `geminipro --help` 找到配置文件，备份配置和 `STATE_DIR` 时请妥善保护其中的凭据。

1. 在运行 GeminiPro 的终端按 `q` 退出。若使用后台服务，只停止 GeminiPro。保留已有的 Cloudflare Tunnel、反向代理和 TUN 设置。
2. 用原来的系统账号和 npm 安装位置升级。下面的命令从 [GitHub 最新正式版](https://github.com/zishuQ/GeminiPro/releases/latest) 下载安装包。

```bash
npm install -g --prefer-online https://github.com/zishuQ/GeminiPro/releases/latest/download/geminipro.tgz
geminipro --version
geminipro status
```

3. 确认版本已更新、原来的项目和授权仍在，再用原启动脚本或 `geminipro start` 启动。已有系统隧道的配置应为 `TUNNEL=none`，无需重跑 `setup`。
4. 在另一个终端运行 `geminipro doctor`，确认本机与公网检查都通过。回到原来的 Gemini 应用，请它调用 `list_workspaces` 核对项目，无需先删除应用。

| 升级时遇到的情况 | 怎么处理 |
| --- | --- |
| 出现新的 Owner PIN | 每次启动都会更新 PIN。`status` 显示刷新授权有效时，可直接沿用原来的关联 |
| 版本号没变 | 用 `type -a geminipro` 或 PowerShell 的 `Get-Command geminipro -All` 检查同名命令。自定义脚本若固定指向旧版本，还需更新脚本内的程序路径 |
| 提示未关联 | 启动前先核对 `PORT`、`STATE_DIR` 和运行账号。端口或状态目录不同会打开另一份授权库 |
| 域名、访问模式、主目录或项目范围变了 | 先确认变更符合预期。用新范围启动会使旧授权失效，需重新关联。Quick 临时地址变化也需重新关联 |

> [!IMPORTANT]
> 早期自建脚本可能使用缺少权限范围记录的旧授权库。请先离线备份，并在副本上验证兼容性。直接用新版启动可能清除旧授权。不要把 SQLite 文件、令牌或 PIN 发到 Issue。

### 停用与排障

**停用** · 已开登录自启的用户先运行 `geminipro autostart uninstall`。停止服务，运行 `geminipro revoke`，在 Gemini 解除关联并关闭公网路由。卸载命令为 `npm uninstall -g geminipro`。

**排障** · 遇到 401、403、Cloudflare 1033、重复授权或只有工具列表却读不到文件，请按[连接与排障](docs/setup.md#常见问题)逐项检查。提交 [Issue](https://github.com/zishuQ/GeminiPro/issues) 前请移除个人路径和凭据。

## 开发与致谢

GeminiPro 是面向个人自托管的社区项目，与 Google、OpenAI 无官方隶属关系。工作区、文件、Git 和终端工具基于 [CodexPro](https://github.com/rebel0789/codexpro) 0.30.2，感谢上游贡献者。本项目增加了 Gemini 接入、OAuth 动态注册与 PKCE、本机授权页、持久授权和权限分组。

[源码安装](docs/setup.md#安装选项) · [开发与测试](docs/setup.md#开发与测试) · [安全说明](SECURITY.md) · [MIT 许可证](LICENSE)
