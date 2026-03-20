/**
 * Unit tests for src/lib/db-init.ts
 *
 * Mocks getDbClient, runMigrations, and ui-store setters.
 * No real Worker or SQLite I/O happens here.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// ---------------------------------------------------------------------------
// Mocks — declared before importing the module under test
// ---------------------------------------------------------------------------

const mockWaitReady = vi.fn()
const mockClient = {
  waitReady: mockWaitReady,
  get isLockedByOtherTab() {
    return _isLockedByOtherTab
  },
  exec: vi.fn(),
  run: vi.fn(),
  close: vi.fn(),
  ping: vi.fn(),
}

let _isLockedByOtherTab = false

vi.mock('../../../src/db/db-client', () => ({
  getDbClient: vi.fn(() => mockClient),
}))

vi.mock('../../../src/db/migrate', () => ({
  runMigrations: vi.fn(),
}))

const mockSetIsDbInitializing = vi.fn()
const mockSetDbInitError = vi.fn()
const mockSetIsDbLockedByOtherTab = vi.fn()

vi.mock('../../../src/stores/ui-store', () => ({
  setIsDbInitializing: (...args: unknown[]) => mockSetIsDbInitializing(...args),
  setDbInitError: (...args: unknown[]) => mockSetDbInitError(...args),
  setIsDbLockedByOtherTab: (...args: unknown[]) => mockSetIsDbLockedByOtherTab(...args),
  // Provide signal reads as stubs (not needed by db-init but may be imported transitively)
  isDbInitializing: vi.fn(() => true),
  dbInitError: vi.fn(() => null),
  isDbLockedByOtherTab: vi.fn(() => false),
}))

// Import after mocks
import { initializeDatabase } from '../../../src/lib/db-init'
import { runMigrations } from '../../../src/db/migrate'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks()
  _isLockedByOtherTab = false
})

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('initializeDatabase()', () => {
  it('sets isDbInitializing to false on successful init', async () => {
    mockWaitReady.mockResolvedValue(undefined)
    vi.mocked(runMigrations).mockResolvedValue(undefined)

    await initializeDatabase()

    expect(mockSetIsDbInitializing).toHaveBeenCalledWith(true)
    expect(mockSetDbInitError).toHaveBeenCalledWith(null)
    expect(mockSetIsDbInitializing).toHaveBeenLastCalledWith(false)
    expect(mockSetIsDbLockedByOtherTab).toHaveBeenCalledWith(false)
    expect(mockSetIsDbLockedByOtherTab).not.toHaveBeenCalledWith(true)
  })

  it('runs migrations on successful init', async () => {
    mockWaitReady.mockResolvedValue(undefined)
    vi.mocked(runMigrations).mockResolvedValue(undefined)

    await initializeDatabase()

    expect(runMigrations).toHaveBeenCalledTimes(1)
  })

  it('sets isDbLockedByOtherTab to true when worker reports lock-failed', async () => {
    _isLockedByOtherTab = true
    // waitReady rejects when lock-failed (see db-client.ts)
    mockWaitReady.mockRejectedValue(new Error('Database is locked by another tab'))

    await initializeDatabase()

    // The lock-failed path: catch block checks isLockedByOtherTab and sets the flag
    expect(mockSetIsDbLockedByOtherTab).toHaveBeenCalledWith(true)
    // setDbInitError must NOT be called — the locked-tab path returns early
    expect(mockSetDbInitError).not.toHaveBeenCalledWith('Database is locked by another tab')
    // isDbInitializing stays true (never set to false)
    const calls = mockSetIsDbInitializing.mock.calls.map(c => c[0])
    expect(calls).not.toContain(false)
  })

  it('sets dbInitError when waitReady rejects and isLockedByOtherTab is false', async () => {
    _isLockedByOtherTab = false
    mockWaitReady.mockRejectedValue(new Error('Database is locked by another tab'))

    await initializeDatabase()

    expect(mockSetDbInitError).toHaveBeenCalledWith('Database is locked by another tab')
    expect(mockSetIsDbLockedByOtherTab).not.toHaveBeenCalledWith(true)
    // isDbInitializing stays true (never set to false)
    const calls = mockSetIsDbInitializing.mock.calls.map(c => c[0])
    expect(calls).not.toContain(false)
  })

  it('sets dbInitError when an error occurs during init', async () => {
    mockWaitReady.mockRejectedValue(new Error('WASM load failed'))

    await initializeDatabase()

    expect(mockSetDbInitError).toHaveBeenCalledWith('WASM load failed')
    // isDbInitializing stays true (never set to false)
    const calls = mockSetIsDbInitializing.mock.calls.map(c => c[0])
    expect(calls).not.toContain(false)
  })

  it('sets dbInitError when runMigrations throws', async () => {
    mockWaitReady.mockResolvedValue(undefined)
    vi.mocked(runMigrations).mockRejectedValue(new Error('Migration failed'))

    await initializeDatabase()

    expect(mockSetDbInitError).toHaveBeenCalledWith('Migration failed')
    const calls = mockSetIsDbInitializing.mock.calls.map(c => c[0])
    expect(calls).not.toContain(false)
  })

  it('handles non-Error thrown values by stringifying them', async () => {
    mockWaitReady.mockRejectedValue('string error')

    await initializeDatabase()

    expect(mockSetDbInitError).toHaveBeenCalledWith('string error')
  })
})
