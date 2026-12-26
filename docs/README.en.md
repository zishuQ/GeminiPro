# GeminiPro

[中文](../README.md) · [Releases](https://github.com/zishuQ/GeminiPro/releases) · [MIT](../LICENSE)

Review uncommitted changes in Gemini Web. GeminiPro runs a self-hosted MCP server on Windows, Linux, macOS or WSL. It lets Gemini inspect an authorized workspace, read files and review Git diffs. Editing and Bash are opt-in. No Gemini API key is required.

![GeminiPro selected in a Gemini task asking for a review of a local Git diff](images/task.jpg)

## Install

Check [Google's custom app eligibility requirements](https://support.google.com/gemini/answer/17209137?hl=en) and open [Connected Apps](https://gemini.google.com/customize/connectors) first. You need the option to add a custom app, Node.js 24+ and npm. Install Git for diffs and Git Bash for shell commands on native Windows.

```bash
npm install -g https://github.com/zishuQ/GeminiPro/releases/download/v0.4.3/geminipro.tgz
geminipro --version
```

Use `npm.cmd` and `geminipro.cmd` in PowerShell if script execution is restricted. The command installs the prebuilt GitHub Release archive.

> **v0.4.3** keeps separate OAuth rate limits per endpoint across all clients of a single instance. Forwarding headers do not affect the counters. The startup check retries transient network failures for up to 60 seconds. Keep existing stable-domain connections when [upgrading](#upgrade-an-existing-connection).

## Connect your machine

Run the wizard, check the workspace and access level, then enter `y` to save and start. Use `--no-start` to save without launching.

```bash
geminipro setup
```

- **1 · Cloudflare Quick** gives you a temporary URL without an account. Start with an empty `~/geminipro-projects` directory and read-only access. Missing cloudflared binaries are downloaded from a pinned official release and checked against SHA-256. A new URL requires relinking.
- **5 · External HTTPS** reuses your existing proxy or service. Route **all paths** to `http://127.0.0.1:8787` and enter the origin without `/mcp`. Older profiles default to this mode. Run `geminipro start` as usual. This mode leaves cloudflared, DNS and TUN settings alone.
- **2 · Cloudflare Named** starts an existing tunnel. Configure its public hostname and route first. Supply `--cloudflare-token-file PATH` or `--cloudflare-config PATH`. Avoid starting a duplicate connector for a tunnel already managed by the OS.
- **3 · ngrok** and **4 · Tailscale Funnel** require their own installed and authorized client and a public hostname. See the [provider examples](setup.md#其他公网入口).

Wait for `OK Public HTTPS` or run `geminipro doctor` in another terminal. It checks local and public OAuth metadata and verifies that anonymous MCP access returns 401. Use `geminipro doctor --local` for local checks only.

![Terminal output with the public Server URL and a masked Owner PIN](images/terminal.jpg)

Keep GeminiPro running. Press Enter to open the connection page or C to copy the Server URL. Keep the PIN out of chat and URLs.

## Connect in Gemini Web

The screenshots use the Chinese UI. Labels may vary by account.

| Open More → Customize | Choose Connected Apps → Add a custom app |
| --- | --- |
| ![Customize in the More menu](images/sidebar.jpg) | ![Add a custom app](images/connectors.jpg) |

1. Open [Connected Apps](https://gemini.google.com/customize/connectors). First-time users may see a URL field directly.
2. Paste the **Server URL** from the terminal, **including** `/mcp`. Leave the OAuth client ID and secret blank. GeminiPro supports dynamic client registration. Click **Next**.
3. Check the hostname and access scope on your own approval page. Enter the **Owner PIN** and confirm. Run `geminipro code` in another interactive terminal if needed. If the form expires, restart linking from Gemini.

| MCP server URL | Self-hosted approval page |
| --- | --- |
| ![Server URL, blank credentials and Next](images/server-url.jpg) | ![Check the hostname and enter the PIN](images/owner-pin.jpg) |

4. Back in Gemini, name the app **GeminiPro**, review its actions and click **Connect**. The screenshot shows full mode. Read-only mode has ten tools.
5. Open GeminiPro → **⋯ → Use now**, or type `@` in a new task and select GeminiPro from the list.

<p align="center"><img src="images/save.jpg" width="380" alt="Review tool list and click Connect"></p>

![Open GeminiPro from its menu](images/use-now.jpg)

Create a text file with a unique line in the workspace. Ask Gemini to read it by name, without including the contents in the prompt. Compare its response to your local copy.

> @GeminiPro Open the current workspace and read probe.txt. Return only its exact contents. Do not run commands.

### Will Gemini ask for the PIN again?

With a stable URL and an unchanged authorization scope, you can normally keep using the original app after a restart, even when the terminal shows a new PIN.

Access tokens last **one hour**. Gemini can refresh them automatically. Each successful refresh replaces the old refresh token and starts a new **90-day** window. Reconnect if the grant expires or is revoked, the Quick URL changes, or you change the workspace or permissions.

**Gemini Web test on v0.4.3** · After the access token expired naturally, the original app refreshed it without a PIN and read files from two projects. All 11 lines matched the local files. The service logged no forwarding-header warnings and the tunnel returned no HTTP 429 responses.

To verify your connection, check the local grant with `geminipro status`. After expiry, ask the same app to read a fresh test file. Compare the result with the file and look for `OK Google OAuth 令牌已签发` in the service terminal.

## Projects, permissions and updates

Edit `~/.config/geminipro/config.env` to set `PROJECTS_DIR` to one dedicated project, such as `D:/work/my-project` or `~/work/my-project`. For several projects, run `geminipro settings set --project ~/work/web --project ~/work/api` or add top-level directory symlinks or Windows junctions. `--clear-projects` clears only the explicit list. Run `geminipro status` to check the targets. Changes to the public origin, access mode, workspace or linked targets require a restart and relinking. Normal restarts retain valid grants.

Ask Gemini to call `list_workspaces` to see the default workspace and every available authorized project by name. `project_count` excludes the default, while `count` includes it. Duplicate links share one entry with aliases, and broken links are omitted. Pass `workspace_id` directly to `read`, `tree` or `search`, even when two projects have the same name.

The default `ACCESS=read` exposes ten tools. `edit` adds writes and patches. `full` enables 28 tools including unrestricted commands as the local OS user. **Bash can access data outside the workspace.** Keep high-impact operations subject to confirmation in [Gemini's permissions](https://support.google.com/gemini/answer/18766567?hl=en). Tool results are sent to Gemini.

![Review the tool and choose whether to allow once or always](images/confirm.jpg)

Press Q to stop GeminiPro and its own tunnel. Optional login startup for stable addresses uses `geminipro autostart install`, `status` and `uninstall`. Remove the login entry before uninstalling the CLI.

### Upgrade an existing connection

For an official CLI installation with a stable hostname, check `geminipro status` before upgrading. Stop GeminiPro and privately back up the configuration and state directory. Keep any external tunnel running. Use the same OS account and npm installation prefix.

```bash
npm install -g --prefer-online https://github.com/zishuQ/GeminiPro/releases/latest/download/geminipro.tgz
geminipro --version
geminipro status
```

Check the original port, state directory, public origin, access mode and project list **before starting**. A different port or state directory selects a different database. Starting with a different origin or scope invalidates previous grants. Older custom builds may lack a scope binding. Verify those databases offline on a copy first.

Start with your existing script or `geminipro start`. If the script pins a version, update its executable path. For an existing proxy, keep `TUNNEL=none`. Run `geminipro doctor` in another terminal and try `list_workspaces` in the existing Gemini app. A new startup PIN is expected. Valid refresh grants survive a normal upgrade.

To retire the service, stop it, run `geminipro revoke`, unlink the app in Gemini and remove the public route. Uninstall with `npm uninstall -g geminipro`.

Independent MIT project based on [CodexPro](https://github.com/rebel0789/codexpro) 0.30.2. See the [setup and testing guide](setup.md) and [security notes](../SECURITY.md) in Chinese.
