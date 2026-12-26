import { readProfile, validate, expand } from './profile.mjs'
import { existsSync, mkdirSync, realpathSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve, sep, delimiter, parse, isAbsolute, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

import { checkState, contains } from './platform.mjs'
import { parseOrigin, configFile } from './config-file.mjs'
export const profile = validate(readProfile())
const setting = (key, def) => profile[key] ?? def
export let origin = profile.TUNNEL === 'cloudflare' ? '' : profile.PUBLIC_ORIGIN
export const port = Number(setting('PORT', 8787))
export const access = setting('ACCESS', 'read')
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
const statePath = profile.TUNNEL === 'cloudflare' ? resolve(state, 'quick') : state
if (statePath !== state) {
  const created = mkdirSync(statePath, { recursive: true, mode: 0o700 }) !== undefined
  if (!contains(state, realpathSync(statePath))) throw Error('Invalid quick state directory')
  checkState(statePath, created)
}
export const dir = pathToFileURL(statePath + sep)
export const root = directory('PROJECTS_DIR', '~/geminipro-projects')
export const projects = profile.PROJECTS.split(delimiter)
  .filter(Boolean)
  .map((p) => {
    const path = realpathSync(expand(p))
    if (!statSync(path).isDirectory()) throw Error('Not a project directory: ' + p)
    return path
  })
export const projectSources = new Map(
  projects.map((path) => [realpathSync.native(path), { explicit: true, links: [] }])
)
for (const entry of readdirSync(root, { withFileTypes: true })) {
  if (!entry.isSymbolicLink() || entry.name.startsWith('.')) continue
  const path = resolve(root, entry.name)
  try {
    if (statSync(path).isDirectory()) {
      const target = realpathSync(path)
      if (!projects.includes(target)) projects.push(target)
      const canonical = realpathSync.native(target)
      if (!projectSources.has(canonical))
        projectSources.set(canonical, { explicit: false, links: [] })
      projectSources.get(canonical).links.push(path)
    }
  } catch (e) {
    if (!['ENOENT', 'ENOTDIR', 'ELOOP'].includes(e.code)) throw e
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
for (const key of ['CLOUDFLARE_TOKEN_FILE', 'CLOUDFLARE_CONFIG', 'NGROK_CONFIG', 'CONFIG_FILE']) {
  const file = key === 'CONFIG_FILE' ? configFile : expand(profile[key])
  if (
    file &&
    [root, ...projects].some(
      (p) => contains(p, file) || (existsSync(file) && contains(p, realpathSync(file)))
    )
  )
    throw Error('凭据或配置文件不得位于项目内：' + key)
}
export let policy = JSON.stringify([origin, access, root, ...projects.sort()])
export function bindOrigin(url) {
  origin = parseOrigin(url)
  policy = JSON.stringify([origin, access, root, ...projects])
}
export const warning = {
  read: 'Gemini 可以读取授权目录中的项目内容。请确认目录内没有敏感数据。',
  edit: 'Gemini 可以读取、创建和修改授权项目中的文件。请先备份重要内容。',
  full: 'Gemini 可以读写项目并以你的身份执行任意 Shell 命令，包括访问项目以外的数据。'
}[access]
