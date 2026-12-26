#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { createInterface } from 'node:readline/promises'
import { cliCommand, configFile, parseOrigin } from './config-file.mjs'
import { apply, readProfile, validate, save, wizard, optionNames } from './profile.mjs'

const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version
const help = `GeminiPro ${version} · Gemini Web MCP

  geminipro setup [--no-start]          配置向导，准备所选连接器，默认立即启动
  geminipro install-cloudflared         单独预装 cloudflared，不启动服务、不修改配置
  geminipro init [https://your-domain]   保留兼容的外部 HTTPS 只读配置
  geminipro start [--tunnel MODE]        前台运行，默认复用配置
  geminipro quick                      临时运行 Cloudflare Quick
  geminipro stable --hostname HOST --cloudflare-token-file PATH
  geminipro ngrok --hostname HOST
  geminipro tailscale --hostname HOST
  geminipro settings show | status       查看配置、项目和本地授权
  geminipro settings set --project PATH [--project PATH ...]
  geminipro settings set --remove-project PATH | --clear-projects
  geminipro doctor [--local]             检查本机和公网（别名 connection-test）
  geminipro code | revoke                查看一次性授权码或撤销全部授权
  geminipro autostart install|status|uninstall   管理用户登录自启
  geminipro --version

  --tunnel cloudflare|cloudflare-named|ngrok|tailscale|none
  --root PATH  --access read|edit|full  --port PORT  --hostname HOST / --url URL
  --stable                  等同于 --tunnel cloudflare-named
  --cloudflared PATH  --no-install-cloudflared  --install-cloudflared
  --tunnel-name NAME  --cloudflare-config PATH  --cloudflare-token-file PATH
  --ngrok-config PATH  --ngrok PATH  --tailscale PATH
  setup --yes 跳过向导；start --no-public-check 跳过公网探测

配置文件  ${configFile}
文档      https://github.com/zishuQ/GeminiPro`

async function init(address) {
  if (existsSync(configFile)) return console.log('保留已有配置，请直接编辑 ' + configFile)
  if (!address && process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    try {
      address = (await rl.question('公网 HTTPS 地址（不含 /mcp）：')).trim()
    } finally {
      rl.close()
    }
  }
  const origin = parseOrigin(address)
  save({ PUBLIC_ORIGIN: origin })
  console.log(
    '将 ' + origin + ' 的全部路径转发至 http://127.0.0.1:8787，然后运行 geminipro start。'
  )
}
async function main() {
  const options = Object.fromEntries([
    ...optionNames.map((name) => [name, { type: 'string' }]),
    ...[
      'stable',
      'clear-projects',
      'no-install-cloudflared',
      'install-cloudflared',
      'yes',
      'no-start',
      'local',
      'no-public-check'
    ].map((name) => [name, { type: 'boolean' }])
  ])
  options.url = { type: 'string' }
  options.project = options['remove-project'] = { type: 'string', multiple: true }
  options.help = { type: 'boolean', short: 'h' }
  options.version = { type: 'boolean', short: 'v' }
  const { values: args, positionals } = parseArgs({ allowPositionals: true, options })
  if (args.url !== undefined) {
    if (args.hostname !== undefined) throw Error('请只指定 --url 或 --hostname')
    args.hostname = args.url
  }
  if (args.stable) {
    if (args.tunnel) throw Error('请只指定 --stable 或 --tunnel')
    args.tunnel = 'cloudflare-named'
  }
  if (args.version) return console.log(version)
  if (args.help || positionals[0] === 'help') return console.log(help)
  let [command = 'start', arg] = positionals
  if (positionals.length > 2 || (arg && !['init', 'settings', 'autostart'].includes(command)))
    throw Error(help)
  if (command === 'install-cloudflared') {
    if (Object.keys(args).length)
      throw Error('单独预装请运行 ' + cliCommand + ' install-cloudflared，不带其他参数。')
    const { cloudflared } = await import('./cloudflared.mjs')
    const file = await cloudflared({ forceInstall: true })
    console.log('OK cloudflared · ' + file)
    console.log(
      existsSync(configFile)
        ? '已有配置，启动请运行 ' + cliCommand + ' start'
        : '首次配置请运行 ' + cliCommand + ' setup'
    )
    return
  }
  if (command === 'init') return init(arg)
  if (command === 'settings') {
    if (arg === 'set') {
      const current = readProfile(false)
      const patch = apply(current, args)
      if (!Object.keys(patch).length) throw Error('请指定要保存的参数')
      const next = { ...current, ...patch }
      validate(
        next.TUNNEL === 'none' && !next.PUBLIC_ORIGIN ? { ...next, TUNNEL: 'cloudflare' } : next
      )
      save(patch)
      console.log('重启服务后生效。改变授权范围需要在 Gemini 重新关联。')
      return
    }
    if (arg && arg !== 'show') throw Error(help)
    command = 'status'
  }
  if (command === 'autostart') return (await import('./autostart.mjs')).autostart(arg || 'status')
  if (
    command === 'start' &&
    process.stdin.isTTY &&
    process.stdout.isTTY &&
    !existsSync(configFile) &&
    !Object.keys(args).length &&
    !Object.keys(process.env).some(
      (key) => key.startsWith('GEMINIPRO_') && key !== 'GEMINIPRO_CONFIG_FILE'
    )
  )
    command = 'setup'
  if (command === 'setup') {
    const saved = await wizard(readProfile(false), args)
    if (!saved) {
      // No server or keyboard shortcuts will take over the terminal on cancellation.
      process.stdin.unref?.()
      return
    }
    console.log(
      (args['no-start'] ? '尚未启动。启动命令' : '下次启动') + '  ' + cliCommand + ' start'
    )
    console.log('启动后在另一个终端检查  ' + cliCommand + ' doctor')
    if (saved.TUNNEL === 'cloudflare')
      console.log('Quick 地址可能随重启变化。请使用本次启动显示的 Server URL。')
    if (args['no-start']) {
      if (saved.TUNNEL.startsWith('cloudflare') && saved.AUTO_INSTALL === 'true') {
        const { tunnelBinary } = await import('./tunnel.mjs')
        console.log('OK cloudflared · ' + (await tunnelBinary(saved, true)))
      }
      return
    }
    command = 'start'
  } else if (['stable', 'ngrok', 'tailscale', 'quick'].includes(command)) {
    args.tunnel = command
    command = 'start'
  }
  if (command === 'connection-test') command = 'doctor'
  if (!['start', 'doctor', 'status', 'code', 'revoke'].includes(command)) throw Error(help)
  const p = readProfile()
  if (!p.PUBLIC_ORIGIN && p.TUNNEL === 'none' && !args.tunnel && !args.hostname)
    throw Error('请先运行 geminipro setup')
  const patch = apply(p, args)
  validate({ ...p, ...patch })
  for (const [key, value] of Object.entries(patch)) process.env['GEMINIPRO_' + key] = value
  const { execute } = await import('./commands.mjs')
  await execute(command, args)
}
main().catch((e) => {
  console.error('GeminiPro:', e.message)
  process.exitCode = 1
})
