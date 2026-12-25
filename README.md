<p align="center"><img src="docs/mark.svg" width="76" alt=""></p>
<h1 align="center">GeminiPro</h1>
<p align="center"><strong>在 Gemini 网页版里，直接问你的本地项目。</strong><br>
通过自托管的 MCP 服务查文件、读代码、看 Git 差异。默认只读，可选编辑与 Bash。</p>

<p align="center">
  <a href="https://github.com/zishuQ/GeminiPro/actions/workflows/test.yml"><img src="https://github.com/zishuQ/GeminiPro/actions/workflows/test.yml/badge.svg?branch=main" alt="Tests"></a>
  <a href="https://github.com/zishuQ/GeminiPro/releases"><img src="https://img.shields.io/github/v/release/zishuQ/GeminiPro?color=08766b" alt="Release"></a>
  <img src="https://img.shields.io/badge/Node.js-24%2B-08766b" alt="Node.js 24+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-40565c" alt="MIT"></a>
</p>
<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="docs/setup.md">网络与排障</a> ·
  <a href="SECURITY.md">安全说明</a> ·
  <a href="docs/README.en.md">English</a>
</p>

## 快速开始

在 **Linux 或 Windows WSL** 中准备 Node.js 24+ 和 npm。连接前确认你的 [Gemini 账号能添加自定义应用](https://support.google.com/gemini/answer/17209137?hl=en)，并准备一个能转发到本机的公网 HTTPS 域名。

### 1. 安装命令行工具

直接用 npm 安装 [GitHub Release](https://github.com/zishuQ/GeminiPro/releases/tag/v0.2.0) 中的预构建包，无需克隆或编译。

```bash
npm install -g https://github.com/zishuQ/GeminiPro/releases/download/v0.2.0/geminipro.tgz
geminipro --version
```

应输出 `0.2.0`。下文使用全局命令。想从源码运行或升级旧版，请看[安装选项](docs/setup.md#安装选项)。

### 2. 配置自己的 HTTPS 入口

使用 [Cloudflare Tunnel 或反向代理](docs/setup.md#公网入口)，让同一主机名下的**全部路径**转发到 `http://127.0.0.1:8787`。只转发 `/mcp` 会漏掉 OAuth 授权接口。

| 填写位置 | 示例 |
| --- | --- |
| 隧道指向的本地服务 | `http://127.0.0.1:8787` |
| 初始化时输入的公网域名 | `https://mcp.your-domain.com` |
| Gemini 里填写的 Server URL | `https://mcp.your-domain.com/mcp` |

运行以下命令，按提示输入**你自己的域名**。配置会写入 `~/.config/geminipro/config.env`。重复初始化不会覆盖已有配置。

```bash
geminipro init
```

### 3. 用一个测试文件启动

```bash
mkdir -p ~/geminipro-projects/demo
date -u > ~/geminipro-projects/demo/hello.txt
cat ~/geminipro-projects/demo/hello.txt
geminipro start
```

保持终端运行。复制 **Server URL**，将 **Owner PIN** 留在本机。每次启动显示新 PIN，已授权的连接通常不需要重新输入。

### 4. 在 Gemini 里试一次

1. 打开 [Gemini 关联应用](https://gemini.google.com/customize/connectors)，创建自定义应用，粘贴 **Server URL**。客户端 ID 和密钥留空，使用动态注册。
2. 核对浏览器地址和授权范围，在自己托管的授权页输入 **Owner PIN**。不要把它发到对话里。
3. 返回 Gemini，保存为 **GeminiPro**，在任务模式中输入下面这句话。

> @GeminiPro 请读取 demo/hello.txt，只返回文件里的原文，不要执行命令。

把回复与终端里 `cat` 打印的 UTC 时间比对。两者一致，就验证了从网页到本地文件的整条链路。

<details>
<summary>查看授权页示例</summary>

![使用示例域名的只读授权页](docs/approval.png)

</details>

## 接入自己的项目

把要开放的项目链接到工作目录。先将第一行路径替换为自己的项目。

```bash
project="$HOME/workspace/my-project"
ln -s "$project" ~/geminipro-projects/my-project
```

按 `q` 停止后，再执行 `geminipro start`。服务会加载工作目录和顶层非隐藏目录软链接，跳过失效链接。**变更授权范围后需要重新关联**，普通重启保留已有授权。

| 想做什么 | 可以这样问 Gemini |
| --- | --- |
| 熟悉项目 | 只读查看 my-project，找出启动入口和测试命令，列出依据的文件路径。 |
| 检查改动 | 看一下当前 Git 差异，哪些行为变了，还有哪些测试没覆盖？ |
| 整理论文 | 列出顶层以 fig 开头的 PDF 文件，按编号排列，单独指出缺号。 |

## 权限与数据

配置文件里的 `ACCESS` 决定本机提供的工具。Gemini 的[操作权限](https://support.google.com/gemini/answer/18766567?hl=zh-Hans)决定使用时是否询问。

| 模式 | 工具数 | 能力 |
| --- | ---: | --- |
| `read` 默认 | 10 | 浏览、搜索、读取文件与图片、查看 Git 状态和差异 |
| `edit` | 13 | 增加创建文件、编辑和应用补丁 |
| `full` | 28 | 增加 Bash、上下文导出、任务交接等 |

> [!WARNING]
> 工具返回的代码、路径、图片和命令输出会发送给 Gemini。不要授权整个家目录或存放凭据的目录。完整 Bash 拥有本机用户的权限，可以访问工作区以外的文件。建议在隔离环境中使用，并保留人工确认。[安全边界与撤销](SECURITY.md)

## 命令速查

| 命令 | 用途 |
| --- | --- |
| `geminipro init` | 首次配置。也可直接传入 HTTPS 域名 |
| `geminipro start` 或 `geminipro` | 前台运行，按 `q` 或 `Ctrl+C` 退出 |
| `geminipro status` | 查看配置、项目和本地刷新授权状态 |
| `geminipro code` | 在另一个交互终端显示当前一次性授权码 |
| `geminipro revoke` | 撤销本实例全部客户端与令牌 |
| `geminipro --help` | 查看命令及当前配置文件路径 |

遇到 401、隧道 1033 或重复授权，参见[连接与排障](docs/setup.md)。提交 [Issue](https://github.com/zishuQ/GeminiPro/issues) 前请移除个人路径、凭据及完整授权链接。

## 开发与致谢

GeminiPro 是面向个人自托管的社区项目，与 Google、OpenAI 无官方隶属关系。感谢 [CodexPro](https://github.com/rebel0789/codexpro) 贡献者提供工作区、文件、Git 和终端工具。本项目基于上游 0.30.2，增加 Gemini 接入、OAuth 动态注册与 PKCE、本机授权页、持久授权和权限分组。

[开发与测试](docs/setup.md#开发与测试) · [MIT 许可证](LICENSE)
