import assert from 'node:assert/strict'
import { probe, publicCheck } from '../src/doctor.mjs'

const origin = 'https://quick.example.test'
const resource = '/.well-known/oauth-protected-resource/mcp'
const server = '/.well-known/oauth-authorization-server'
const headers = { 'x-geminipro-instance': 'local' }
const reset = () => {
  throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } })
}
const okResource = () =>
  Response.json({ resource: origin + '/mcp', authorization_servers: [origin] }, { headers })
const okServer = () =>
  Response.json(
    {
      issuer: origin,
      authorization_endpoint: origin + '/authorize',
      token_endpoint: origin + '/token',
      registration_endpoint: origin + '/register'
    },
    { headers }
  )
const challenge = () =>
  new Response(null, {
    status: 401,
    headers: {
      ...headers,
      'www-authenticate': 'Bearer resource_metadata="' + origin + resource + '"'
    }
  })
const original = globalThis.fetch
const paths = []
function sequence(...responses) {
  paths.length = 0
  globalThis.fetch = async (url, opts) => {
    assert.equal(opts.redirect, 'manual')
    paths.push(new URL(url).pathname)
    assert(responses.length, 'unexpected retry')
    return responses.shift()()
  }
}
const run = (waits) => probe(origin, origin, 'local', undefined, waits)
try {
  sequence(
    ...Array(6).fill(reset),
    okResource,
    () => new Response(null, { status: 503 }),
    okServer,
    reset,
    challenge
  )
  assert.equal(await run(Array(8).fill(1)), 8)
  assert.deepEqual(paths, [...Array(7).fill(resource), server, server, '/mcp', '/mcp'])
  sequence(reset, okResource, reset)
  await assert.rejects(run([1]), /oauth-authorization-server.*ECONNRESET/)
  for (const [first, error] of [
    [() => new Response(null, { status: 403 }), /HTTP 403/],
    [() => new Response(null, { status: 429 }), /HTTP 429/],
    [() => new Response(null), /实例不一致/],
    [() => Response.json({}, { headers }), /资源地址不匹配/],
    [
      () => {
        throw new Error('certificate rejected')
      },
      /certificate rejected/
    ]
  ]) {
    sequence(first)
    await assert.rejects(run([1]), error)
    assert.equal(paths.length, 1)
  }
  sequence(okResource, okServer, () => new Response(null, { status: 401, headers }))
  await assert.rejects(run([1]), /WWW-Authenticate/)
  const stop = new AbortController()
  sequence(() => {
    setTimeout(() => stop.abort(), 5)
    reset()
  })
  await publicCheck(origin, 'local', stop.signal)
  assert.equal(paths.length, 1)
  console.log('PASS transient retries, shared budget, strict metadata and cancellation')
} finally {
  globalThis.fetch = original
}
