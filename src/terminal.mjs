import { desktopCommands } from './platform.mjs'
import { codeCommand, configFile } from './config-file.mjs'
import { origin, warning, access, profile } from './settings.mjs'
import { spawnSync } from 'node:child_process'
import { emitKeypressEvents } from 'node:readline'
const tty = process.stdin.isTTY && process.stdout.isTTY
const mode = profile.TUNNEL === 'none' ? 'none (external HTTPS)' : profile.TUNNEL
const url = origin + '/mcp'
const settings = 'https://gemini.google.com/customize/connectors?mcp_url=' + encodeURIComponent(url)
const paint = (color, s) =>
  tty && !process.env.NO_COLOR ? '\x1b[' + color + 'm' + s + '\x1b[0m' : s
function box(title, rows) {
  const width = Math.min(100, Math.max(40, process.stdout.columns || 78))
  console.log((' ' + title + ' ').padEnd(width, '-'))
  for (const [key, value] of rows) {
    let line = key.padEnd(12) + ' ' + value
    while (line) {
      let cut = width - 4
      if (line.length > cut && line.lastIndexOf(' ', cut) > 12) cut = line.lastIndexOf(' ', cut)
      console.log('| ' + line.slice(0, cut).padEnd(width - 4) + ' |')
      line = line.slice(cut).trimStart()
    }
  }
  console.log('-'.repeat(width))
}
export function terminal(config, auth) {
  const local = 'http://127.0.0.1:' + config.port + '/mcp'
  const projects = config.allowedRoots.filter((x) => x !== config.defaultRoot)
  const workspace = ['Workspace', config.defaultRoot]
  const list = ['Projects', projects.join(', ') || '(none)']
  const transcript = ['Bash transcript', config.bashTranscript]
  const flags = 'access=' + access + '  write=' + config.writeMode + '  bash=' + config.bashMode
  const status = () =>
    console.log(
      '  OAuth      ' + (auth.linked() ? '令牌已签发，刷新授权有效' : '尚未签发有效刷新令牌')
    )
  const keys = () =>
    console.log('Keys: Enter open | c copy URL | u show URL | o status | h help | q quit')
  box('GeminiPro settings', [
    workspace,
    ['Config', configFile],
    ['Tunnel', mode],
    ['Port', config.port],
    ['Mode', 'agent'],
    transcript,
    ['Auth', 'OAuth 2.1 + PKCE'],
    list
  ])
  box('GeminiPro start', [
    workspace,
    list,
    ['Mode', 'agent  ' + flags],
    transcript,
    ['Bash runtime', config.bashRuntime],
    ['Local URL', local],
    ['Tunnel', mode]
  ])
  console.log(paint(36, '..') + ' Starting local MCP server')
  return (shutdown, pin) => {
    console.log(paint(32, 'OK') + ' Local MCP ready at ' + local + '\n')
    console.log(paint(1, 'GeminiPro ready'))
    console.log(
      '  Workspace  ' +
        config.defaultRoot +
        '\n  Mode       Agent  ' +
        flags +
        '\n  Transcript bash=' +
        config.bashTranscript
    )
    if (profile.TUNNEL === 'cloudflare') console.log('临时地址改变后需在 Gemini 重新关联。')
    console.log('  Connector  ' + mode + '\n  Server URL ' + url)
    status()
    if (!tty) return
    console.log('  Owner PIN  ' + paint(1, pin) + '  (本机一次性授权码)')
    console.log(
      '\nNext: 已关联可直接使用。首次关联按 Enter 打开 Gemini，当前授权码可用 ' +
        codeCommand +
        (profile.TUNNEL === 'cloudflare' ? ' --tunnel cloudflare --port ' + config.port : '') +
        ' 查看。'
    )
    console.log('' + warning + '仅批准你本人发起的连接。')
    keys()
    emitKeypressEvents(process.stdin)
    process.stdin.setRawMode(true)
    // Closing the setup readline interface pauses stdin before the first launch.
    process.stdin.resume()
    const restore = () => process.stdin.setRawMode(false)
    process.once('exit', restore)
    process.stdin.on('keypress', (_, k = {}) => {
      if (k.name === 'q' || (k.ctrl && k.name === 'c')) {
        restore()
        process.stdin.pause()
        shutdown()
      } else if (k.name === 'o') {
        console.log('  Local URL  ' + local)
        status()
      } else if (k.name === 'h') keys()
      else if (k.name === 'u') console.log(url)
      else if (k.name === 'c') {
        const copied = desktopCommands().copy.some(
          ([exe, ...args]) => spawnSync(exe, args, { input: url, timeout: 3000 }).status === 0
        )
        console.log(copied ? 'OK Server URL copied' : url)
      } else if (k.name === 'return') {
        const { open } = desktopCommands()
        const r = spawnSync(open, [settings], { timeout: 3000 })
        if (r.error || (r.status !== 0 && !(open === 'explorer.exe' && r.status === 1)))
          console.log(settings)
      }
    })
  }
}
