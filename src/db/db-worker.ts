/**
 * db-worker.ts
 *
 * Dedicated Web Worker for all SQLite I/O.
 * Exposed to the main thread via Comlink.
 *
 * Initialisation order:
 *  1. Acquire the 'browsercut-db' Web Lock (prevents two tabs from writing).
 *  2. Load wa-sqlite and register the AccessHandlePoolVFS (OPFS-based, no SAB required).
 *  3. Open / create 'browsercut.db'.
 *  4. Expose DbWorkerService via Comlink.expose().
 *  5. Post { type: 'ready' } so the main thread knows we are live.
 */

import { expose } from 'comlink'
import * as SQLite from 'wa-sqlite'
import SQLiteFactory from 'wa-sqlite/dist/wa-sqlite.mjs'
// @ts-ignore — no type declarations for AccessHandlePoolVFS
import { AccessHandlePoolVFS } from 'wa-sqlite/src/examples/AccessHandlePoolVFS.js'
import type { DbWorkerMessage } from '../worker-types/db-types.ts'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DbWorkerService {
  /** Execute a SQL statement with optional parameters. Returns array of row objects. */
  exec(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>
  /** Run a SQL statement (no results). Returns rows affected. */
  run(sql: string, params?: unknown[]): Promise<number>
  /** Close the database and release locks */
  close(): Promise<void>
  /** Check if the worker is ready */
  ping(): Promise<'pong'>
}

// ---------------------------------------------------------------------------
// Post typed messages back to the main thread
// ---------------------------------------------------------------------------

function postMsg(msg: DbWorkerMessage): void {
  self.postMessage(msg)
}

// ---------------------------------------------------------------------------
// Main initialisation
// ---------------------------------------------------------------------------

let sqlite3: SQLiteAPI
let db: number | null = null

async function init(): Promise<void> {
  // 1. Request Web Lock — keeps two tabs from concurrently writing.
  const lockAvailable = await new Promise<boolean>((resolve, reject) => {
    navigator.locks.request(
      'browsercut-db',
      { ifAvailable: true },
      (lock) => {
        if (!lock) {
          resolve(false)
          return Promise.resolve()
        }
        // The lock is held for the lifetime of this promise.
        // We resolve(true) to signal success; the inner promise never resolves
        // so the lock stays held until the worker terminates.
        resolve(true)
        return new Promise<void>(() => {
          // intentionally never resolves; lock held until worker terminates
        })
      },
    ).catch(reject)
  })

  if (!lockAvailable) {
    postMsg({ type: 'lock-failed' })
    throw new Error('browsercut-db lock is held by another tab')
  }

  // 2. Initialise wa-sqlite WASM module.
  const module = await SQLiteFactory()
  sqlite3 = SQLite.Factory(module)

  // 3. Register the AccessHandlePool VFS (OPFS-based, synchronous access handles).
  const vfs = new AccessHandlePoolVFS('/browsercut-db')
  await vfs.isReady
  await sqlite3.vfs_register(vfs, /* makeDefault */ false)

  // 4. Open / create the database.
  db = await sqlite3.open_v2(
    'browsercut.db',
    SQLite.SQLITE_OPEN_CREATE | SQLite.SQLITE_OPEN_READWRITE,
    vfs.name,
  )
}

// ---------------------------------------------------------------------------
// Service implementation
// ---------------------------------------------------------------------------

const service: DbWorkerService = {
  async exec(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]> {
    const rows: Record<string, unknown>[] = []

    if (params && params.length > 0) {
      // Use execWithParams for parameterised queries.
      const result = await sqlite3.execWithParams(
        db!,
        sql,
        params as SQLiteCompatibleType[],
      )
      result.rows.forEach((row: Array<SQLiteCompatibleType | null>) => {
        const obj: Record<string, unknown> = {}
        result.columns.forEach((col: string, i: number) => {
          obj[col] = row[i]
        })
        rows.push(obj)
      })
    } else {
      // No params — use the simpler exec with callback.
      await sqlite3.exec(db!, sql, (row: Array<SQLiteCompatibleType | null>, columns: string[]) => {
        const obj: Record<string, unknown> = {}
        columns.forEach((col: string, i: number) => {
          obj[col] = row[i]
        })
        rows.push(obj)
      })
    }

    return rows
  },

  async run(sql: string, params?: unknown[]): Promise<number> {
    await sqlite3.run(db!, sql, params as SQLiteCompatibleType[] | undefined)
    return sqlite3.changes(db!)
  },

  async close(): Promise<void> {
    if (db !== null) {
      await sqlite3.close(db)
      db = null
    }
    self.close() // terminate this worker
  },

  async ping(): Promise<'pong'> {
    return 'pong'
  },
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

init()
  .then(() => {
    expose(service)
    postMsg({ type: 'ready' })
  })
  .catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err)
    postMsg({ type: 'error', message })
  })
