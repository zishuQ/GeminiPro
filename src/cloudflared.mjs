import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { join, isAbsolute, delimiter } from 'node:path'
import { homedir } from 'node:os'
import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
  chmodSync,
  statSync
} from 'node:fs'

// GitHub asset SHA-256 (compressed archives on macOS) from https://github.com/cloudflare/cloudflared/releases/expanded_assets/2026.12.2
const version = '2026.12.2'
const digests = {
  'cloudflared-darwin-amd64.tgz':
    'f64432dc7b116f78f70853900cc2bb2fd8bc2d9b38acd704b23dcdce2cacfa97',
  'cloudflared-darwin-arm64.tgz':
    '9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3',
  'cloudflared-linux-386': 'ebd67ce26bd6853563b4c1d54ab08f9a48dae125a5de07fd3274c9e1dccc85a2',
  'cloudflared-linux-amd64': '758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2',
  'cloudflared-linux-arm': 'e175a36a85d351d0eb2078bd1f7b7b1ce65330644ab85ce30849244f4eb60010',
  'cloudflared-linux-arm64': '4dcab96c353485a9b7f3919c2762f2875560553469460c821a696b6f16e2d947',
  'cloudflared-windows-386.exe': '017709a6d7e6bebb1e6691a0e856002a78ba1431531a31495ce85a04c69305b1',
  'cloudflared-windows-amd64.exe':
    '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'
}
export function asset(platform = process.platform, arch = process.arch) {
  const cpu = { arm64: 'arm64', arm: 'arm', x64: 'amd64', ia32: '386' }[arch]
  const name =
    'cloudflared-' +
    (platform === 'win32' ? 'windows' : platform) +
    '-' +
    cpu +
    (platform === 'darwin' ? '.tgz' : platform === 'win32' ? '.exe' : '')
  if (!digests[name]) throw Error('此平台请手动安装 cloudflared 并用 --cloudflared 指定路径。')
  return {
    name,
    hash: digests[name],
    url: 'https://github.com/cloudflare/cloudflared/releases/download/' + version + '/' + name
  }
}
export async function verifiedBytes(response, hash, limit = 128 * 1024 * 1024) {
  if (!response.ok || !response.body) throw Error('cloudflared 下载失败 HTTP ' + response.status)
  if (Number(response.headers.get('content-length')) > limit) throw Error('oversized download')
  const chunks = []
  let size = 0
  for await (const data of response.body) {
    size += data.byteLength
    if (size > limit) throw Error('oversized download')
    chunks.push(data)
  }
  const bytes = Buffer.concat(chunks)
  if (createHash('sha256').update(bytes).digest('hex') !== hash)
    throw Error('cloudflared SHA-256 mismatch')
  return bytes
}
const win = process.platform === 'win32'
const binary = 'cloudflared' + (win ? '.exe' : '')
const cache = join(homedir(), '.local', 'share', 'geminipro', 'bin', version)
function check(exe) {
  if (
    spawnSync(exe, ['--version'], {
      timeout: 10000,
      stdio: 'ignore',
      windowsHide: true,
      cwd: homedir()
    }).status !== 0
  )
    throw Error('cloudflared --version 失败，请检查安装。')
  return exe
}
// Do not resolve an executable from the project working directory on Windows.
export function executable(name, explicit) {
  if (explicit) {
    if (!isAbsolute(explicit) || !statSync(explicit, { throwIfNoEntry: false })?.isFile())
      throw Error(name + ' 路径无效，请使用已有的绝对路径。')
    return explicit
  }
  for (const folder of (process.env.PATH || '').split(delimiter)) {
    if (!isAbsolute(folder)) continue
    const path = join(folder, name + (win ? '.exe' : ''))
    try {
      accessSync(path, constants.X_OK)
      if (statSync(path).isFile()) return path
    } catch {}
  }
}
export async function cloudflared({ path, allowInstall = true, forceInstall = false } = {}) {
  const target = join(cache, binary)
  if (!forceInstall) {
    const found = executable('cloudflared', path)
    if (found) return check(found)
    if (existsSync(target)) return check(target)
  }
  if (!allowInstall) throw Error('找不到 cloudflared。请安装或指定 --cloudflared 绝对路径。')
  const { name, url, hash } = asset()
  console.log('Downloading cloudflared ' + version + ' · ' + name)
  let bytes
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) })
    bytes = await verifiedBytes(response, hash)
  } catch (e) {
    throw Error(
      'cloudflared 下载或校验失败（' +
        (e.cause?.code || e.message) +
        '）。请检查 GitHub 连接后重试，或手动安装官方客户端并指定 --cloudflared 绝对路径。',
      { cause: e }
    )
  }
  mkdirSync(cache, { recursive: true, mode: 0o700 })
  const tmp = mkdtempSync(join(cache, 'install-'))
  try {
    let file = join(tmp, binary)
    if (name.endsWith('.tgz')) {
      writeFileSync(join(tmp, name), bytes)
      if (spawnSync('/usr/bin/tar', ['-xzf', name], { cwd: tmp, timeout: 30000 }).status !== 0)
        throw Error('cloudflared 解压失败')
      const found = readdirSync(tmp, { recursive: true, withFileTypes: true }).find(
        (e) => e.isFile() && e.name === binary
      )
      if (!found) throw Error('cloudflared 不在归档中')
      file = join(found.parentPath, binary)
    } else writeFileSync(file, bytes, { mode: 0o700 })
    if (!win) chmodSync(file, 0o700)
    check(file)
    renameSync(file, target)
    return target
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 3 })
  }
}
