import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes, createHash } from 'node:crypto'
import {
  symlinkSync,
  unlinkSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  statSync,
  rmSync
} from 'node:fs'
import assert from 'node:assert/strict'
const tmp = mkdtempSync(join(tmpdir(), 'geminipro test-')),
  secret = randomBytes(32).toString('hex')
import { once } from 'node:events'
import { openStore } from '../src/store.mjs'
import { pathToFileURL } from 'node:url'
mkdirSync(tmp + '/projects')
mkdirSync(tmp + '/linked')
mkdirSync(tmp + '/显式 project')
mkdirSync(tmp + '/ordinary')
mkdirSync(tmp + '/projects/not-a-project')
symlinkSync(tmp + '/linked', tmp + '/projects/alias', 'junction')
symlinkSync(tmp + '/linked', tmp + '/projects/example', 'junction')
symlinkSync(tmp + '/missing', tmp + '/projects/broken', 'junction')
const git = (...args) => execFileSync('git', args, { cwd: join(tmp, 'linked') })
git('init', '--quiet')
writeFileSync(tmp + '/linked/sample.md', 'BEFORE_REVIEW\n')
git('add', '--', 'sample.md')
writeFileSync(tmp + '/linked/sample.md', 'LINK_OK\n')
writeFileSync(tmp + '/projects/probe.txt', 'GEMINIPRO_SAMPLE_OK')
let child
let stderr = ''
async function start() {
  child = spawn(process.execPath, [process.env.TEST_CLI || process.cwd() + '/src/cli.mjs'], {
    cwd: tmp,
    env: {
      ...process.env,
      GEMINIPRO_CONFIG_FILE: join(tmp, 'isolated.env'),
      GEMINIPRO_TUNNEL: 'none',
      GEMINIPRO_PROJECTS: join(tmp, '显式 project'),
      GEMINIPRO_STATE_DIR: tmp + '/state',
      GEMINIPRO_ACCESS: process.argv[2] || 'read',
      GEMINIPRO_PUBLIC_ORIGIN: 'https://mcp.example.test',
      GEMINIPRO_PROJECTS_DIR: tmp + '/projects',
      GEMINIPRO_PORT: '18787',
      CODEXPRO_HTTP_TOKEN: secret
    }
  })
  child.stderr.on('data', (b) => {
    stderr += b.toString()
    console.error(b.toString().replaceAll(secret, '***').slice(0, 200))
  })
  for (let i = 0; i < 400; i++) {
    if (child.exitCode !== null) throw Error('startup')
    try {
      if (!(await fetch(base + '/.well-known/oauth-protected-resource/mcp')).ok)
        throw Error('waiting')
      break
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  if (child.exitCode !== null) throw Error('startup failed')
}
async function restart() {
  const done = once(child, 'exit')
  child.kill('SIGKILL')
  await done
  await start()
}
const base = 'http://127.0.0.1:18787',
  origin = 'https://mcp.example.test',
  resource = origin + '/mcp'
const form = (data) => ({ method: 'POST', body: new URLSearchParams(data), headers: { origin } })
const json = (data, h = {}) => ({
  method: 'POST',
  body: JSON.stringify(data),
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    ...h
  }
})
async function request(path, opts = {}, status = 200) {
  const r = await fetch(base + path, { redirect: 'manual', ...opts })
  if (r.status !== status)
    throw Error(path.split('?')[0] + ' ' + r.status + ' ' + (await r.text()).slice(0, 180))
  return r
}
try {
  await start()
  assert(
    (await request('/mcp', {}, 401)).headers.get('www-authenticate').includes('resource_metadata')
  )
  for (const p of [
    'oauth-protected-resource',
    'oauth-protected-resource/mcp',
    'oauth-authorization-server'
  ])
    await request('/.well-known/' + p)
  // Each SDK limiter checks forwarding headers on its first request.
  const forwarded = (n) => json({}, { 'X-Forwarded-For': '192.0.2.' + n })
  for (const [path, limit] of [
    ['/register', 20],
    ['/authorize', 100],
    ['/token', 50]
  ]) {
    const r = await request(path, forwarded(1), 400)
    assert.equal(r.headers.get('ratelimit-limit'), String(limit))
    assert.equal(r.headers.get('ratelimit-remaining'), String(limit - 1))
  }
  const redirect_uri = 'https://oauth-redirect.googleusercontent.com/r/test'
  const register = (u) => json({ redirect_uris: [u], token_endpoint_auth_method: 'none' })
  await request('/register', register('https://example.com/r/test'), 400)
  const production = [redirect_uri, redirect_uri.replace('/r/', '/a/')]
  const extra = ['sandbox', 'test'].flatMap((env) =>
    production.map((url) => url.replace('redirect.', 'redirect-' + env + '.'))
  )
  const registerMany = (redirect_uris) =>
    json({ redirect_uris, token_endpoint_auth_method: 'none' })
  await request('/register', registerMany(extra), 400)
  for (const uri of [
    extra[0].replace('.com/', '.com.example.org/'),
    extra[0].replace('/r/', '/r/../'),
    extra[0] + '?extra=1',
    'https://example.org/r/test'
  ]) {
    await request('/register', registerMany([...production, uri]), 400)
  }
  const { client_id, redirect_uris } = await (
    await request('/register', registerMany([...extra, ...production]), 201)
  ).json()
  assert.deepEqual(redirect_uris, production)
  const remaining = Number(
    (await request('/register', forwarded(2), 400)).headers.get('ratelimit-remaining')
  )
  assert(remaining > 0 && remaining < 19)
  for (let i = 0; i < remaining; i++) await request('/register', forwarded(i + 3), 400)
  await request('/register', forwarded(100), 429)
  assert.doesNotMatch(stderr, /ERR_ERL_/)
  console.log('PASS independent OAuth limits and forwarded requests')
  const code_verifier = randomBytes(40).toString('base64url')
  const code_challenge = createHash('sha256').update(code_verifier).digest('base64url')
  const authorize = (uri) =>
    '/authorize?' +
    new URLSearchParams({
      client_id,
      redirect_uri: uri,
      resource,
      code_challenge,
      code_challenge_method: 'S256',
      state: 'abc',
      response_type: 'code',
      scope: 'mcp'
    })
  for (const uri of [...extra, redirect_uri + '-unregistered']) {
    const rejected = await request(authorize(uri), {}, 400)
    assert.equal(rejected.headers.get('location'), null)
  }
  console.log('PASS mixed Google registration, production-only redirects')
  const page = await (await request(authorize(redirect_uri))).text()
  const nonce = page.match(/name=nonce value="([^"]+)/)[1]
  for (const source of ['null', 'https://example.org']) {
    const blocked = await request(
      '/approve',
      {
        ...form({ nonce, pin: readFileSync(tmp + '/state/approval-18787', 'utf8').trim() }),
        headers: { origin: source }
      },
      403
    )
    assert((await blocked.text()).includes('请求来源'))
  }
  await request('/approve', form({ nonce, pin: 'bad' }), 403)
  const html = await (
    await request(
      '/approve',
      form({ nonce, pin: readFileSync(tmp + '/state/approval-18787', 'utf8').trim() })
    )
  ).text()
  const loc = new URL(html.match(/id="callback" href="([^"]+)/)[1].replaceAll('&amp;', '&'))
  assert.equal(loc.searchParams.get('state'), 'abc')
  const data = {
    code: loc.searchParams.get('code'),
    grant_type: 'authorization_code',
    client_id,
    redirect_uri,
    resource,
    code_verifier
  }
  await request('/token', form({ ...data, code_verifier: 'a'.repeat(50) }), 400)
  const tokens = await (await request('/token', form(data))).json()
  await request('/token', form(data), 400)
  if (process.platform !== 'win32')
    assert.equal(statSync(tmp + '/state/oauth-18787.sqlite').mode & 0o777, 0o600)
  const file = readFileSync(tmp + '/state/oauth-18787.sqlite')
  assert(!file.includes(tokens.access_token) && !file.includes(tokens.refresh_token))
  await restart()
  const refresh = form({
    grant_type: 'refresh_token',
    client_id,
    refresh_token: tokens.refresh_token,
    resource
  })
  const { access_token } = await (await request('/token', refresh)).json()
  await request('/token', refresh, 400)
  await restart()
  await request('/token', refresh, 400)
  const h = { authorization: 'Bearer ' + access_token }
  await request('/admin/profile', { headers: h }, 404)
  const rpc = (method, params = {}) => ({ jsonrpc: '2.0', method, params, id: 1 })
  const init = rpc('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'test', version: '1' }
  })
  await request('/mcp?codexpro_token=' + secret, json(init), 401)
  await request('/mcp', json(init, { authorization: 'Bearer ' + secret }), 401)
  const call = async (body) => (await (await request('/mcp', json(body, h))).json()).result
  assert.equal((await call(init)).serverInfo.name, 'GeminiPro')
  await request('/mcp', json(init, { authorization: 'Bearer ' + tokens.access_token }))
  const { tools } = await call(rpc('tools/list'))
  console.log('PASS OAuth, legacy rejected, tools', tools.map((t) => t.name).join(','))
  const names = tools.map((t) => t.name)
  const mode = process.argv[2] || 'read'
  assert.equal(names.includes('bash'), mode === 'full')
  assert.equal(names.includes('write'), mode !== 'read')
  assert.equal(names.includes('geminipro'), mode === 'full')
  const invoke = (name, args = {}) => call(rpc('tools/call', { name, arguments: args }))
  const listing = await invoke('list_workspaces')
  const { workspaces, count, project_count, selected_workspace_id } = listing.structuredContent
  assert.equal(count, 3)
  assert.equal(project_count, 2)
  assert.equal(workspaces[0].name, 'projects')
  assert.equal(workspaces[0].is_default, true)
  assert.equal(selected_workspace_id, workspaces[0].workspace_id)
  assert(workspaces.some((w) => w.name === '显式 project'))
  const project = workspaces.find((w) => w.name === 'linked')
  assert.deepEqual(project.aliases, ['alias', 'example'])
  assert.equal(project.id, project.workspace_id)
  assert(!JSON.stringify(listing).includes('geminipro test-'))
  assert.doesNotMatch(JSON.stringify(listing), /broken|not-a-project/)
  assert.match(listing.content[0].text, /linked/)
  assert.match(listing.content[0].text, /显式 project/)
  assert.match(listing.content[0].text, /example/)
  assert.match(
    JSON.stringify(await invoke('read', { workspace_id: project.workspace_id, path: 'sample.md' })),
    /LINK_OK/
  )
  const tree = await invoke('tree', { max_depth: 1 })
  assert(!tree.isError)
  assert.doesNotMatch(JSON.stringify(tree), /broken/)
  assert.match(tree.content[0].text, /example/)
  const root = await invoke('open_current_workspace')
  assert(!root.isError)
  const linked = await invoke('open_workspace', { root: tmp + '/linked' })
  assert(!linked.isError)
  assert.equal(linked.structuredContent.workspace_id, project.workspace_id)
  unlinkSync(tmp + '/projects/alias')
  symlinkSync(tmp + '/ordinary', tmp + '/projects/alias', 'junction')
  const changed = (await invoke('list_workspaces')).structuredContent
  assert.equal(changed.project_count, 2)
  assert.deepEqual(changed.workspaces.find((w) => w.id === project.id).aliases, ['example'])
  unlinkSync(tmp + '/projects/example')
  symlinkSync(tmp + '/missing', tmp + '/projects/example', 'junction')
  const stale = await invoke('list_workspaces')
  assert.equal(stale.structuredContent.project_count, 1)
  assert.doesNotMatch(JSON.stringify(stale), /example|linked|ordinary/)
  assert.doesNotMatch(JSON.stringify(await invoke('tree', { max_depth: 1 })), /example|broken/)
  unlinkSync(tmp + '/projects/example')
  symlinkSync(tmp + '/linked', tmp + '/projects/example', 'junction')
  console.log('PASS authorized names, aliases, direct IDs, redaction and broken link filtering')
  assert(
    JSON.stringify(
      await invoke('read', {
        path: 'sample.md',
        workspace_id: linked.structuredContent.workspace_id
      })
    ).includes('LINK_OK')
  )
  const diff = await invoke('git_diff', { workspace_id: linked.structuredContent.workspace_id })
  assert(!diff.isError)
  assert.match(JSON.stringify(diff), /-BEFORE_REVIEW/)
  assert.match(JSON.stringify(diff), /\+LINK_OK/)
  console.log('PASS uncommitted Git diff in linked project')
  assert((await invoke('open_workspace', { root: tmp + '/state' })).isError)
  await request('/mcp', json(init, { ...h, origin: 'https://unrelated.example' }), 403)
  const read = await invoke('read', {
    path: 'probe.txt',
    workspace_id: root.structuredContent.workspace_id
  })
  assert(JSON.stringify(read).includes('GEMINIPRO_SAMPLE_OK'))
  if (mode !== 'read') {
    const result = await invoke('write', {
      path: 'check.txt',
      content: 'ok',
      workspace_id: root.structuredContent.workspace_id
    })
    assert(!result.isError)
    assert.equal(readFileSync(tmp + '/projects/check.txt', 'utf8').trim(), 'ok')
  }
  const first = tools.find(
    (t) =>
      !t.inputSchema.required?.length &&
      /^(server_config|pwd|list_projects|list_roots|list_workspaces|status|workspace_info|list_directory|list_files)$/.test(
        t.name
      )
  )
  assert(first)
  if (first) {
    const result = await call(rpc('tools/call', { name: first.name, arguments: {} }))
    assert(!result.isError)
    console.log('PASS', first.name)
  }
  if (mode === 'full') {
    const bash = await invoke('bash', {
      workspace_id: root.structuredContent.workspace_id,
      command: 'echo GEMINIPRO_SHELL_OK'
    })
    assert(
      !bash.isError && bash.structuredContent?.stdout?.includes('GEMINIPRO_SHELL_OK'),
      JSON.stringify(bash).slice(0, 600)
    )
  }
  const storage = openStore(pathToFileURL(tmp + '/state/'), 18787)
  if (mode === 'edit') storage.bind('changed policy')
  else storage.revokeAll()
  storage.close()
  await request('/mcp', json(init, h), 401)
  console.log('PASS two hard restarts, refresh rotation, storage permissions, revocation')
} finally {
  child.kill()
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10 })
}
