import { getDbClient } from '../db/db-client'
import { runMigrations } from '../db/migrate'
import { setIsDbInitializing, setDbInitError, setIsDbLockedByOtherTab } from '../stores/ui-store'

export async function initializeDatabase(): Promise<void> {
  setIsDbInitializing(true)
  setDbInitError(null)
  setIsDbLockedByOtherTab(false)

  try {
    const client = getDbClient()
    await client.waitReady()

    // Run migrations
    await runMigrations()

    setIsDbInitializing(false)
  } catch (err) {
    const client = getDbClient()  // get existing instance (already created above)

    if (client.isLockedByOtherTab) {
      // Show the "other tab" UI — leave isDbInitializing=true so gate stays up
      setIsDbLockedByOtherTab(true)
      return
    }

    // Generic error
    const message = err instanceof Error ? err.message : String(err)
    setDbInitError(message)
    // leave isDbInitializing = true to show error UI
  }
}
