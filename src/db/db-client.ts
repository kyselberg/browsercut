/**
 * db-client.ts
 *
 * Main-thread singleton that owns the db-worker and wraps it with Comlink
 * for type-safe RPC.
 *
 * Usage:
 *   import { getDbClient } from './db-client'
 *   const db = getDbClient()
 *   await db.waitReady()
 *   const rows = await db.query('SELECT * FROM projects')
 */

import { wrap, type Remote } from 'comlink'
import type { DbWorkerMessage } from '../worker-types/db-types.ts'

// ---------------------------------------------------------------------------
// Public interface
// ---------------------------------------------------------------------------

export interface DbClient {
  /** Execute SQL, returns rows as objects */
  exec(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>
  /** Run SQL (no results) */
  run(sql: string, params?: unknown[]): Promise<number>
  /** Close the database */
  close(): Promise<void>
  /** Check if worker is alive */
  ping(): Promise<'pong'>
  /** Whether the DB is locked by another tab */
  readonly isLockedByOtherTab: boolean
  /** Wait for the worker to be ready (resolves after 'ready' message) */
  waitReady(): Promise<void>
}

// ---------------------------------------------------------------------------
// Internal service shape mirroring what db-worker exposes via Comlink
// ---------------------------------------------------------------------------

interface DbWorkerService {
  exec(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>
  run(sql: string, params?: unknown[]): Promise<number>
  close(): Promise<void>
  ping(): Promise<'pong'>
}

// ---------------------------------------------------------------------------
// Singleton state
// ---------------------------------------------------------------------------

let instance: DbClient | null = null

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/**
 * Get the singleton DB client. Initializes lazily on first call.
 * @throws If the Worker cannot be created
 */
export function getDbClient(): DbClient {
  if (instance) return instance

  // Create the worker.
  const worker = new Worker(new URL('./db-worker.ts', import.meta.url), {
    type: 'module',
  })

  // Wrap with Comlink for RPC.
  const remote: Remote<DbWorkerService> = wrap<DbWorkerService>(worker)

  // Ready promise — resolves when the worker posts { type: 'ready' }.
  let resolveReady!: () => void
  let rejectReady!: (err: Error) => void
  const readyPromise = new Promise<void>((res, rej) => {
    resolveReady = res
    rejectReady = rej
  })

  // Guard against settling the promise more than once.
  let settled = false
  const safeResolve = () => {
    if (!settled) {
      settled = true
      resolveReady()
    }
  }
  const safeReject = (err: Error) => {
    if (!settled) {
      settled = true
      rejectReady(err)
    }
  }

  let _isLockedByOtherTab = false

  // Listen for lifecycle messages from the worker.
  worker.addEventListener('message', (evt: MessageEvent<DbWorkerMessage>) => {
    const msg = evt.data
    switch (msg.type) {
      case 'ready':
        safeResolve()
        break
      case 'lock-failed':
        _isLockedByOtherTab = true
        safeReject(new Error('Database is locked by another tab'))
        break
      case 'error':
        safeReject(new Error(msg.message))
        break
    }
  })

  const client: DbClient = {
    async exec(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]> {
      await instance!.waitReady()
      return remote.exec(sql, params)
    },
    async run(sql: string, params?: unknown[]): Promise<number> {
      await instance!.waitReady()
      return remote.run(sql, params)
    },
    async close(): Promise<void> {
      await instance!.waitReady()
      try {
        await remote.close()
      } finally {
        worker.terminate()
        instance = null
      }
    },
    async ping(): Promise<'pong'> {
      await instance!.waitReady()
      return remote.ping()
    },

    get isLockedByOtherTab() {
      return _isLockedByOtherTab
    },

    waitReady: () => readyPromise,
  }

  instance = client
  return client
}

/** Reset the singleton — used in tests. */
export function _resetDbClient(): void {
  instance = null
}
