/**
 * Smoke tests for db-client.ts
 *
 * These tests verify the module can be imported and that getDbClient() creates
 * a Worker and returns a client object with all expected methods.
 *
 * No real SQLite / OPFS I/O happens here — Worker and Comlink are both mocked.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// ---------------------------------------------------------------------------
// Mocks — must be set up before importing the module under test
// ---------------------------------------------------------------------------

// Mock Comlink — return a thin proxy that delegates back to the mock remote.
const mockRemote = {
  exec: vi.fn().mockResolvedValue([]),
  run: vi.fn().mockResolvedValue(0),
  close: vi.fn().mockResolvedValue(undefined),
  ping: vi.fn().mockResolvedValue('pong' as const),
}

vi.mock('comlink', () => ({
  wrap: vi.fn(() => mockRemote),
  expose: vi.fn(),
}))

// ---------------------------------------------------------------------------
// Mock Worker — we capture the message listener so tests can fire messages.
// ---------------------------------------------------------------------------

type MessageHandler = (evt: { data: { type: string; message?: string } }) => void

let capturedMessageListener: MessageHandler | null = null

class MockWorker {
  constructor(_url: URL, _opts?: WorkerOptions) {}
  addEventListener(event: string, handler: MessageHandler) {
    if (event === 'message') {
      capturedMessageListener = handler
    }
  }
  terminate() {}
}

// Install the mock globally before importing db-client.
Object.defineProperty(globalThis, 'Worker', {
  value: MockWorker,
  writable: true,
  configurable: true,
})

// ---------------------------------------------------------------------------
// Now import the module under test (after mocks are in place).
// ---------------------------------------------------------------------------

import { getDbClient, _resetDbClient } from '../../../src/db/db-client'
import { wrap } from 'comlink'

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

function fireWorkerMessage(type: string, message?: string) {
  capturedMessageListener?.({ data: { type, message } })
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

beforeEach(() => {
  _resetDbClient()
  capturedMessageListener = null
  vi.clearAllMocks()
})

afterEach(() => {
  _resetDbClient()
})

describe('getDbClient()', () => {
  it('returns a client object', () => {
    const client = getDbClient()
    expect(client).toBeDefined()
  })

  it('creates a Worker on first call', () => {
    getDbClient()
    // Worker constructor was called (MockWorker above registered a listener)
    expect(capturedMessageListener).not.toBeNull()
  })

  it('calls Comlink.wrap with the worker', () => {
    getDbClient()
    expect(wrap).toHaveBeenCalledTimes(1)
  })

  it('returns the same instance on repeated calls (singleton)', () => {
    const a = getDbClient()
    const b = getDbClient()
    expect(a).toBe(b)
  })

  it('exposes exec method', () => {
    const client = getDbClient()
    expect(typeof client.exec).toBe('function')
  })

  it('exposes run method', () => {
    const client = getDbClient()
    expect(typeof client.run).toBe('function')
  })

  it('exposes close method', () => {
    const client = getDbClient()
    expect(typeof client.close).toBe('function')
  })

  it('exposes ping method', () => {
    const client = getDbClient()
    expect(typeof client.ping).toBe('function')
  })

  it('exposes waitReady method', () => {
    const client = getDbClient()
    expect(typeof client.waitReady).toBe('function')
  })

  it('exposes isLockedByOtherTab property (initially false)', () => {
    const client = getDbClient()
    expect(client.isLockedByOtherTab).toBe(false)
  })
})

describe('waitReady()', () => {
  it('resolves when worker posts { type: "ready" }', async () => {
    const client = getDbClient()
    const p = client.waitReady()
    fireWorkerMessage('ready')
    await expect(p).resolves.toBeUndefined()
  })

  it('rejects when worker posts { type: "error" }', async () => {
    const client = getDbClient()
    const p = client.waitReady()
    fireWorkerMessage('error', 'WASM load failed')
    await expect(p).rejects.toThrow('WASM load failed')
  })

  it('rejects and sets isLockedByOtherTab when worker posts { type: "lock-failed" }', async () => {
    const client = getDbClient()
    const p = client.waitReady()
    fireWorkerMessage('lock-failed')
    await expect(p).rejects.toThrow('locked by another tab')
    expect(client.isLockedByOtherTab).toBe(true)
  })
})

describe('RPC delegation', () => {
  it('exec delegates to remote', async () => {
    const client = getDbClient()
    fireWorkerMessage('ready')
    await client.waitReady()

    mockRemote.exec.mockResolvedValueOnce([{ id: 1 }])
    const rows = await client.exec('SELECT 1')
    expect(mockRemote.exec).toHaveBeenCalledWith('SELECT 1', undefined)
    expect(rows).toEqual([{ id: 1 }])
  })

  it('run delegates to remote', async () => {
    const client = getDbClient()
    fireWorkerMessage('ready')
    await client.waitReady()

    mockRemote.run.mockResolvedValueOnce(3)
    const affected = await client.run('DELETE FROM foo WHERE id = ?', [42])
    expect(mockRemote.run).toHaveBeenCalledWith('DELETE FROM foo WHERE id = ?', [42])
    expect(affected).toBe(3)
  })

  it('ping delegates to remote', async () => {
    const client = getDbClient()
    fireWorkerMessage('ready')
    await client.waitReady()

    const result = await client.ping()
    expect(result).toBe('pong')
  })

  it('close delegates to remote', async () => {
    const client = getDbClient()
    fireWorkerMessage('ready')
    await client.waitReady()

    await client.close()
    expect(mockRemote.close).toHaveBeenCalled()
  })
})
