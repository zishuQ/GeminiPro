import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const home = mkdtempSync(join(tmpdir(), 'geminipro download-'))
process.env.HOME = process.env.USERPROFILE = home
try {
  const { cloudflared } = await import('../src/cloudflared.mjs')
  const file = await cloudflared({ forceInstall: true })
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
