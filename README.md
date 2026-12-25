# GeminiPro

让 Gemini 网页版通过 MCP 读取你指定的本地项目。你可以问「这个仓库从哪里启动？」「这次提交改了哪些文件？」，也可以按需开放编辑和终端。支持 Linux 和 Windows WSL，默认只读。

[快速开始](#快速开始) · [连接与排障](docs/setup.md) · [安全边界](SECURITY.md) · [English](docs/README.en.md) · [社区介绍](docs/community.md)

```text
Gemini 网页版 → 你的 HTTPS 域名 → 隧道或反向代理 → 127.0.0.1:8787 → 已授权项目
```

**先了解数据去向。** 服务在你的电脑上运行。Gemini 调用工具时，工具返回的代码、路径、图片或命令输出会发送给 Google。首次试用请用无敏感数据的示例目录。项目面向个人自托管，请勿向多人共享同一个实例。

## 快速开始

准备 Node.js 24、npm、Git、可使用[自定义应用的 Gemini 账号](https://support.google.com/gemini/answer/17209137?hl=en)以及能转发到本机的公开 HTTPS 域名。没有公网入口时可以先跑本地测试，参见[配置指南](docs/setup.md)。

### 1. 安装

```bash
git clone https://github.com/zishuQ/GeminiPro.git
cd GeminiPro
npm ci --ignore-scripts
npm run build
cp .env.example .env
```

编辑 `.env`，把 `PUBLIC_ORIGIN` 换成自己控制的 HTTPS 域名。这里不带 `/mcp`。配置中的示例域名不能直接使用。

```dotenv
PUBLIC_ORIGIN=https://mcp.example.com
PORT=8787
PROJECTS_DIR=~/geminipro-projects
STATE_DIR=~/.local/state/geminipro
ACCESS=read
```

### 2. 放入一个测试文件，启动服务

```bash
mkdir -p ~/geminipro-projects/demo
printf 'Hello from my local workspace!\n' > ~/geminipro-projects/demo/hello.txt
./start-geminipro.sh
```

将域名下的**全部路径**转发到 `http://127.0.0.1:8787`，包括 OAuth 的发现、注册、授权和令牌接口。只转发 `/mcp` 会导致关联失败。已有 [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) 时可直接配置一条公开主机名路由。

### 3. 在 Gemini 中关联

1. 打开 [Gemini 关联应用](https://gemini.google.com/customize/connectors)，创建自定义应用。填写终端显示的 **Server URL**，例如 `https://mcp.example.com/mcp`。
2. 保持 OAuth 客户端 ID 和密钥为空，使用动态注册。核对域名和权限，继续关联。
3. 在自己托管的授权页填写终端显示的 **Owner PIN**。不要把授权码发到聊天里。若终端记录已滚走，在仓库目录另开终端执行 `npm run code`。
4. 返回 Gemini，确认保存应用。终端出现令牌签发提示后，在任务模式中试试下面这句。

> @GeminiPro 请用 open_current_workspace 和 read 读取 demo/hello.txt，返回原文。只读取这个文件。

应看到 `Hello from my local workspace!`。服务需要保持运行。终端的 `ready` 只表示本机开始监听，OAuth 签发和工具调用会分别显示。

<details>
<summary>查看授权页示例</summary>

![以示例域名运行的只读授权页面](docs/approval.png)

</details>

## 使用自己的仓库

`PROJECTS_DIR` 内的文件以及顶层非隐藏目录软链接指向的项目均在授权范围内。把下面的路径替换成你自己的仓库。不要链接整个家目录。

```bash
ln -s "$HOME/workspace/my-project" ~/geminipro-projects/my-project
```

重启后读取新列表，失效链接自动跳过。普通重启保留授权。变更域名、权限模式、工作根目录或软链接目标集合后，服务会在启动时使旧授权失效，需要在 Gemini 里重新关联。

| `ACCESS` | 可用工具 | 使用场景 |
| --- | --- | --- |
| `read` 默认 | 10 项，包括项目选择、目录、搜索、文件、图片、Git 状态与差异 | 看代码、定位入口 |
| `edit` | 13 项，增加 write、edit、apply_patch | 修改已备份的工作副本 |
| `full` | 28 项，包括 Bash、上下文导出与任务交接 | 仅建议用于隔离的低权限开发环境 |

**完整 Bash 可以绕过工作目录的文件限制，读写系统用户有权访问的其他数据。** 不建议给 Bash 永久免确认。Gemini 中的操作确认和本地开放的工具范围分别控制。详见 [SECURITY.md](SECURITY.md)。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm start` 或 `./start-geminipro.sh` | 前台启动，按 q 或 Ctrl+C 停止 |
| `npm run status` | 查看配置和本地刷新授权状态，不检测公网 |
| `npm run code` | 在交互终端查看当前一次性授权码 |
| `npm run revoke` | 撤销当前实例的所有客户端和令牌 |
| `npm test` | 本地测试三种模式、PKCE、读写、重启与撤销，不需要 Google 账号 |

## 项目来源与许可

GeminiPro 是独立的社区项目，与 Google、OpenAI 没有官方隶属关系。项目基于 [rebel0789/codexpro](https://github.com/rebel0789/codexpro) 的 MIT 版本 0.30.2。感谢上游贡献者实现工作区、文件、Git、终端等工具。

本项目提供 Gemini 接入、Google 回调校验、PKCE、本机确认页、持久授权、工具分组与启动脚本。构建时从锁定的 npm 依赖生成本地适配层，保留上游许可。部分工具仍沿用上游名称。详见 [构建说明](docs/setup.md#开发与测试) 和 [MIT 许可证](LICENSE)。
