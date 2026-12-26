import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const home = mkdtempSync(join(tmpdir(), 'geminipro download-'))
process.env.HOME = process.env.USERPROFILE = home
try {
  const { cloudflared } = await import('../src/cloudflared.mjs')
  const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url))
  const config = join(home, 'config.env')
  const env = { ...process.env, GEMINIPRO_CONFIG_FILE: config, PATH: '' }
  const run = (...args) =>
    execFileSync(process.execPath, [cli, ...args], {
      cwd: home,
      env,
      encoding: 'utf8',
      timeout: 180000
    })
  const result = run('install-cloudflared')
  assert.match(result, /OK cloudflared/)
  assert.match(result, / setup/)
  assert(!existsSync(config))
  const file = result.match(/OK cloudflared · ([^\r\n]+)/)[1]
  const output = run('setup', '--tunnel', 'quick', '--yes', '--no-start')
  assert.match(output, /OK cloudflared/)
  assert.doesNotMatch(output, /Downloading cloudflared/)
  assert(!existsSync(join(home, '.local', 'state', 'geminipro')))
  assert(file.startsWith(home))
  assert.equal(await cloudflared({ path: file, allowInstall: false }), file)
  console.log(
    'PASS official release checksum, extraction and --version',
    process.platform,
    process.arch
  )
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}
