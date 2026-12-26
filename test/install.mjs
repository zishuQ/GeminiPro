import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, delimiter } from 'node:path'
import { fileURLToPath } from 'node:url'
const win = process.platform === 'win32'
const tmp = mkdtempSync(join(tmpdir(), 'geminipro-install-'))
const prefix = join(tmp, 'cli')
const home = join(tmp, 'home')
const npm = (...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], { encoding: 'utf8' })
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
try {
  const archive =
    process.argv[2] || join(tmp, npm('pack', '--silent', '--pack-destination', tmp).trim())
  npm('install', '-g', '--prefix', prefix, '--ignore-scripts', '--no-fund', archive)
  mkdirSync(home)
  const env = { ...process.env, HOME: home, USERPROFILE: home }
  for (const key of Object.keys(env)) if (key.startsWith('GEMINIPRO_')) delete env[key]
  const bin = win ? prefix : join(prefix, 'bin')
  env.PATH = bin + delimiter + process.env.PATH
  const command = (...args) =>
    win
      ? execFileSync('cmd.exe', ['/d', '/c', 'geminipro.cmd', ...args], {
          cwd: bin,
          env,
          encoding: 'utf8'
        })
      : execFileSync(join(bin, 'geminipro'), args, { env, encoding: 'utf8' })
  assert.match(command('--help'), /geminipro init/)
  assert.match(command('--help'), /geminipro install-cloudflared/)
  assert.equal(command('--version').trim(), pkg.version)
  assert.throws(() => command('init', 'http://not-https.example.test'))
  command('init', 'https://mcp.example.test')
  command('init', 'https://other.example.test')
  assert.match(
    readFileSync(join(home, '.config', 'geminipro', 'config.env'), 'utf8'),
    /^PUBLIC_ORIGIN=https:\/\/mcp\.example\.test$/m
  )
  assert.match(command('status'), /GeminiPro settings/)
  const output = command('setup', '--yes', '--no-start', '--tunnel', 'none')
  assert.match(output, /geminipro start/)
  assert.match(output, /geminipro doctor/)
  assert.doesNotMatch(output, /Downloading cloudflared|OK cloudflared/)
  const cli = win
    ? join(prefix, 'node_modules', 'geminipro', 'src', 'cli.mjs')
    : join(bin, 'geminipro')
  for (const mode of ['read', 'edit', 'full']) {
    execFileSync(process.execPath, [fileURLToPath(new URL('e2e.mjs', import.meta.url)), mode], {
      env: { ...env, TEST_CLI: cli },
      stdio: 'inherit'
    })
  }
  console.log('PASS installed CLI on ' + process.platform)
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 10 })
}
