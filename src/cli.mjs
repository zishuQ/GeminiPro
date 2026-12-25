#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { configFile, userEnv, parseOrigin } from './config-file.mjs'

const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version
const help = `GeminiPro ${version} · Gemini Web MCP

  geminipro init [https://your-domain]   创建只读配置
  geminipro start                        前台启动（默认）
  geminipro status                       查看当前配置和本地授权
  geminipro code                         在终端显示一次性授权码
  geminipro revoke                       撤销本实例的所有授权
  geminipro --version                    查看版本

配置文件  ${configFile}
文档      https://github.com/zishuQ/GeminiPro`

async function init(address) {
  if (existsSync(configFile)) {
    console.log('保留已有配置，请直接编辑 ' + configFile)
    return
  }
  if (!address && process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    try {
      address = (await rl.question('公网 HTTPS 地址（不含 /mcp）：')).trim()
    } finally {
      rl.close()
    }
  }
  if (!address) throw Error('Usage: geminipro init https://mcp.your-domain.com')
  const origin = parseOrigin(address)
  mkdirSync(dirname(userEnv), { recursive: true, mode: 0o700 })
  writeFileSync(
    userEnv,
    `PUBLIC_ORIGIN=${origin}
PORT=8787
PROJECTS_DIR=~/geminipro-projects
STATE_DIR=~/.local/state/geminipro
ACCESS=read
`,
    { flag: 'wx', mode: 0o600 }
  )
  console.log(
    '已保存只读配置 ' +
      userEnv +
      '\n将 ' +
      origin +
      ' 的全部路径转发至 http://127.0.0.1:8787，然后运行 geminipro start。'
  )
}

async function main() {
  const [command = 'start', ...args] = process.argv.slice(2)
  if (['--version', '-v'].includes(command)) return console.log(version)
  if (['--help', '-h', 'help'].includes(command)) return console.log(help)
  if (command === 'init' && args.length <= 1) return init(args[0])
  if (!['start', 'status', 'code', 'revoke'].includes(command) || args.length) throw Error(help)
  await import('./commands.mjs')
}
main().catch((error) => {
  console.error('GeminiPro:', error.message)
  process.exitCode = 1
})
