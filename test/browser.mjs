import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { randomBytes, createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const tmp = mkdtempSync(join(tmpdir(), 'gemini-browser-'))
const base = 'http://127.0.0.1:18789',
  origin = 'https://mcp.example.test'
const child = spawn(process.execPath, [process.env.TEST_CLI || process.cwd() + '/src/cli.mjs'], {
  cwd: tmp,
  env: {
    ...process.env,
    GEMINIPRO_CONFIG_FILE: join(tmp, 'isolated.env'),
    GEMINIPRO_TUNNEL: 'none',
    GEMINIPRO_PROJECTS: '',
    GEMINIPRO_ACCESS: process.argv[2] || 'read',
    GEMINIPRO_PUBLIC_ORIGIN: 'https://mcp.example.test',
    GEMINIPRO_PROJECTS_DIR: tmp + '/projects',
    GEMINIPRO_PORT: '18789',
    GEMINIPRO_STATE_DIR: tmp + '/state'
  }
})
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const page = await browser.newPage()
  for (let i = 0; i < 400; i++) {
    try {
      if (!(await fetch(base + '/.well-known/oauth-protected-resource/mcp')).ok)
        throw Error('waiting')
      break
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  const redirect_uri = 'https://oauth-redirect.googleusercontent.com/r/test'
  const { client_id, client_secret } = await (
    await fetch(base + '/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        redirect_uris: [redirect_uri],
        token_endpoint_auth_method: 'client_secret_post'
      })
    })
  ).json()
  const code_verifier = randomBytes(40).toString('base64url')
  const code_challenge = createHash('sha256').update(code_verifier).digest('base64url')
  const params = new URLSearchParams({
    client_id,
    redirect_uri,
    resource: origin + '/mcp',
    code_challenge,
    code_challenge_method: 'S256',
    state: 'abc',
    response_type: 'code',
    scope: 'mcp'
  })
  let code
  await page.route('**/*', async (route) => {
    const r = route.request(),
      url = new URL(r.url())
    if (r.url().startsWith(redirect_uri + '?')) {
      code = url.searchParams.get('code')
      return route.fulfill({ body: 'mock callback', contentType: 'text/html' })
    }
    if (url.origin !== origin) return route.abort()
    const headers = await r.allHeaders()
    if (url.pathname === '/approve') console.log('Browser POST origin', headers.origin)
    const resp = await fetch(base + url.pathname + url.search, {
      method: r.method(),
      headers,
      body: r.postDataBuffer() ?? undefined,
      redirect: 'manual'
    })
    if (url.pathname === '/approve') console.log('Response', resp.status)
    await route.fulfill({
      status: resp.status,
      headers: Object.fromEntries(resp.headers),
      body: Buffer.from(await resp.arrayBuffer())
    })
  })
  await page.goto(origin + '/authorize?' + params)
  if (process.env.SAVE_PREVIEW) await page.locator('main').screenshot({ path: 'docs/approval.png' })
  await page.fill('#pin', readFileSync(tmp + '/state/approval-18789', 'utf8').trim())
  await page.click('#submit')
  await page.waitForURL((url) => url.origin + url.pathname === redirect_uri, { timeout: 4500 })
  assert.equal(new URL(page.url()).searchParams.get('state'), 'abc')
  assert(code, 'browser did not reach mock callback')
  const token = await fetch(base + '/token', {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id,
      client_secret,
      grant_type: 'authorization_code',
      code_verifier,
      redirect_uri
    })
  })
  assert.equal(token.status, 200)
  console.log('PASS browser approval, simulated Google redirect, PKCE exchange')
} finally {
  child.kill()
  await browser?.close()
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10 })
}
