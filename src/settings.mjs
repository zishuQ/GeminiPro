import { parseEnv } from 'node:util'
import { existsSync, readFileSync, mkdirSync, realpathSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve, sep, delimiter } from 'node:path'
import { pathToFileURL } from 'node:url'

const file = new URL('../.env', import.meta.url)
const local = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}
const setting = (name, def) => process.env['GEMINIPRO_' + name] ?? local[name] ?? def
const address = setting('PUBLIC_ORIGIN', '')
if (!URL.canParse(address)) throw Error('Copy .env.example to .env and set PUBLIC_ORIGIN')
const site = new URL(address)
if (
  site.protocol !== 'https:' ||
  site.hostname === 'mcp.example.com' ||
  ![site.origin, site.origin + '/'].includes(address)
)
  throw Error(
    'PUBLIC_ORIGIN must be your HTTPS origin without credentials, path, query or fragment'
  )
export const origin = site.origin
export const port = Number(setting('PORT', 8787))
export const access = setting('ACCESS', 'read')
if (
  !Number.isInteger(port) ||
  port < 1024 ||
  port > 65535 ||
  !['read', 'edit', 'full'].includes(access)
)
  throw Error('Expected PORT 1024–65535 and ACCESS read, edit or full')
function directory(name, def) {
  const path = setting(name, def)
  if (!path.startsWith('~/') && !path.startsWith('/'))
    throw Error(name + ' must be absolute or start with ~/')
  const dest = resolve(path.replace(/^~\//, homedir() + '/'))
  mkdirSync(dest, { recursive: true, mode: 0o700 })
  const real = realpathSync(dest)
  if (real === sep || real === realpathSync(homedir()))
    throw Error('Use a dedicated subdirectory for ' + name)
  return real
}
const state = directory('STATE_DIR', '~/.local/state/geminipro')
export const dir = pathToFileURL(state + sep)
export const root = directory('PROJECTS_DIR', '~/geminipro-projects')
export const projects = []
for (const entry of readdirSync(root, { withFileTypes: true })) {
  if (!entry.isSymbolicLink() || entry.name.startsWith('.')) continue
  const path = resolve(root, entry.name)
  try {
    if (statSync(path).isDirectory()) projects.push(realpathSync(path))
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    console.warn('Skipping broken link:', entry.name)
  }
}
for (const p of [root, ...projects]) {
  if (
    p.includes(delimiter) ||
    p.trim() !== p ||
    p === sep ||
    p === realpathSync(homedir()) ||
    (state + sep).startsWith(p + sep) ||
    (p + sep).startsWith(state + sep)
  )
    throw Error('Invalid workspace or overlap with STATE_DIR: ' + p)
}
if (statSync(state).mode & 0o077)
  throw Error('STATE_DIR must be private. Use a dedicated directory with mode 700.')
export const policy = JSON.stringify([origin, access, root, ...projects.sort()])
export const warning = {
  read: 'Gemini 可以读取授权目录中的项目内容。请确认目录内没有敏感数据。',
  edit: 'Gemini 可以读取、创建和修改授权项目中的文件。请先备份重要内容。',
  full: 'Gemini 可以读写项目并以你的身份执行任意 Shell 命令，包括访问项目以外的数据。'
}[access]
