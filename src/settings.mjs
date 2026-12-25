import { parseEnv } from 'node:util'
import { existsSync, readFileSync, mkdirSync, realpathSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve, sep, delimiter, parse, isAbsolute, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

import { checkState, contains } from './platform.mjs'
import { configFile as file, parseOrigin } from './config-file.mjs'
const local = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}
const setting = (name, def) => process.env['GEMINIPRO_' + name] ?? local[name] ?? def
export const origin = parseOrigin(setting('PUBLIC_ORIGIN', ''))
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
  const home = realpathSync(homedir())
  const expanded = path.startsWith('~/') ? resolve(home, path.slice(2)) : path
  if (!isAbsolute(expanded) || (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(expanded)))
    throw Error(name + ' must be a local absolute path or start with ~/')
  const dest = resolve(expanded)
  const created = mkdirSync(dest, { recursive: true, mode: 0o700 }) !== undefined
  const real = realpathSync(dest)
  if (real === parse(real).root || relative(home, real) === '')
    throw Error('Use a dedicated subdirectory for ' + name)
  if (name === 'STATE_DIR') checkState(real, created)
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
    p === parse(p).root ||
    relative(realpathSync(homedir()), p) === '' ||
    contains(p, state) ||
    contains(state, p)
  )
    throw Error('Invalid workspace or overlap with STATE_DIR: ' + p)
}
export const bashPath = setting('BASH_EXECUTABLE', '')
if (bashPath && !isAbsolute(bashPath)) throw Error('BASH_EXECUTABLE must be an absolute path')
export const policy = JSON.stringify([origin, access, root, ...projects.sort()])
export const warning = {
  read: 'Gemini 可以读取授权目录中的项目内容。请确认目录内没有敏感数据。',
  edit: 'Gemini 可以读取、创建和修改授权项目中的文件。请先备份重要内容。',
  full: 'Gemini 可以读写项目并以你的身份执行任意 Shell 命令，包括访问项目以外的数据。'
}[access]
