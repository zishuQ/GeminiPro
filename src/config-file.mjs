import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const repoEnv = fileURLToPath(new URL('../.env', import.meta.url))
export const userEnv = join(homedir(), '.config', 'geminipro', 'config.env')
// Only the source checkout's own .env is eligible. Never load from the caller's cwd.
const override = process.env.GEMINIPRO_CONFIG_FILE
if (override && !isAbsolute(override))
  throw Error('GEMINIPRO_CONFIG_FILE requires an absolute path')
export const configFile = override || (existsSync(repoEnv) ? repoEnv : userEnv)
const source = existsSync(new URL('../scripts/build.mjs', import.meta.url))
export const codeCommand = source ? 'npm run code --' : 'geminipro code'
export const cliCommand = source ? 'node src/cli.mjs' : 'geminipro'

export function parseOrigin(input) {
  if (!input || !URL.canParse(input))
    throw Error('请运行 geminipro setup 选择隧道或填写公网 HTTPS 域名。')
  const site = new URL(input)
  if (
    site.protocol !== 'https:' ||
    site.hostname === 'mcp.example.com' ||
    ![site.origin, site.origin + '/'].includes(input)
  ) {
    throw Error(
      '请使用自己的 HTTPS 地址，例如 https://mcp.your-domain.com，不带 /mcp、用户名或查询参数。'
    )
  }
  return site.origin
}
