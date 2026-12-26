import { parseEnv } from 'node:util'
import {
  readFileSync,
  existsSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  rmSync,
  realpathSync,
  statSync
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, delimiter, resolve, parse, isAbsolute, relative } from 'node:path'
import { homedir } from 'node:os'
import { createInterface } from 'node:readline/promises'
import { configFile, parseOrigin } from './config-file.mjs'
import { contains } from './platform.mjs'

export const defaults = {
  TUNNEL: 'none',
  PORT: '8787',
  PROJECTS_DIR: '~/geminipro-projects',
  STATE_DIR: '~/.local/state/geminipro',
  ACCESS: 'read',
  PUBLIC_ORIGIN: '',
  PROJECTS: '',
  CLOUDFLARED_BIN: '',
  CLOUDFLARE_CONFIG: '',
  CLOUDFLARE_TOKEN_FILE: '',
  TUNNEL_NAME: '',
  NGROK_CONFIG: '',
  NGROK_BIN: '',
  TAILSCALE_BIN: '',
  BASH_EXECUTABLE: '',
  AUTO_INSTALL: 'true'
}
const mappings = {
  port: 'PORT',
  root: 'PROJECTS_DIR',
  access: 'ACCESS',
  tunnel: 'TUNNEL',
  hostname: 'PUBLIC_ORIGIN',
  cloudflared: 'CLOUDFLARED_BIN',
  'cloudflare-config': 'CLOUDFLARE_CONFIG',
  'cloudflare-token-file': 'CLOUDFLARE_TOKEN_FILE',
  'tunnel-name': 'TUNNEL_NAME',
  'ngrok-config': 'NGROK_CONFIG',
  ngrok: 'NGROK_BIN',
  tailscale: 'TAILSCALE_BIN'
}
export const optionNames = Object.keys(mappings)
export const modes = ['cloudflare', 'cloudflare-named', 'ngrok', 'tailscale', 'none']
export function readProfile(env = true) {
  const p = {
    ...defaults,
    ...(existsSync(configFile) ? parseEnv(readFileSync(configFile, 'utf8')) : {})
  }
  if (env)
    for (const key of Object.keys(defaults)) p[key] = process.env['GEMINIPRO_' + key] ?? p[key]
  return p
}
export function expand(s) {
  return s.startsWith('~/') ? resolve(homedir(), s.slice(2)) : s
}
function projectPath(s) {
  if (!s || /[\r\n]/.test(s)) throw Error('项目目录不能为空')
  const path = realpathSync(resolve(expand(s)))
  if (
    !statSync(path).isDirectory() ||
    path.includes(delimiter) ||
    path === parse(path).root ||
    !relative(realpathSync(homedir()), path)
  )
    throw Error('请指定独立项目目录')
  return path
}
export function apply(p, args) {
  const patch = {}
  for (const [name, key] of Object.entries(mappings)) {
    let value = args[name]
    if (value === undefined) continue
    if (!value.trim() || /[\r\n]/.test(value)) throw Error('无效参数 --' + name)
    if (name === 'hostname') value = parseOrigin(value.includes('://') ? value : 'https://' + value)
    if (
      name === 'root' ||
      name.endsWith('file') ||
      name.endsWith('config') ||
      name === 'cloudflared' ||
      name === 'ngrok' ||
      name === 'tailscale'
    )
      value = resolve(expand(value))
    if (
      (name.endsWith('-file') || name.endsWith('-config')) &&
      !statSync(value, { throwIfNoEntry: false })?.isFile()
    )
      throw Error('--' + name + ' 需要已有文件的路径。请勿输入密钥内容。')
    if (name === 'tunnel')
      value =
        { stable: 'cloudflare-named', quick: 'cloudflare', local: 'none', external: 'none' }[
          value
        ] || value
    patch[key] = value
  }
  if (args['no-install-cloudflared']) patch.AUTO_INSTALL = 'false'
  if (args['install-cloudflared']) patch.AUTO_INSTALL = 'true'
  if (args['tunnel-name'] && !args['cloudflare-config']) {
    patch.CLOUDFLARE_TOKEN_FILE = ''
    patch.CLOUDFLARE_CONFIG = ''
  }
  if (args['cloudflare-config']) patch.CLOUDFLARE_TOKEN_FILE = ''
  if ((args['cloudflare-config'] || args['cloudflare-token-file']) && !args['tunnel-name'])
    patch.TUNNEL_NAME = ''
  if (args['cloudflare-token-file']) patch.CLOUDFLARE_CONFIG = ''
  if (args['cloudflare-config'] && args['cloudflare-token-file'])
    throw Error('请选择配置文件或 Token 文件其中之一')
  if (args['clear-projects'] || args.project || args['remove-project']) {
    const projects = new Set(
      args['clear-projects'] ? [] : p.PROJECTS.split(delimiter).filter(Boolean)
    )
    for (const v of args['remove-project'] || []) {
      const target = resolve(expand(v))
      projects.delete(target)
      if (existsSync(target)) projects.delete(realpathSync(target))
    }
    for (const v of args.project || []) projects.add(projectPath(v))
    patch.PROJECTS = [...projects].join(delimiter)
  }
  return patch
}
export function validate(p) {
  if (p.CLOUDFLARE_TOKEN_FILE && p.TUNNEL_NAME) throw Error('请指定 Token 文件或隧道名称其中之一')
  if (!modes.includes(p.TUNNEL)) throw Error('无效 tunnel，请使用 ' + modes.join(', '))
  if (!/^\d+$/.test(p.PORT) || +p.PORT < 1024 || +p.PORT > 65535)
    throw Error('PORT 必须在 1024–65535 之间')
  if (!['read', 'edit', 'full'].includes(p.ACCESS)) throw Error('ACCESS 必须是 read、edit 或 full')
  for (const key of ['PROJECTS_DIR', 'STATE_DIR']) {
    const path = expand(p[key])
    if (!isAbsolute(path) || path === parse(path).root || !relative(homedir(), resolve(path)))
      throw Error(key + ' 请使用专用子目录')
  }
  const state = expand(p.STATE_DIR)
  for (const path of [expand(p.PROJECTS_DIR), ...p.PROJECTS.split(delimiter).filter(Boolean)]) {
    if (contains(state, path) || contains(path, state)) throw Error('项目不能与授权存储目录重叠')
  }
  if (p.TUNNEL !== 'cloudflare') p.PUBLIC_ORIGIN = parseOrigin(p.PUBLIC_ORIGIN)
  if (p.TUNNEL === 'cloudflare-named') {
    if (!p.TUNNEL_NAME && !p.CLOUDFLARE_TOKEN_FILE && !p.CLOUDFLARE_CONFIG)
      throw Error('固定隧道需要 --cloudflare-token-file、--cloudflare-config 或 --tunnel-name')
    if (p.TUNNEL_NAME && !/^[a-zA-Z0-9_][a-zA-Z0-9._-]*$/.test(p.TUNNEL_NAME))
      throw Error('无效的隧道名称')
    if (p.CLOUDFLARE_CONFIG && p.CLOUDFLARE_TOKEN_FILE)
      throw Error('不要同时设置两种 Cloudflare 凭据来源')
  }
  if (p.TUNNEL === 'tailscale') {
    const url = new URL(p.PUBLIC_ORIGIN)
    if (!url.hostname.endsWith('.ts.net') || !['', '8443', '10000'].includes(url.port))
      throw Error('请指定 .ts.net 主机名和端口 443 / 8443 / 10000')
  }
  return p
}
export function save(patch) {
  const existing = existsSync(configFile)
  let content = existing ? readFileSync(configFile, 'utf8') : ''
  if (!existing)
    patch = {
      PORT: defaults.PORT,
      PROJECTS_DIR: defaults.PROJECTS_DIR,
      STATE_DIR: defaults.STATE_DIR,
      ACCESS: 'read',
      TUNNEL: 'none',
      ...patch
    }
  for (let [key, value] of Object.entries(patch)) {
    if (!Object.hasOwn(defaults, key) || /[\r\n]/.test(value)) throw Error('无效的配置项 ' + key)
    const q = ["'", '"', String.fromCharCode(96)].find((c) => !value.includes(c))
    if (!q) throw Error('路径包含不支持的引号组合')
    const line =
      key +
      '=' +
      (/[\s#"'\\]/.test(value) || value.includes(String.fromCharCode(96)) ? q + value + q : value)
    const re = new RegExp('^[ \\t]*(?:export[ \\t]+)?' + key + '[ \\t]*=.*$', 'gm')
    content = re.test(content)
      ? content.replace(re, () => line)
      : content + (content && !content.endsWith('\n') ? '\n' : '') + line + '\n'
  }
  const parsed = parseEnv(content)
  if (Object.keys(patch).some((k) => parsed[k] !== patch[k]))
    throw Error('无法安全保存配置，请检查引号或换行')
  mkdirSync(dirname(configFile), { recursive: true, mode: 0o700 })
  const temp = configFile + '.' + randomUUID()
  try {
    writeFileSync(existing ? temp : configFile, content, { mode: 0o600, flag: 'wx' })
    if (existing) renameSync(temp, configFile)
  } finally {
    if (existing) rmSync(temp, { force: true })
  }
  console.log('Saved ' + configFile)
}
export async function wizard(p, args) {
  const interactive = process.stdin.isTTY && process.stdout.isTTY && !args.yes
  if (!interactive && !args.tunnel && !existsSync(configFile))
    throw Error('请指定 --tunnel，或在交互终端运行 geminipro setup')
  const rl = interactive ? createInterface({ input: process.stdin, output: process.stdout }) : null
  const ask = async (msg, def = '') =>
    rl ? (await rl.question(msg + (def ? ' [' + def + ']' : '') + ' > ')).trim() || def : def
  try {
    console.log(
      'GeminiPro setup\n1. Cloudflare Quick（临时公网，地址变化须重新关联）\n2. Cloudflare Named（已配置的固定隧道）\n3. ngrok\n4. Tailscale Funnel\n5. External HTTPS（由现有隧道或代理转发）'
    )
    const choice =
      args.tunnel ?? (await ask('连接方式', existsSync(configFile) ? p.TUNNEL : 'cloudflare'))
    args.tunnel = modes[Number(choice) - 1] || choice
    const mode = apply(p, { tunnel: args.tunnel }).TUNNEL
    if (mode === 'cloudflare') console.log('无需账号或域名。启动后使用本次分配的临时地址。')
    if (mode === 'cloudflare-named')
      console.log('先在 Cloudflare 配好域名和整站路由。系统已管理同一隧道时请返回并选择 5。')
    if (mode === 'ngrok') console.log('先登录 ngrok，填写账号 Domains 页面分配的域名。')
    if (mode === 'tailscale')
      console.log('请先启用 Funnel，填写设备的 .ts.net 公网地址。端口可用 443、8443 或 10000。')
    if (mode !== 'cloudflare' && !args.hostname)
      args.hostname = await ask('公网 HTTPS 地址或主机名，不带 /mcp', p.PUBLIC_ORIGIN)
    if (
      mode === 'cloudflare-named' &&
      !args['cloudflare-token-file'] &&
      !args['cloudflare-config'] &&
      !args['tunnel-name'] &&
      !p.CLOUDFLARE_CONFIG &&
      !p.CLOUDFLARE_TOKEN_FILE &&
      !p.TUNNEL_NAME
    ) {
      const token = await ask('已有 Tunnel Token 文件路径（本地管理隧道请留空，勿粘贴密钥）')
      if (token) args['cloudflare-token-file'] = token
      else args['tunnel-name'] = await ask('已有隧道名称')
    }
    args.root ??= await ask('主工作目录', p.PROJECTS_DIR)
    args.port ??= await ask('本地端口', p.PORT)
    args.access ??= await ask('权限 read / edit / full（full 可执行任意本机命令）', p.ACCESS)
    const patch = apply(p, args)
    const next = validate({ ...p, ...patch })
    console.log(
      'Tunnel:',
      mode,
      '· Port:',
      next.PORT,
      '· Access:',
      next.ACCESS,
      '\nWorkspace:',
      next.PROJECTS_DIR,
      '\nAdditional projects:',
      next.PROJECTS || '(none)'
    )
    console.log('默认包含工作目录下顶层非隐藏目录链接。工具结果会交给 Gemini。')
    if (mode === 'cloudflare' || mode === 'cloudflare-named') {
      if (next.AUTO_INSTALL === 'true')
        console.log('确认后检查 cloudflared，缺少时自动下载到用户目录并校验 SHA-256。')
      else console.log('cloudflared 自动下载已关闭。')
    }
    if (mode === 'none' || mode === 'cloudflare-named')
      console.log('请确认整站转发到 http://127.0.0.1:' + next.PORT)
    if (mode === 'none') console.log('沿用现有代理，GeminiPro 不管理隧道。')
    if (
      rl &&
      !/^(y|yes)$/i.test(await ask(args['no-start'] ? '保存配置？' : '保存配置并启动？', 'N'))
    ) {
      console.log('已取消，未保存配置或启动服务。')
      return false
    }
    save(patch)
    return next
  } finally {
    rl?.close()
  }
}
