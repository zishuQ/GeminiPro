import { spawnSync, spawn } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
  realpathSync
} from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { loginPlan, manageEntry } from '../src/autostart.mjs'
import { tunnelArgs, quickURL, startProcess } from '../src/tunnel.mjs'
import { discover, probe } from '../src/doctor.mjs'
import { verifiedBytes } from '../src/cloudflared.mjs'

const cli = process.env.TEST_CLI || fileURLToPath(new URL('../src/cli.mjs', import.meta.url))
const home = realpathSync(mkdtempSync(join(tmpdir(), 'geminipro launcher-')))
const config = join(home, 'config.env')
const env = { ...process.env }
for (const name of Object.keys(env)) if (name.startsWith('GEMINIPRO_')) delete env[name]
Object.assign(env, {
  HOME: home,
  USERPROFILE: home,
  GEMINIPRO_CONFIG_FILE: config,
  TUNNEL_TOKEN: 'do-not-inherit'
})
const opts = { env, cwd: home, encoding: 'utf8', timeout: 45000 }
function run(...args) {
  const r = spawnSync(process.execPath, [cli, ...args], opts)
  assert.equal(r.status, 0, r.stderr || r.error?.message)
  return r.stdout
}
const saved = () => parseEnv(readFileSync(config, 'utf8'))
const owner = createServer()
owner.listen(0, '127.0.0.1')
await once(owner, 'listening')
const port = String(owner.address().port)
const base = 'http://127.0.0.1:' + port
const local = 'https://fixed.example.test'
const url = 'https://my-test.trycloudflare.com'
const stop = join(home, 'stop')
let child, done
try {
  assert.match(run('--help'), /geminipro install-cloudflared/)
  assert(!existsSync(config))
  const prepared = run(
    'setup',
    '--yes',
    '--no-start',
    '--tunnel',
    'quick',
    '--cloudflared',
    process.execPath
  )
  assert.match(prepared, /OK cloudflared/)
  assert.match(prepared, /启动命令.* start/)
  assert.match(prepared, / doctor/)
  assert(!existsSync(join(home, 'starts')))
  assert.equal(saved().TUNNEL, 'cloudflare')
  const noBinary = join(home, 'missing-file')
  for (const [mode, hostname] of [
    ['ngrok', 'sample.ngrok-free.dev'],
    ['tailscale', 'sample.tailnet.ts.net'],
    ['none', 'fixed.example.test']
  ]) {
    const out = run(
      'setup',
      '--yes',
      '--no-start',
      '--tunnel',
      mode,
      '--hostname',
      hostname,
      '--cloudflared',
      noBinary
    )
    assert.equal(saved().TUNNEL, mode)
    assert.equal(saved().PUBLIC_ORIGIN, 'https://' + hostname)
    assert.doesNotMatch(out, /OK cloudflared|Downloading cloudflared/)
  }
  const offline = run(
    'setup',
    '--yes',
    '--no-start',
    '--tunnel',
    'cloudflare',
    '--no-install-cloudflared'
  )
  assert.doesNotMatch(offline, /OK cloudflared|Downloading cloudflared/)
  rmSync(config)
  const plan = loginPlan(process.platform, home, home, home)
  manageEntry(plan, 'install')
  assert(existsSync(plan.path))
  manageEntry(plan, 'status')
  assert.throws(() => manageEntry(plan, 'install'))
  manageEntry(plan, 'uninstall')
  assert(!existsSync(plan.path))
  if (plan.body) {
    writeFileSync(plan.path, 'not managed')
    assert.throws(() => manageEntry(plan, 'uninstall'))
    assert.equal(readFileSync(plan.path, 'utf8'), 'not managed')
  }
  await assert.rejects(verifiedBytes(new Response('wrong'), 'unknown'), /SHA-256/)
  await assert.rejects(verifiedBytes(new Response('oversized'), 'unknown', 2), /oversized/)
  assert(!quickURL('https://api.trycloudflare.com'))
  assert(!quickURL(url + '.other.net'))
  const timeout = startProcess(
    process.execPath,
    ['-e', 'setTimeout(()=>{},5000)'],
    true,
    assert.fail,
    100
  )
  try {
    await assert.rejects(timeout.ready, /超时/)
  } finally {
    timeout.stop()
  }
  const p = { PORT: port, TUNNEL: 'cloudflare-named', PUBLIC_ORIGIN: local }
  assert.deepEqual(tunnelArgs({ ...p, TUNNEL_NAME: 'demo' }), [
    'tunnel',
    '--url',
    base,
    'run',
    'demo'
  ])
  assert.deepEqual(tunnelArgs({ ...p, TUNNEL: 'ngrok' }), ['http', base, '--url', local])
  assert.deepEqual(
    tunnelArgs({ ...p, TUNNEL: 'tailscale', PUBLIC_ORIGIN: 'https://machine.example.ts.net:8443' }),
    ['funnel', '--https=8443', base]
  )
  assert.throws(() => tunnelArgs({ ...p, CLOUDFLARE_TOKEN_FILE: join(home, 'missing') }))
  const token = join(home, 'token')
  const contents = crypto.randomUUID()
  writeFileSync(token, contents)
  assert.deepEqual(tunnelArgs({ ...p, CLOUDFLARE_TOKEN_FILE: token }), [
    'tunnel',
    'run',
    '--token-file',
    token
  ])
  assert.deepEqual(tunnelArgs({ ...p, CLOUDFLARE_CONFIG: token }), [
    'tunnel',
    '--config',
    token,
    'run'
  ])
  const extra = join(home, 'additional #1')
  mkdirSync(extra)
  writeFileSync(config, '# legacy\nPUBLIC_ORIGIN=' + local + '\nPORT=' + port + '\n')
  assert.match(run('status'), /Tunnel: none/)
  run('settings', 'set', '--project', extra, '--project', extra)
  assert.equal(saved().PROJECTS, extra)
  run('settings', 'set', '--remove-project', extra)
  assert.equal(saved().PROJECTS, '')
  run('settings', 'set', '--project', extra)
  run('settings', 'set', '--clear-projects')
  assert.equal(saved().PROJECTS, '')
  assert.match(readFileSync(config, 'utf8'), /^# legacy/)
  run(
    'setup',
    '--yes',
    '--no-start',
    '--tunnel',
    'cloudflare',
    '--cloudflared',
    process.execPath,
    '--no-install-cloudflared'
  )
  assert.equal(saved().AUTO_INSTALL, 'false')
  assert.equal(saved().PUBLIC_ORIGIN, local)
  // Node executes this local fixture as "node tunnel --url ...". No network tunnel is opened.
  writeFileSync(
    join(home, 'tunnel'),
    [
      "const fs=require('node:fs')",
      'if(process.env.TUNNEL_TOKEN)process.exit(3)',
      "fs.appendFileSync('starts',JSON.stringify(process.argv.slice(2)))",
      "process.stderr.write('https://my-test.try')",
      "setTimeout(()=>process.stderr.write('cloudflare.com |'),50)",
      "setInterval(()=>{if(fs.existsSync('stop'))process.exit(9)},100)",
      'setTimeout(()=>process.exit(8),90000)'
    ].join('\n')
  )
  const occupied = spawnSync(process.execPath, [cli, 'start', '--no-public-check'], opts)
  assert.equal(occupied.status, 1)
  assert.match(occupied.stderr, /已占用/)
  assert(!existsSync(join(home, 'starts')))
  await new Promise((resolve) => owner.close(resolve))
  child = spawn(process.execPath, [cli, 'start', '--no-public-check'], { cwd: home, env })
  done = once(child, 'close')
  let output = ''
  for (const stream of [child.stdout, child.stderr])
    stream.setEncoding('utf8').on('data', (chunk) => {
      output += chunk
    })
  for (let i = 0; i < 450 && !output.includes(url + '/mcp') && child.exitCode === null; i++)
    await delay(100)
  assert(output.includes('GeminiPro ready'), output)
  assert(output.includes(url + '/mcp'), output)
  assert.equal(readFileSync(join(home, 'starts'), 'utf8'), JSON.stringify(['--url', base]))
  const info = await discover(port)
  assert.equal(info.origin, url)
  assert(info.id)
  await probe(base, url, info.id)
  await assert.rejects(probe(base, url, 'wrong-id'), /实例不一致/)
  assert.match(run('connection-test', '--local'), /OK 本机/)
  assert.match(run('status'), /my-test.trycloudflare.com/)
  writeFileSync(stop, '')
  assert.equal((await done)[0], 1)
  await assert.rejects(discover(port))
  assert.match(output, /隧道进程已退出/)
  const named = run(
    'setup',
    '--yes',
    '--stable',
    '--url',
    local,
    '--cloudflare-token-file',
    token,
    '--install-cloudflared',
    '--no-start'
  )
  assert.match(named, /OK cloudflared/)
  assert(!named.includes(contents))
  assert.equal(saved().TUNNEL, 'cloudflare-named')
  assert.equal(saved().CLOUDFLARE_TOKEN_FILE, token)
  assert(!readFileSync(config, 'utf8').includes(contents))
  run('setup', '--yes', '--tunnel', 'none', '--no-start')
  assert.equal(saved().PUBLIC_ORIGIN, local)
  assert.match(run('status'), /Tunnel: none/)
  console.log(
    'PASS legacy config, login entry, projects, providers, port conflict, Quick lifecycle and discovery',
    process.platform
  )
} finally {
  owner.close()
  if (child && child.exitCode === null) {
    writeFileSync(stop, '')
    const timer = setTimeout(() => child.kill(), 6000)
    await done
    clearTimeout(timer)
  }
  rmSync(home, { recursive: true, force: true, maxRetries: 10 })
}
