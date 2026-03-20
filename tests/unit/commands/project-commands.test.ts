import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock db queries
vi.mock('../../../src/db/queries/project-queries', () => ({
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
}))

// Mock opfs
vi.mock('../../../src/storage/opfs', () => ({
  deleteDirectory: vi.fn(),
}))

// Mock store
vi.mock('../../../src/stores/project-store', () => ({
  clearProject: vi.fn(),
  patchProject: vi.fn(),
  projectStore: {
    project: null as import('../../../src/db/types').Project | null,
  },
}))

// Mock ui-store
vi.mock('../../../src/stores/ui-store', () => ({
  setCurrentProjectId: vi.fn(),
  setCurrentView: vi.fn(),
}))

// Mock generateId
vi.mock('../../../src/lib/id', () => ({
  generateId: vi.fn(() => 'generated-id'),
}))

import { deleteProject as dbDeleteProject } from '../../../src/db/queries/project-queries'
import { deleteDirectory } from '../../../src/storage/opfs'
import { clearProject } from '../../../src/stores/project-store'
import { setCurrentProjectId, setCurrentView } from '../../../src/stores/ui-store'
import { DeleteProjectCommand } from '../../../src/commands/project-commands'

describe('DeleteProjectCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(dbDeleteProject).mockResolvedValue(undefined)
    vi.mocked(deleteDirectory).mockResolvedValue(undefined)
  })

  it('has the correct description', () => {
    const cmd = new DeleteProjectCommand('proj-1')
    expect(cmd.description).toBe('Delete project')
  })

  it('execute calls deleteProject with the projectId', async () => {
    const cmd = new DeleteProjectCommand('proj-1')
    await cmd.execute()

    expect(dbDeleteProject).toHaveBeenCalledOnce()
    expect(dbDeleteProject).toHaveBeenCalledWith('proj-1')
  })

  it('execute calls deleteDirectory with the project OPFS path', async () => {
    const cmd = new DeleteProjectCommand('proj-1')
    await cmd.execute()

    expect(deleteDirectory).toHaveBeenCalledOnce()
    expect(deleteDirectory).toHaveBeenCalledWith('projects/proj-1')
  })

  it('execute calls clearProject', async () => {
    const cmd = new DeleteProjectCommand('proj-1')
    await cmd.execute()

    expect(clearProject).toHaveBeenCalledOnce()
  })

  it('execute calls setCurrentProjectId with null', async () => {
    const cmd = new DeleteProjectCommand('proj-1')
    await cmd.execute()

    expect(setCurrentProjectId).toHaveBeenCalledOnce()
    expect(setCurrentProjectId).toHaveBeenCalledWith(null)
  })

  it('execute calls setCurrentView with "projects"', async () => {
    const cmd = new DeleteProjectCommand('proj-1')
    await cmd.execute()

    expect(setCurrentView).toHaveBeenCalledOnce()
    expect(setCurrentView).toHaveBeenCalledWith('projects')
  })

  it('undo throws an error', async () => {
    const cmd = new DeleteProjectCommand('proj-1')
    await expect(cmd.undo()).rejects.toThrow('DeleteProjectCommand: undo is not supported')
  })
})
