import { readFileSync, existsSync } from 'node:fs'
import { delimiter } from 'node:path'
import { bashPath, dir, root, projects, access, port, origin } from './settings.mjs'
import { openStore } from './store.mjs'
const command = process.argv[2] || 'start'
if (command === 'code') {
  if (!process.stdout.isTTY) throw Error('Use an interactive terminal to display the PIN')
  const response = await fetch(
    'http://127.0.0.1:' + port + '/.well-known/oauth-protected-resource/mcp',
    { signal: AbortSignal.timeout(3000) }
  )
  if ((await response.json()).resource !== origin + '/mcp') throw Error('Server origin mismatch')
  console.log(readFileSync(new URL('approval-' + port, dir), 'utf8').trim())
} else if (command === 'revoke') {
  openStore(dir, port).revokeAll()
  console.log('Revoked all local grants. Reconnect in Gemini.')
} else if (command === 'start' || command === 'status') {
  if (!existsSync(new URL('../.runtime/dist/server.js', import.meta.url)))
    throw Error('Run npm run build first')
  for (const k of Object.keys(process.env))
    if (/^(CODEXPRO|CODEBASE_BRIDGE)_/.test(k)) delete process.env[k]
  Object.assign(process.env, {
    CODEXPRO_ROOT: root,
    CODEXPRO_ALLOWED_ROOTS: projects.join(delimiter),
    CODEXPRO_PORT: String(port),
    CODEXPRO_BASH_EXECUTABLE: bashPath,
    CODEXPRO_TOOL_MODE: 'full',
    CODEXPRO_WRITE_MODE: access === 'read' ? 'off' : 'workspace',
    CODEXPRO_BASH_MODE: access === 'full' ? 'full' : 'off',
    CODEXPRO_CODEX_SESSIONS: 'off'
  })
  process.chdir(root)
  const { run } = await import('./http.mjs')
  run()
} else throw Error('Use start, status, code or revoke')
