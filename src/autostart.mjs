import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  unlinkSync,
  symlinkSync,
  readlinkSync,
  lstatSync
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { configFile } from './config-file.mjs'
import { readProfile, validate } from './profile.mjs'

const marker = 'GeminiPro managed login entry'
const label = 'io.github.zishuQ.GeminiPro'
const cli = fileURLToPath(new URL('cli.mjs', import.meta.url))
const xml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const unitQuote = (s) => JSON.stringify(s.replaceAll('%', '%%').replaceAll('$', '$$'))

// A user login entry only. Never start or stop a running instance during installation.
export function loginPlan(os, home, appData, configHome) {
  if (os === 'win32') {
    if (!appData) throw Error('APPDATA 不可用')
    return {
      path: join(
        appData,
        'Microsoft',
        'Windows',
        'Start Menu',
        'Programs',
        'Startup',
        'GeminiPro.lnk'
      )
    }
  }
  if (os === 'darwin')
    return {
      path: join(home, 'Library', 'LaunchAgents', label + '.plist'),
      body:
        '<?xml version="1.0" encoding="UTF-8"?>\n<!-- ' +
        marker +
        ' -->\n<plist version="1.0"><dict><key>Label</key><string>' +
        label +
        '</string><key>ProgramArguments</key><array>' +
        [process.execPath, cli, 'start'].map((a) => '<string>' + xml(a) + '</string>').join('') +
        '</array><key>RunAtLoad</key><true/></dict></plist>\n'
    }
  if (os !== 'linux') throw Error('Unsupported system')
  const base = join(configHome || join(home, '.config'), 'systemd', 'user')
  return {
    path: join(base, 'geminipro.service'),
    link: join(base, 'default.target.wants', 'geminipro.service'),
    body: [
      '# ' + marker,
      '[Unit]',
      'Description=GeminiPro user service',
      'After=network.target',
      '',
      '[Service]',
      'ExecStart=' + unitQuote(process.execPath) + ' ' + unitQuote(cli) + ' start',
      'Restart=on-failure',
      'RestartSec=30',
      'RestartPreventExitStatus=1',
      '',
      '[Install]',
      'WantedBy=default.target',
      ''
    ].join('\n')
  }
}

function shortcut(path, action) {
  const script = String.raw`
    $ErrorActionPreference='Stop'
    $link=(New-Object -ComObject WScript.Shell).CreateShortcut($env:GP_LINK)
    if($env:GP_ACTION -eq 'install'){
      $link.TargetPath=$env:GP_NODE
      $link.Arguments='"'+$env:GP_CLI+'" start'
      $link.Description=$env:GP_MARKER
      $link.WorkingDirectory=$env:USERPROFILE
      $link.WindowStyle=7
      $link.Save()
    }elseif($link.Description -ne $env:GP_MARKER){exit 2}
  `
  const result = spawnSync(
    join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-Command', script],
    {
      env: {
        ...process.env,
        GP_LINK: path,
        GP_ACTION: action,
        GP_NODE: process.execPath,
        GP_CLI: cli,
        GP_MARKER: marker
      },
      timeout: 20000,
      windowsHide: true
    }
  )
  if (result.status !== 0) throw Error('无法验证或创建 GeminiPro 快捷方式，请检查路径及已有文件。')
}
export function manageEntry(plan, action) {
  const { path, link, body } = plan
  if (!['install', 'status', 'uninstall'].includes(action))
    throw Error('autostart install | status | uninstall')
  const existing = lstatSync(path, { throwIfNoEntry: false })
  const hasLink = link && lstatSync(link, { throwIfNoEntry: false })
  if (hasLink && (!hasLink.isSymbolicLink() || resolve(dirname(link), readlinkSync(link)) !== path))
    throw Error('已有其他自启链接，不会覆盖')
  if (existing) {
    if (!existing.isFile()) throw Error('自启文件类型不匹配')
    if (!body) shortcut(path, 'check')
    else if (!readFileSync(path, 'utf8').includes(marker)) throw Error('已有其他自启文件，不会覆盖')
  }
  if (action === 'install') {
    if (existing || hasLink) throw Error('已存在，请先运行 geminipro autostart uninstall')
    mkdirSync(dirname(path), { recursive: true })
    if (body) writeFileSync(path, body, { flag: 'wx', mode: 0o600 })
    else shortcut(path, 'install')
    if (link) {
      try {
        mkdirSync(dirname(link), { recursive: true })
        symlinkSync(path, link)
      } catch (e) {
        unlinkSync(path)
        throw e
      }
    }
  } else if (action === 'uninstall') {
    if (hasLink) unlinkSync(link)
    if (existing) unlinkSync(path)
  }
  console.log(
    'GeminiPro autostart:',
    existsSync(path) && (!link || existsSync(link)) ? 'enabled' : 'disabled',
    path
  )
}
export function autostart(action) {
  if (action === 'install') {
    if (process.env.GEMINIPRO_CONFIG_FILE) throw Error('登录自启请使用默认配置文件')
    if (!existsSync(configFile)) throw Error('请先保存固定域名配置。')
    const p = validate(readProfile(false))
    if (
      p.TUNNEL === 'cloudflare' ||
      new URL(p.PUBLIC_ORIGIN).hostname.endsWith('.trycloudflare.com')
    )
      throw Error('临时隧道无法持久关联，请先设置固定 HTTPS 地址。')
    console.log('Access:', p.ACCESS, '· Tunnel:', p.TUNNEL, '· Workspace:', p.PROJECTS_DIR)
  }
  manageEntry(
    loginPlan(process.platform, homedir(), process.env.APPDATA, process.env.XDG_CONFIG_HOME),
    action
  )
  if (action !== 'status')
    console.log('下次登录生效，不影响正在运行的实例。Linux / WSL 需要 systemd 用户会话。')
}
