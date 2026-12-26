import { readFileSync, existsSync } from 'node:fs'
import { delimiter } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'
import {
  bashPath,
  dir,
  root,
  projects,
  access,
  port,
  origin,
  profile,
  bindOrigin
} from './settings.mjs'
import { openStore } from './store.mjs'
import { doctor, discover, publicCheck } from './doctor.mjs'
import { launch, quickURL } from './tunnel.mjs'

export async function execute(command, args) {
  const quick = profile.TUNNEL === 'cloudflare'
  if (command === 'doctor') return doctor(profile, args.local)
  if (command === 'code') {
    if (!process.stdout.isTTY) throw Error('Use an interactive terminal to display the PIN')
    const live = await discover(port)
    if (quick ? !quickURL(live.origin) : live.origin !== origin)
      throw Error('Server origin mismatch')
    console.log(readFileSync(new URL('approval-' + port, dir), 'utf8').trim())
    return
  }
  if (command === 'revoke') {
    const store = openStore(dir, port)
    store.revokeAll()
    store.close()
    console.log('Revoked all local grants. Reconnect in Gemini.')
    return
  }
  if (!existsSync(new URL('../.runtime/dist/server.js', import.meta.url)))
    throw Error('Run npm run build first')
  if (command === 'status') {
    if (quick) {
      const live = await discover(port).catch(() => null)
      if (live && quickURL(live.origin)) bindOrigin(live.origin)
    }
    const { policy } = await import('./settings.mjs')
    const store = openStore(dir, port)
    console.log(
      'GeminiPro settings',
      '\nTunnel:',
      profile.TUNNEL,
      '\nWorkspace:',
      root,
      '\nProjects:',
      projects.join(', ') || '(none)',
      '\nAccess:',
      access,
      '\nPort:',
      port,
      '\nServer URL:',
      origin ? origin + '/mcp' : '(运行时分配)',
      '\nOAuth:',
      origin && store.linked(policy) ? '刷新授权有效' : '尚未签发有效刷新令牌'
    )
    store.close()
    return
  }
  // Own the local port before creating any public route. During startup serve only 503.
  const pending = (_req, res) => {
    res.writeHead(503)
    res.end()
  }
  const listener = createServer(pending)
  try {
    listener.listen(port, '127.0.0.1')
    await once(listener, 'listening')
  } catch (e) {
    if (e.code === 'EADDRINUSE')
      throw Error('端口 ' + port + ' 已占用，未启动新隧道。请改用 --port。')
    throw e
  }
  let tunnel
  const controller = new AbortController()
  function shutdown(error) {
    if (error) {
      process.exitCode = 1
      console.error('GeminiPro:', error.message)
    }
    controller.abort()
    tunnel?.stop()
    listener.close()
    listener.closeAllConnections()
    process.stdin.pause()
    setTimeout(() => process.exit(process.exitCode || 0), 3500).unref()
  }
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => shutdown())
  process.once('exit', () => tunnel?.stop())
  try {
    if (profile.TUNNEL !== 'none') {
      tunnel = await launch(profile, shutdown)
      if (controller.signal.aborted) {
        tunnel.stop()
        return
      }
      const hostname = await tunnel.ready
      if (quick) bindOrigin(hostname)
    }
    if (controller.signal.aborted) return
    for (const k of Object.keys(process.env))
      if (/^(CODEXPRO|CODEBASE_BRIDGE)_/.test(k)) delete process.env[k]
    Object.assign(process.env, {
      CODEXPRO_ROOT: root,
      CODEXPRO_ALLOWED_ROOTS: projects.join(delimiter),
      CODEXPRO_PORT: String(port),
      CODEXPRO_BASH_EXECUTABLE: bashPath,
      CODEXPRO_TOOL_MODE: 'full',
      CODEXPRO_WRITE_MODE: access === 'read' ? 'off' : 'workspace',
      CODEXPRO_BASH_MODE: access === 'full' ? 'full' : 'off',
      CODEXPRO_CODEX_SESSIONS: 'off'
    })
    process.chdir(root)
    const { run } = await import('./http.mjs')
    if (controller.signal.aborted) return
    listener.removeListener('request', pending)
    const id = run(listener, shutdown)
    if (!args['no-public-check'] && !new URL(origin).hostname.endsWith('.test'))
      void publicCheck(origin, id, controller.signal)
  } catch (e) {
    shutdown(e)
  }
}
