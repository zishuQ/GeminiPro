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
  <a href="docs/setup.md">网络与排障</a> ·
  <a href="docs/README.en.md">English</a>
</p>

<p align="center"><img src="docs/images/task.jpg" width="740" alt="Gemini 网页版输入框中选中 GeminiPro，使用任务模式检查未提交的 Git 差异"></p>

在 Antigravity、VS Code 或其他编辑器里改完代码，切到 Gemini 就能让它检查同一份工作区。无需先提交、推送或手动上传整个仓库。

GeminiPro 是运行在你电脑上的 **MCP 服务**，通过公网 HTTPS 和 OAuth 连接 Gemini 的自定义应用。无需配置 Gemini API Key。默认只读，工具返回的文件内容、路径和命令输出会发送给 Gemini。请先用不含敏感信息的目录测试。

## 快速开始

**先确认账号有入口。** 在电脑浏览器打开 [Gemini 关联应用](https://gemini.google.com/customize/connectors)，确认可以添加自定义应用。Google [当前列出的条件](https://support.google.com/gemini/answer/17209137?hl=en)包括年满 18 岁、位于美国、使用个人 Google 账号且开启历史记录，官方列出的支持语言为英语。下图来自能看到入口的中文界面，账号和界面版本可能有差异。

### 1. 安装 CLI

Windows、macOS、Linux 和 WSL 均可使用。准备 [Node.js 24+](https://nodejs.org/) 和 npm。查看 Git 差异需安装 Git，Windows 原生执行 Bash 需安装 [Git for Windows](https://gitforwindows.org/)。

```bash
npm install -g https://github.com/zishuQ/GeminiPro/releases/download/v0.3.0/geminipro.tgz
geminipro --version
```

应输出 `0.3.0`。这条命令安装的是 [GitHub Release](https://github.com/zishuQ/GeminiPro/releases/tag/v0.3.0) 提供的预构建包。PowerShell 如果拦截脚本，可使用 `npm.cmd` 和 `geminipro.cmd`。

### 2. 准备一个公网 HTTPS 地址

Gemini 从云端连接服务。将一个独立域名的**所有路径**转发到 `http://127.0.0.1:8787`，OAuth 注册、授权和令牌接口也需要经过同一入口。

- **临时试用** · [安装 cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) 后，在终端 A 运行下面的命令。保留窗口，复制它输出的 `https://….trycloudflare.com` 地址。临时隧道重开后地址通常会变，需要更新配置并重新关联。
- **长期使用** · 推荐[配置固定域名](docs/setup.md#公网入口)。已有 Cloudflare Tunnel 或反向代理的用户可以直接复用，无需运行下面的临时隧道。

```bash
cloudflared tunnel --url http://127.0.0.1:8787
```

| 在哪里填 | 示例值 | 用途 |
| --- | --- | --- |
| 隧道或反向代理的目标 | `http://127.0.0.1:8787` | 指向本机服务 |
| `geminipro init` 提示输入的地址 | `https://mcp.example.org` | 你自己的公网地址，末尾不带路径 |
| Gemini 的 MCP 服务器网址 | `https://mcp.example.org/mcp` | 复制终端里的 **Server URL**，保留 `/mcp` |

### 3. 初始化并启动

在终端 B 执行以下命令。初始化时输入上一步取得的公网地址，示例域名仅供演示。

```bash
geminipro init
geminipro status
geminipro start
```

`init` 创建配置，重复执行会保留已有配置。`status` 显示工作目录和项目列表，默认工作目录为 `~/geminipro-projects`。确认这里没有不想开放的文件，再启动服务。

<p align="center"><img src="docs/images/terminal.jpg" width="720" alt="启动输出节选，① Server URL 用于添加应用，② Owner PIN 是本机一次性授权码，图中已遮挡"></p>

- **① Server URL** 用于添加应用。在交互终端按 `Enter` 打开关联页，按 `c` 复制地址，按 `u` 再次显示地址。
- **② Owner PIN** 是 18 位一次性授权码。仅在你自己的授权页输入，别发到聊天里，也别拼进 URL。找不到时，在另一个交互终端运行 `geminipro code`。

保持服务运行。此时出现 `GeminiPro ready` 表示本机已经监听。[检查公网是否可达](docs/setup.md#验证公网入口)后再开始关联。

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

## 接入真实项目

按 `q` 停止 GeminiPro，保留隧道。打开 `geminipro --help` 显示的配置文件，默认是 `~/.config/geminipro/config.env`，Windows 对应 `%USERPROFILE%\.config\geminipro\config.env`。

**单个项目** · 将 `PROJECTS_DIR` 设为项目绝对路径，例如 `PROJECTS_DIR=D:/work/my-project` 或 `PROJECTS_DIR=~/work/my-project`。不要把整个家目录作为工作区。

**多个项目** · 保留默认工作目录，将每个已有项目链接到该目录下。替换示例中的源路径，每个项目使用不同的链接名。

```powershell
# Windows PowerShell
New-Item -ItemType Junction -Path "$HOME\geminipro-projects\my-project" -Target 'D:\work\my-project'
```

```bash
# Linux / macOS / WSL
ln -s "$HOME/work/my-project" "$HOME/geminipro-projects/my-project"
```

运行 `geminipro status` 核对 Workspace 和 Projects，再执行 `geminipro start`。服务会加载工作目录和顶层非隐藏目录链接，跳过失效链接。**域名、访问模式、工作目录或链接目标改变后需要重新关联**。如果已经确定项目，首次授权前就配置好可以少关联一次。

| 场景 | 可以直接发给 Gemini 的指令 |
| --- | --- |
| 多项目切换 | 调用 list_workspaces，打开 my-project。后续操作都使用 open_workspace 返回的 workspace_id。 |
| 阅读代码 | 找出登录接口的入口、校验逻辑和对应测试，标明文件路径和行号。 |
| 代码审查 | 分别检查暂存区和未暂存的 Git 差异，按影响程度列出风险和缺失的测试。先别改文件。 |
| 局部修改 | 只修改指定函数，保留工作区的其他改动，完成后展示 diff。需要 edit 或 full。 |

## 操作权限

**本机决定提供哪些工具。** 编辑配置文件中的 `ACCESS`，保存后重启并重新关联。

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

固定域名、配置和状态目录保持不变时，日常启动只需确保隧道在线，再运行 `geminipro start`。普通重启会生成新 PIN，但会保留有效授权。刷新令牌连续 90 天未续期会失效，客户端撤销授权后也需要重新关联。

| 命令 | 用途 |
| --- | --- |
| `geminipro init` | 创建初始配置，保留已有配置 |
| `geminipro start` 或 `geminipro` | 前台运行，按 `q` 或 `Ctrl+C` 退出 |
| `geminipro status` | 查看配置、项目和本地刷新授权状态 |
| `geminipro code` | 在另一个交互终端显示当前授权码 |
| `geminipro revoke` | 撤销当前实例的客户端注册与令牌 |
| `geminipro --help` | 查看命令和配置文件路径 |

**升级** · 停止服务，从[最新 Release](https://github.com/zishuQ/GeminiPro/releases/latest) 复制对应的安装命令，执行 `geminipro --version` 核对版本后重新启动。配置和授权存放在安装目录之外。

**停用** · 停止服务，运行 `geminipro revoke`，在 Gemini 解除关联并关闭公网路由。卸载命令为 `npm uninstall -g geminipro`。

**排障** · 遇到 401、403、Cloudflare 1033、重复授权或只有工具列表却读不到文件，请按[连接与排障](docs/setup.md#常见问题)逐项检查。提交 [Issue](https://github.com/zishuQ/GeminiPro/issues) 前请移除个人路径和凭据。

## 开发与致谢

GeminiPro 是面向个人自托管的社区项目，与 Google、OpenAI 无官方隶属关系。工作区、文件、Git 和终端工具基于 [CodexPro](https://github.com/rebel0789/codexpro) 0.30.2，感谢上游贡献者。本项目增加了 Gemini 接入、OAuth 动态注册与 PKCE、本机授权页、持久授权和权限分组。

[源码安装](docs/setup.md#安装选项) · [开发与测试](docs/setup.md#开发与测试) · [安全说明](SECURITY.md) · [MIT 许可证](LICENSE)
