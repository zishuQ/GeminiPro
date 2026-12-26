import { setTimeout as delay } from 'node:timers/promises'
import { tunnelArgs, tunnelBinary, quickURL } from './tunnel.mjs'

const resource = '/.well-known/oauth-protected-resource/mcp'
const server = '/.well-known/oauth-authorization-server'
const request = (base, path, signal) =>
  fetch(base + path, {
    redirect: 'manual',
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)])
  })
export async function discover(port) {
  const r = await request('http://127.0.0.1:' + port, resource, AbortSignal.timeout(3000))
  if (!r.ok) throw Error('本地服务未就绪 HTTP ' + r.status)
  const doc = await r.json()
  const url = new URL(doc.resource)
  if (url.protocol !== 'https:' || url.pathname !== '/mcp')
    throw Error('本地服务返回的 MCP 地址无效')
  return { origin: url.origin, id: r.headers.get('x-geminipro-instance') }
}
async function checkEndpoint(base, origin, id, signal, path) {
  const r = await request(base, path, signal)
  if (r.status !== (path === '/mcp' ? 401 : 200)) {
    await r.body?.cancel()
    throw Object.assign(Error('HTTP ' + r.status + '，检查隧道、转发路径及认证代理'), {
      status: r.status
    })
  }
  if (id && r.headers.get('x-geminipro-instance') !== id) {
    await r.body?.cancel()
    throw Error('公网与本机实例不一致，请检查转发目标及缓存')
  }
  if (path === '/mcp') {
    await r.body?.cancel()
    if (!r.headers.get('www-authenticate')?.includes(origin + resource))
      throw Error('缺少正确的 WWW-Authenticate 响应头')
    return
  }
  if (!r.headers.get('content-type')?.includes('application/json')) {
    await r.body?.cancel()
    throw Error(path + ' 需要 JSON，检查代理是否插入登录页或验证码')
  }
  const doc = await r.json()
  if (path === resource) {
    if (
      doc.resource !== origin + '/mcp' ||
      !doc.authorization_servers?.some((x) => x === origin || x === origin + '/')
    )
      throw Error('MCP 资源地址不匹配')
  } else if (
    ![origin, origin + '/'].includes(doc.issuer) ||
    doc.authorization_endpoint !== origin + '/authorize' ||
    doc.token_endpoint !== origin + '/token' ||
    doc.registration_endpoint !== origin + '/register'
  )
    throw Error('OAuth 发现文档与公网域名不匹配')
}
const retryableCodes = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT'
])
function transient(e) {
  return (
    e.name === 'TimeoutError' ||
    retryableCodes.has(e.cause?.code ?? e.code) ||
    [408, 502, 503, 504, 520, 521, 522, 523, 524, 530].includes(e.status)
  )
}
function explain(e) {
  return e.cause?.code || e.message
}

// Spend a single retry budget across the three checks. A reset on the last
// request must not force us to repeat two successful discovery requests.
export async function probe(base, origin, id, signal = new AbortController().signal, backoff = []) {
  let retries = 0
  for (const path of [resource, server, '/mcp']) {
    for (;;) {
      signal.throwIfAborted()
      try {
        await checkEndpoint(base, origin, id, signal, path)
        break
      } catch (e) {
        signal.throwIfAborted()
        if (!transient(e) || retries >= backoff.length) throw Error(path + ' · ' + explain(e))
        await delay(backoff[retries++], undefined, { signal })
      }
    }
  }
  return retries
}
const startupBackoff = [1000, 2000, 4000, 8000, 10000, 10000, 10000, 10000]
const doctorBackoff = [1000, 2000, 4000]
export async function publicCheck(origin, id, signal) {
  const budget = AbortSignal.timeout(60000)
  try {
    const retries = await probe(
      origin,
      origin,
      id,
      AbortSignal.any([signal, budget]),
      startupBackoff
    )
    if (!signal.aborted)
      console.log(
        'OK Public HTTPS · OAuth discovery · MCP 401' +
          (retries ? ' · 重试 ' + retries + ' 次后通过' : '')
      )
  } catch (e) {
    if (signal.aborted) return
    const reason = budget.aborted ? '等待公网就绪超过 60 秒' : explain(e)
    console.error('WARN 公网检查未通过：' + reason + '。请运行 geminipro doctor')
  }
}
export async function doctor(p, localOnly) {
  console.log('Tunnel:', p.TUNNEL, '· Access:', p.ACCESS, '· Port:', p.PORT)
  let failed = false
  const test = async (label, fn) => {
    try {
      const value = await fn()
      console.log('OK ' + label)
      return value
    } catch (e) {
      failed = true
      console.error('FAIL ' + label + ' · ' + explain(e))
    }
  }
  if (p.TUNNEL !== 'none')
    await test('隧道程序和参数', async () => {
      tunnelArgs(p)
      await tunnelBinary(p, false)
    })
  const local = await test('本机 MCP · 确认 geminipro start 正在运行', async () => {
    const info = await discover(p.PORT)
    if (p.TUNNEL === 'cloudflare' ? !quickURL(info.origin) : info.origin !== p.PUBLIC_ORIGIN)
      throw Error('公网地址与配置不一致')
    await probe('http://127.0.0.1:' + p.PORT, info.origin, info.id)
    return info
  })
  const origin = p.TUNNEL === 'cloudflare' ? local?.origin : p.PUBLIC_ORIGIN
  if (!localOnly && origin)
    await test('公网 HTTPS / OAuth / 匿名访问拒绝', () =>
      probe(origin, origin, local?.id, AbortSignal.timeout(20000), doctorBackoff))
  if (failed) process.exitCode = 1
}
