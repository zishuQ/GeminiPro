import { lstatSync, realpathSync, statSync } from 'node:fs'
import { basename } from 'node:path'

// Only consider sources captured at startup. A changed link must never add a root.
function stillPointsTo(path, root, link) {
  try {
    return (
      (!link || lstatSync(path).isSymbolicLink()) &&
      realpathSync.native(path) === root &&
      statSync(path).isDirectory()
    )
  } catch {
    return false
  }
}

export function listAuthorized(config, manager, sources) {
  const selected = manager.currentWorkspaceId()
  const workspaces = []
  for (const root of config.allowedRoots) {
    const isDefault = root === config.defaultRoot
    const source = sources.get(root)
    const aliases = (source?.links || [])
      .filter((path) => stillPointsTo(path, root, true))
      .map((path) => basename(path))
      .sort()
    if (!isDefault && !source?.explicit && !aliases.length) continue
    if (!stillPointsTo(root, root, false)) continue
    // Use the upstream registry's IDs so subsequent requests can read by ID directly.
    const workspace = manager.openWorkspace(root, { select: false })
    workspaces.push({
      ...workspace,
      workspace_id: workspace.id,
      name: basename(root),
      aliases,
      is_default: isDefault
    })
  }
  const projectCount = workspaces.filter((w) => !w.is_default).length
  const lines = workspaces.map((w) => {
    const aliases = w.aliases.filter((name) => name !== w.name)
    const extra = aliases.length ? ' aliases=' + JSON.stringify(aliases) : ''
    return (
      (w.is_default ? 'Default' : 'Project') +
      ' ' +
      JSON.stringify(w.name) +
      extra +
      ' workspace_id=' +
      w.id +
      (w.id === selected ? ' (selected)' : '')
    )
  })
  return {
    text: [
      'Authorized projects: ' + projectCount + ' (excluding default workspace)',
      ...lines
    ].join('\n'),
    data: {
      workspaces,
      count: workspaces.length,
      project_count: projectCount,
      selected_workspace_id: selected
    }
  }
}
