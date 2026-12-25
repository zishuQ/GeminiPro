# GeminiPro

[中文](../README.md) · [Release](https://github.com/zishuQ/GeminiPro/releases/tag/v0.3.0) · [MIT](../LICENSE)

Use Gemini Web to browse local projects, inspect Git diffs and optionally edit files or run Bash. This self-hosted MCP connector runs on Windows, Linux, macOS and WSL with Node.js 24+. It is an independent community project based on [CodexPro](https://github.com/rebel0789/codexpro) 0.30.2.

## Quick start

Use your own public HTTPS hostname. Route **all paths** to `http://127.0.0.1:8787` through a tunnel or reverse proxy. Gemini needs the OAuth endpoints as well as `/mcp`.

```bash
npm install -g https://github.com/zishuQ/GeminiPro/releases/download/v0.3.0/geminipro.tgz
geminipro init
geminipro status
```

Set `PROJECTS_DIR` in `~/.config/geminipro/config.env` to a dedicated project directory, such as `D:/work/my-project` on Windows or `~/work/my-project` on macOS and Linux. Start the service with `geminipro start`. In PowerShell, use `npm.cmd` and `geminipro.cmd` if script execution is restricted. Windows Bash commands require Git Bash.

1. In [Gemini Connected Apps](https://gemini.google.com/customize/connectors), add the printed Server URL **including** `/mcp`. Leave the client ID and secret blank for dynamic registration.
2. Verify the hostname and permissions. Enter the terminal's Owner PIN only on your hosted approval page. Complete linking, then ask **@GeminiPro** to read a known project file. Compare its response with your local copy.

## Access and lifecycle

Tool results are sent to Gemini. Start with sample files. Never expose credentials or your home directory. The default `ACCESS=read` offers ten tools. `edit` adds writes and patches. `full` enables 28 tools including unrestricted commands as the local OS user. Use an isolated account or container for full access.

To add a project, make a top-level symlink or Windows junction to its directory under PROJECTS_DIR and restart. Changes to the origin, access mode, root or linked project targets require relinking. Normal restarts retain valid grants. Access tokens last one hour. Rotating refresh tokens expire after 90 days of inactivity.

Use `geminipro status` to check local authorization, `geminipro code` to display the current PIN in a terminal and `geminipro revoke` to invalidate local grants. Keep STATE_DIR private and outside the workspace. See the [source setup and testing guide](setup.md) for development instructions.
