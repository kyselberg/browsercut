import { getDbClient } from '../db/db-client'
import { runMigrations } from '../db/migrate'
import { setIsDbInitializing, setDbInitError, setIsDbLockedByOtherTab } from '../stores/ui-store'

export async function initializeDatabase(): Promise<void> {
  setIsDbInitializing(true)
  setDbInitError(null)

  try {
    const client = getDbClient()

    // Wait for worker to be ready (handles lock-failed scenario)
    await client.waitReady()

    // Check if we got locked out by another tab
    if (client.isLockedByOtherTab) {
      setIsDbLockedByOtherTab(true)
      return  // leave isDbInitializing = true to show the "other tab" UI
    }

    // Run migrations
    await runMigrations()

    setIsDbInitializing(false)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    setDbInitError(message)
    // leave isDbInitializing = true to show error UI
  }
}
