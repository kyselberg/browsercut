/**
 * Unit tests for typed query functions.
 *
 * getDbClient() is mocked so no real SQLite / OPFS I/O occurs.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { DbClient } from '../../../src/db/db-client'

// ---------------------------------------------------------------------------
// Mock db-client module
// ---------------------------------------------------------------------------

const mockExec = vi.fn()
const mockRun = vi.fn()

const mockClient: DbClient = {
  exec: mockExec,
  run: mockRun,
  close: vi.fn().mockResolvedValue(undefined),
  ping: vi.fn().mockResolvedValue('pong' as const),
  isLockedByOtherTab: false,
  waitReady: vi.fn().mockResolvedValue(undefined),
}

vi.mock('../../../src/db/db-client', () => ({
  getDbClient: () => mockClient,
  _resetDbClient: vi.fn(),
}))

// ---------------------------------------------------------------------------
// Import query modules (after mocks)
// ---------------------------------------------------------------------------

import {
  createProject,
  listProjects,
  getProject,
  deleteProject,
} from '../../../src/db/queries/project-queries'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeProjectRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'proj_abc123',
    name: 'My Project',
    created_at: 1700000000000,
    updated_at: 1700000000000,
    resolution_w: 1920,
    resolution_h: 1080,
    fps_num: 30,
    fps_den: 1,
    sample_rate: 48000,
    bg_color: '#000000',
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  // Default: exec returns empty array; run returns 0
  mockExec.mockResolvedValue([])
  mockRun.mockResolvedValue(0)
})

// ---------------------------------------------------------------------------
// createProject
// ---------------------------------------------------------------------------

describe('createProject()', () => {
  it('calls run with INSERT SQL and correct params', async () => {
    const projectRow = makeProjectRow()
    // run is called for INSERT; exec is called to fetch the created row
    mockExec.mockResolvedValue([projectRow])

    await createProject({
      id: 'proj_abc123',
      name: 'My Project',
      resolution_w: 1920,
      resolution_h: 1080,
      fps_num: 30,
      fps_den: 1,
      sample_rate: 48000,
      bg_color: '#000000',
    })

    // First call should be the INSERT
    expect(mockRun).toHaveBeenCalledTimes(1)
    const [sql, params] = mockRun.mock.calls[0] as [string, unknown[]]
    expect(sql).toMatch(/INSERT INTO projects/i)
    expect(params).toContain('proj_abc123')
    expect(params).toContain('My Project')
    expect(params).toContain('#000000')
  })

  it('returns a correctly shaped Project object', async () => {
    const projectRow = makeProjectRow()
    mockExec.mockResolvedValue([projectRow])

    const result = await createProject({
      id: 'proj_abc123',
      name: 'My Project',
      resolution_w: 1920,
      resolution_h: 1080,
      fps_num: 30,
      fps_den: 1,
      sample_rate: 48000,
      bg_color: '#000000',
    })

    expect(result.id).toBe('proj_abc123')
    expect(result.name).toBe('My Project')
    expect(result.resolution_w).toBe(1920)
    expect(result.fps_num).toBe(30)
    expect(result.bg_color).toBe('#000000')
  })
})

// ---------------------------------------------------------------------------
// listProjects
// ---------------------------------------------------------------------------

describe('listProjects()', () => {
  it('calls exec with SELECT SQL for projects', async () => {
    mockExec.mockResolvedValue([])

    await listProjects()

    expect(mockExec).toHaveBeenCalledTimes(1)
    const [sql] = mockExec.mock.calls[0] as [string]
    expect(sql).toMatch(/SELECT.*FROM projects/i)
  })

  it('returns an array of Project objects', async () => {
    const row1 = makeProjectRow({ id: 'p1', name: 'Alpha' })
    const row2 = makeProjectRow({ id: 'p2', name: 'Beta' })
    mockExec.mockResolvedValue([row1, row2])

    const projects = await listProjects()

    expect(projects).toHaveLength(2)
    expect(projects[0].id).toBe('p1')
    expect(projects[0].name).toBe('Alpha')
    expect(projects[1].id).toBe('p2')
    expect(projects[1].name).toBe('Beta')
  })

  it('returns an empty array when no projects exist', async () => {
    mockExec.mockResolvedValue([])

    const projects = await listProjects()

    expect(projects).toEqual([])
  })

  it('returns Project objects with correct numeric types', async () => {
    const row = makeProjectRow({ resolution_w: 3840, resolution_h: 2160, fps_num: 60 })
    mockExec.mockResolvedValue([row])

    const [project] = await listProjects()

    expect(project.resolution_w).toBe(3840)
    expect(project.resolution_h).toBe(2160)
    expect(project.fps_num).toBe(60)
  })
})

// ---------------------------------------------------------------------------
// getProject
// ---------------------------------------------------------------------------

describe('getProject()', () => {
  it('returns null when not found', async () => {
    mockExec.mockResolvedValue([])

    const result = await getProject('nonexistent')

    expect(result).toBeNull()
  })

  it('returns the project when found', async () => {
    const row = makeProjectRow({ id: 'proj_xyz', name: 'Found Project' })
    mockExec.mockResolvedValue([row])

    const result = await getProject('proj_xyz')

    expect(result).not.toBeNull()
    expect(result!.id).toBe('proj_xyz')
    expect(result!.name).toBe('Found Project')
  })

  it('passes the id as a query parameter', async () => {
    mockExec.mockResolvedValue([])

    await getProject('target_id')

    expect(mockExec).toHaveBeenCalledWith(
      expect.stringMatching(/WHERE id = \?/i),
      ['target_id'],
    )
  })
})

// ---------------------------------------------------------------------------
// deleteProject
// ---------------------------------------------------------------------------

describe('deleteProject()', () => {
  it('calls run with DELETE SQL', async () => {
    await deleteProject('proj_to_delete')

    expect(mockRun).toHaveBeenCalledTimes(1)
    const [sql, params] = mockRun.mock.calls[0] as [string, unknown[]]
    expect(sql).toMatch(/DELETE FROM projects WHERE id = \?/i)
    expect(params).toEqual(['proj_to_delete'])
  })
})
