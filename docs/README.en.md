# GeminiPro

Connect Gemini Web to local projects through a self-hosted Streamable HTTP MCP server. Linux and WSL, Node.js 24, single-user deployment. This independent community project builds on [CodexPro](https://github.com/rebel0789/codexpro) 0.30.2 under the [MIT license](../LICENSE).

Tool results are shared with Gemini. Start with disposable sample files. Do not expose secrets or your whole home directory. The default `read` mode offers ten tools. `edit` adds writes and patches. `full` enables 28 tools including unrestricted shell commands with the permissions of the local account. Use an isolated environment for full access.

```bash
git clone https://github.com/zishuQ/GeminiPro.git
cd GeminiPro
npm ci --ignore-scripts
npm run build
cp .env.example .env
mkdir -p ~/geminipro-projects/demo
printf 'Hello from my local workspace!\n' > ~/geminipro-projects/demo/hello.txt
```

1. Set PUBLIC_ORIGIN in .env to your own public HTTPS origin, without /mcp. Route all paths of that hostname to http://127.0.0.1:8787 using a tunnel or reverse proxy. Keep the OAuth endpoints accessible.
2. Run `npm start`. In [Gemini Connected Apps](https://gemini.google.com/customize/connectors), add the printed Server URL ending in /mcp. Leave client credentials blank for dynamic registration.
3. Verify the hostname and permissions. Enter the Owner PIN on your hosted consent page. Never paste it in chat. Complete linking in Gemini and ask @GeminiPro to read demo/hello.txt.
4. To add a project, make a top-level symlink to its directory under PROJECTS_DIR, then restart. Changes to the origin, access mode, root or linked project targets require relinking. Normal restarts retain valid grants. The access token lasts one hour and the rotating refresh token expires after 90 days without renewal.

Run `npm run status` to check local authorization, `npm run code` to display the current PIN in a terminal and `npm run revoke` to invalidate local grants. Keep STATE_DIR private and outside the workspace. Run `npm test` for isolated integration tests. See [Chinese setup guide](setup.md) for troubleshooting and test details.
