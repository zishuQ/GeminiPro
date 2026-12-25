import { spawnSync } from 'node:child_process'
import { isAbsolute, join, relative, sep } from 'node:path'
import { statSync } from 'node:fs'

export function contains(parent, child) {
  const rel = relative(parent, child)
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
}

export function checkState(path, created) {
  if (process.platform !== 'win32') {
    if (statSync(path).mode & 0o077)
      throw Error('STATE_DIR must be private. Use a dedicated directory with mode 700.')
    return
  }
  // POSIX mode bits do not represent NTFS permissions. Set a private ACL only
  // on a newly created directory. Never rewrite an existing directory's ACL.
  const powershell = join(
    process.env.SystemRoot,
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe'
  )
  const script = `
    $ErrorActionPreference='Stop'
    $p=$env:GEMINIPRO_ACL_PATH
    $me=[Security.Principal.WindowsIdentity]::GetCurrent().User
    if($env:GEMINIPRO_ACL_NEW -eq '1'){
      $acl=[IO.Directory]::GetAccessControl($p)
      $acl.SetAccessRuleProtection($true,$false)
      $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($me,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
      [IO.Directory]::SetAccessControl($p,$acl)
    }
    $allowed=@($me.Value,'S-1-5-18','S-1-5-32-544')
    foreach($rule in [IO.Directory]::GetAccessControl($p).GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){
      if($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $allowed){exit 2}
    }
  `
  const result = spawnSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true,
    timeout: 15000,
    env: { ...process.env, GEMINIPRO_ACL_PATH: path, GEMINIPRO_ACL_NEW: created ? '1' : '0' }
  })
  if (result.status === 2)
    throw Error('STATE_DIR grants access to other users. Use a new private NTFS directory.')
  if (result.status !== 0) {
    const reason =
      result.error?.code || result.stderr.toString().trim().split('\n')[0] || result.status
    throw Error('Cannot verify private Windows ACL for STATE_DIR. ' + reason)
  }
}

export function desktopCommands(platform = process.platform, wsl = process.env.WSL_DISTRO_NAME) {
  if (platform === 'darwin') return { copy: [['pbcopy']], open: 'open' }
  if (platform === 'win32' || wsl) return { copy: [['clip.exe']], open: 'explorer.exe' }
  return {
    copy: [['wl-copy'], ['xclip', '-selection', 'clipboard'], ['xsel', '--clipboard', '--input']],
    open: 'xdg-open'
  }
}
