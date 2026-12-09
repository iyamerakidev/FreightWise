import { load } from './storage.js'
import { initialWorkspace } from './workspace.js'

const KEY = 'freightwise-workspace-v2'

export function loadWorkspace() {
  try {
    const raw = localStorage.getItem(KEY)

    if (raw) {
      const parsed = JSON.parse(raw)

      if (
        parsed.schemaVersion === 2 &&
        Array.isArray(parsed.clients) &&
        Array.isArray(parsed.rateTables) &&
        Array.isArray(parsed.history)
      ) {
        return parsed
      }
    }
  } catch {
    // Fall back to initial workspace.
  }

  return initialWorkspace(load())
}

export function saveWorkspace(workspace) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify(workspace)
    )

    return true
  } catch {
    return false
  }
}