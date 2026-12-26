# GeminiPro

[中文](../README.md) · [Releases](https://github.com/zishuQ/GeminiPro/releases) · [MIT](../LICENSE)

Review uncommitted changes in Gemini Web. GeminiPro runs a self-hosted MCP server on Windows, Linux, macOS or WSL. It lets Gemini inspect an authorized workspace, read files and review Git diffs. Editing and Bash are opt-in. No Gemini API key is required.

![GeminiPro selected in a Gemini task asking for a review of a local Git diff](images/task.jpg)

## Install

Check [Google's custom app eligibility requirements](https://support.google.com/gemini/answer/17209137?hl=en) and open [Connected Apps](https://gemini.google.com/customize/connectors) first. You need the option to add a custom app, Node.js 24+ and npm. Install Git for diffs and Git Bash for shell commands on native Windows.

```bash
npm install -g https://github.com/zishuQ/GeminiPro/releases/download/v0.3.0/geminipro.tgz
geminipro --version
```

Use `npm.cmd` and `geminipro.cmd` in PowerShell if script execution is restricted. The command installs the prebuilt GitHub Release archive.

## Connect your machine

Route **all paths** on a dedicated public HTTPS hostname to `http://127.0.0.1:8787`. OAuth discovery, registration and approval use paths outside `/mcp`. Use a [stable Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) for regular use. For a temporary test with [cloudflared](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), run the following in a separate terminal and leave it open.

```bash
cloudflared tunnel --url http://127.0.0.1:8787
```

Enter your public HTTPS origin **without** `/mcp` at the init prompt. Check the workspace printed by `status` before starting. The default is `~/geminipro-projects`. Only use non-sensitive test files.

```bash
geminipro init
geminipro status
geminipro start
```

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

## Projects, permissions and updates

Edit `~/.config/geminipro/config.env` to set `PROJECTS_DIR` to one dedicated project, such as `D:/work/my-project` or `~/work/my-project`. For several projects, keep the default workspace and add top-level directory symlinks or Windows junctions. Run `geminipro status` to check the targets. Changes to the public origin, access mode, workspace or linked targets require a restart and relinking. Normal restarts retain valid grants.

The default `ACCESS=read` exposes ten tools. `edit` adds writes and patches. `full` enables 28 tools including unrestricted commands as the local OS user. **Bash can access data outside the workspace.** Keep high-impact operations subject to confirmation in [Gemini's permissions](https://support.google.com/gemini/answer/18766567?hl=en). Tool results are sent to Gemini.

![Review the tool and choose whether to allow once or always](images/confirm.jpg)

Press Q to stop. Upgrade using the installation command from the [latest release](https://github.com/zishuQ/GeminiPro/releases/latest), then restart. To retire the service, stop it, run `geminipro revoke`, unlink the app in Gemini and remove the public route. Uninstall with `npm uninstall -g geminipro`.

Independent MIT project based on [CodexPro](https://github.com/rebel0789/codexpro) 0.30.2. See the [setup and testing guide](setup.md) and [security notes](../SECURITY.md) in Chinese.
