import { spawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute } from 'node:path'
import { cloudflared, executable } from './cloudflared.mjs'
import { expand } from './profile.mjs'

function file(s) {
  const f = expand(s)
  if (!isAbsolute(f) || !statSync(f, { throwIfNoEntry: false })?.isFile())
    throw Error('需要有效的隧道配置或令牌文件绝对路径')
  return f
}
export function tunnelArgs(p) {
  const local = 'http://127.0.0.1:' + p.PORT
  switch (p.TUNNEL) {
    case 'cloudflare':
      return ['tunnel', '--url', local]
    case 'cloudflare-named':
      if (p.CLOUDFLARE_TOKEN_FILE)
        return ['tunnel', 'run', '--token-file', file(p.CLOUDFLARE_TOKEN_FILE)]
      if (p.CLOUDFLARE_CONFIG)
        return [
          'tunnel',
          '--config',
          file(p.CLOUDFLARE_CONFIG),
          'run',
          ...(p.TUNNEL_NAME ? [p.TUNNEL_NAME] : [])
        ]
      return ['tunnel', '--url', local, 'run', p.TUNNEL_NAME]
    case 'ngrok':
      return [
        'http',
        local,
        '--url',
        p.PUBLIC_ORIGIN,
        ...(p.NGROK_CONFIG ? ['--config', file(p.NGROK_CONFIG)] : [])
      ]
    case 'tailscale':
      return ['funnel', '--https=' + (new URL(p.PUBLIC_ORIGIN).port || '443'), local]
    default:
      throw Error('unknown tunnel')
  }
}
export async function tunnelBinary(p, install) {
  if (p.TUNNEL.startsWith('cloudflare'))
    return cloudflared({
      path: expand(p.CLOUDFLARED_BIN || process.env.CLOUDFLARED_BIN || ''),
      allowInstall: install && p.AUTO_INSTALL === 'true'
    })
  const exe = executable(p.TUNNEL, expand(p[p.TUNNEL.toUpperCase() + '_BIN']))
  if (!exe) {
    const url =
      p.TUNNEL === 'ngrok' ? 'https://ngrok.com/download' : 'https://tailscale.com/download'
    throw Error('请先安装并登录 ' + p.TUNNEL + '（' + url + '），并确认终端能找到该命令。')
  }
  return exe
}
export function quickURL(output) {
  const match = output.match(
    /https:\/\/(?!api\.)[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com(?=[\s|/]|$)/i
  )
  return match ? new URL(match[0]).origin : undefined
}
export function startProcess(exe, args, quick, lost, timeout = 45000) {
  const env = { ...process.env, NO_AUTOUPDATE: 'true' }
  // Do not accidentally attach to an unrelated tunnel via inherited options.
  for (const name of Object.keys(env))
    if (/^(TUNNEL_|CLOUDFLARE_TUNNEL_|GEMINIPRO_|CODEXPRO_)/i.test(name)) delete env[name]
  const child = spawn(exe, args, {
    cwd: homedir(),
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  })
  let stopping = false,
    settled = false,
    timer
  const stop = () => {
    if (stopping) return
    stopping = true
    clearTimeout(timer)
    if (child.exitCode === null && child.signalCode === null) {
      child.kill()
      setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
      }, 2500).unref()
    }
  }
  const ready = new Promise((resolve, reject) => {
    function done(url) {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        resolve(url)
      }
    }
    function fail(reason) {
      if (stopping) return
      if (settled) lost(reason)
      else {
        settled = true
        clearTimeout(timer)
        reject(reason)
      }
    }
    child.once('error', (e) => fail(Error('无法启动隧道 ' + e.code)))
    child.once('exit', (code, signal) =>
      fail(Error('隧道进程已退出 (' + (code ?? signal) + ')，请检查登录、配置和网络。'))
    )
    timer = setTimeout(
      () => fail(Error('等待临时域名超时，请检查网络及 cloudflared 配置。')),
      timeout
    )
    child.once('spawn', () => {
      if (!quick) done()
    })
    for (const pipe of [child.stdout, child.stderr]) {
      let tail = ''
      pipe.setEncoding('utf8')
      pipe.on('data', (chunk) => {
        if (settled || !quick) return
        tail = (tail + chunk).slice(-8192)
        const url = quickURL(tail)
        if (url) done(url)
      })
    }
  })
  return { ready, stop }
}
export async function launch(p, lost) {
  const args = tunnelArgs(p)
  const exe = await tunnelBinary(p, true)
  if (p.TUNNEL.startsWith('cloudflare')) console.log('OK cloudflared · ' + exe)
  console.log('Opening ' + p.TUNNEL + ' tunnel…')
  return startProcess(exe, args, p.TUNNEL === 'cloudflare', lost)
}
