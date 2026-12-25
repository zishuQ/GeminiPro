import { access, origin } from './settings.mjs'
import { terminal } from './terminal.mjs'
import express from 'express'
import { install } from './oauth.mjs'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { loadConfig } from '../.runtime/dist/config.js'
import { createCodexProServer } from '../.runtime/dist/server.js'
import { WorkspaceRegistry } from '../.runtime/dist/guard.js'

export function run() {
  const config = loadConfig([])
  if (access !== 'full') {
    config.enabledTools = new Set([
      'server_config',
      'list_workspaces',
      'open_current_workspace',
      'open_workspace',
      'tree',
      'read',
      'view_image',
      'search',
      'git_status',
      'git_diff'
    ])
    if (access === 'edit')
      for (const t of ['write', 'edit', 'apply_patch']) config.enabledTools.add(t)
  }
  const app = express()
  const workspaceRegistry = new WorkspaceRegistry()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY'
    })
    if (/^\/mcp\/?$/i.test(req.path) && req.headers.origin && req.headers.origin !== origin)
      return res.sendStatus(403)
    next()
  })
  let seen = false
  app.use((req, res, next) => {
    if (req.path === '/token' && req.method === 'POST')
      res.on('finish', () => {
        console.log(
          res.statusCode === 200
            ? 'OK Google OAuth 令牌已签发'
            : 'WARN OAuth 令牌兑换失败 HTTP ' + res.statusCode
        )
      })
    next()
  })
  const auth = install(app, config.port)
  const ready = terminal(config, auth)
  app.all('/mcp', (req, res, next) => {
    if (!res.locals.gemini) return res.sendStatus(401)
    next()
  })
  app.post('/mcp', express.json({ limit: '20mb' }), async (req, res) => {
    res.on('finish', () => {
      if (
        !seen &&
        res.statusCode === 200 &&
        ['tools/list', 'tools/call'].includes(req.body?.method)
      ) {
        seen = true
        console.log('OK 已收到通过认证的 MCP 工具请求 ' + req.body.method)
      }
    })
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    })
    const server = createCodexProServer(config, { workspaceRegistry })
    res.once('close', () => server.close().catch(() => {}))
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  })
  app.use((err, req, res, next) => {
    if (!res.headersSent) res.sendStatus(err.status === 400 ? 400 : 500)
  })
  const listener = app.listen(config.port, '127.0.0.1', () => ready(listener, auth.publishPin()))
  listener.on('error', (err) => {
    if (err.code !== 'EADDRINUSE') throw err
    console.error('端口 ' + config.port + ' 已占用，请先停止原服务。')
    process.exitCode = 1
  })
}
