import { dir, origin, policy } from './settings.mjs'
import { openStore } from './store.mjs'
import { render, returnToGoogle } from './page.mjs'
import express from 'express'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { writeFileSync, renameSync } from 'node:fs'
import { mcpAuthRouter } from '@modelcontextprotocol/sdk/server/auth/router.js'
import {
  InvalidGrantError,
  InvalidClientMetadataError,
  InvalidRequestError
} from '@modelcontextprotocol/sdk/server/auth/errors.js'

const resource = origin + '/mcp'
const random = () => randomBytes(32).toString('base64url')
const allowed = /^https:\/\/oauth-redirect\.googleusercontent\.com\/[ra]\/[a-zA-Z0-9_.~/-]+$/
// Gemini can send both production and non-production URLs in a single registration.
// Omit only known Google test endpoints. Never store or authorize those callbacks.
const auxiliary =
  /^https:\/\/oauth-redirect-(?:sandbox|test)\.googleusercontent\.com\/[ra]\/[a-zA-Z0-9_.~/-]+$/
export function install(app, port) {
  const store = openStore(dir, port)
  const pending = new Map(),
    codes = new Map()
  const pinFile = new URL('approval-' + port, dir)
  let pin,
    failures = 0
  function publishPin() {
    store.bind(policy)
    const tmp = new URL('approval-' + port + '.' + random(), dir)
    const next = randomBytes(9).toString('hex')
    writeFileSync(tmp, next + '\n', { mode: 0o600, flag: 'wx' })
    renameSync(tmp, pinFile)
    pin = next
    failures = 0
    pending.clear()
    return pin
  }
  function put(map, key, value, seconds) {
    for (const [k, v] of map) if (v.until <= Date.now()) map.delete(k)
    if (map.size >= 512) throw new InvalidRequestError('Capacity exceeded')
    map.set(key, { value, until: Date.now() + seconds * 1000 })
    return key
  }
  function get(map, key) {
    const item = map.get(key)
    return item?.until > Date.now() ? item.value : undefined
  }
  function validate(target, scopes) {
    if ((target && target.href !== resource) || scopes?.some((s) => s && s !== 'mcp'))
      throw new InvalidRequestError('Invalid resource or scope')
  }
  function check(client, code) {
    const p = get(codes, code)
    if (!p || p.id !== client.client_id) throw new InvalidGrantError()
    return p
  }
  const provider = {
    clientsStore: {
      getClient: (id) => store.client(id),
      registerClient(c) {
        const redirect_uris = c.redirect_uris.filter(
          (u) => !(auxiliary.test(u) && new URL(u).href === u)
        )
        if (
          !redirect_uris.length ||
          !redirect_uris.every((u) => allowed.test(u) && new URL(u).href === u)
        )
          throw new InvalidClientMetadataError('Google callback required')
        return store.register({ ...c, redirect_uris })
      }
    },
    authorize(client, p, res) {
      validate(p.resource, p.scopes)
      if (
        !pin ||
        !client.redirect_uris.includes(p.redirectUri) ||
        !p.state ||
        !/^[\w-]{43}$/.test(p.codeChallenge)
      )
        return res.status(403).send('Approval unavailable or invalid OAuth request')
      const nonce = put(pending, random(), { ...p, id: client.client_id }, 300)
      render(res, { nonce, port, callback: p.redirectUri })
    },
    challengeForAuthorizationCode(c, k) {
      return check(c, k).codeChallenge
    },
    exchangeAuthorizationCode(c, k, _, uri, target) {
      const p = check(c, k)
      validate(target)
      if (uri !== p.redirectUri) throw new InvalidGrantError()
      codes.delete(k)
      return store.grant(c)
    },
    exchangeRefreshToken(c, k, scopes, target) {
      validate(target, scopes)
      return store.grant(c, k)
    }
  }
  app.post('/approve', express.urlencoded({ extended: false, limit: '2kb' }), (req, res) => {
    const p = get(pending, req.body.nonce)
    if (req.headers.origin !== origin)
      return render(res.status(403), {
        port,
        error: '浏览器未提供匹配的请求来源，请从 Gemini 重新发起连接。'
      })
    if (!p || !pin)
      return render(res.status(403), { port, error: '请求已过期，请回到 Gemini 重新发起连接。' })
    const entered = Buffer.from(String(req.body.pin || ''))
    if (entered.length !== pin.length || !timingSafeEqual(entered, Buffer.from(pin))) {
      if (++failures >= 8) {
        publishPin()
        return render(res.status(403), { port, error: '验证码已更新，请从 Gemini 重新发起连接。' })
      }
      return render(res.status(403), {
        port,
        nonce: req.body.nonce,
        callback: p.redirectUri,
        error: '授权码有误，请重新获取并核对。'
      })
    }
    publishPin()
    const url = new URL(p.redirectUri)
    url.searchParams.set('code', put(codes, random(), p, 90))
    url.searchParams.set('state', p.state)
    console.log('.. 本机确认完成，等待 Google 兑换令牌')
    returnToGoogle(res, url)
  })
  app.use((req, res, next) => {
    if (req.path === '/.well-known/oauth-protected-resource') req.url = req.path + '/mcp'
    next()
  })
  // Single-user loopback service. Keep the SDK's separate, instance-wide quotas
  // for each endpoint even when a proxy or local caller sends forwarding headers.
  const rateLimit = { keyGenerator: () => 'instance' }
  app.use(
    mcpAuthRouter({
      authorizationOptions: { rateLimit },
      tokenOptions: { rateLimit },
      clientRegistrationOptions: { clientSecretExpirySeconds: 0, rateLimit },
      issuerUrl: new URL(origin),
      resourceServerUrl: new URL(resource),
      provider,
      scopesSupported: ['mcp']
    })
  )
  app.all('/mcp', (req, res, next) => {
    if (store.accepts(req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1])) {
      if (req.method !== 'POST') return res.sendStatus(405)
      res.locals.gemini = true
    } else
      res.set(
        'WWW-Authenticate',
        `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`
      )
    next()
  })
  return { publishPin, linked: () => store.linked(policy) }
}
