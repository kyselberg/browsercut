import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock db queries
vi.mock('../../../src/db/queries/track-queries', () => ({
  createTrack: vi.fn(),
  deleteTrack: vi.fn(),
  restoreTrack: vi.fn(),
}))

// Mock store functions
vi.mock('../../../src/stores/project-store', () => ({
  addTrack: vi.fn(),
  removeTrack: vi.fn(),
  projectStore: {
    tracks: [] as import('../../../src/db/types').Track[],
  },
}))

// Mock generateId to return predictable IDs
vi.mock('../../../src/lib/id', () => ({
  generateId: vi.fn(() => 'test-id-123'),
}))

import { createTrack as dbCreateTrack, deleteTrack as dbDeleteTrack, restoreTrack as dbRestoreTrack } from '../../../src/db/queries/track-queries'
import { addTrack, removeTrack, projectStore } from '../../../src/stores/project-store'
import { AddTrackCommand, DeleteTrackCommand } from '../../../src/commands/track-commands'
import type { Track } from '../../../src/db/types'

const mockTrack: Track = {
  id: 'test-id-123',
  project_id: 'proj-1',
  type: 'video',
  name: 'Video 1',
  order_index: 0,
  muted: false,
  locked: false,
  solo: false,
  volume: 1.0,
  height_px: 80,
}

describe('AddTrackCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(dbCreateTrack).mockResolvedValue(mockTrack)
    vi.mocked(dbDeleteTrack).mockResolvedValue(undefined)
  })

  it('has the correct description for video track', () => {
    const cmd = new AddTrackCommand('proj-1', 'video', 'Video 1')
    expect(cmd.description).toBe('Add video track')
  })

  it('has the correct description for audio track', () => {
    const cmd = new AddTrackCommand('proj-1', 'audio', 'Audio 1')
    expect(cmd.description).toBe('Add audio track')
  })

  it('execute calls createTrack with correct args', async () => {
    const cmd = new AddTrackCommand('proj-1', 'video', 'Video 1')
    await cmd.execute()

    expect(dbCreateTrack).toHaveBeenCalledOnce()
    expect(dbCreateTrack).toHaveBeenCalledWith({
      id: 'test-id-123',
      project_id: 'proj-1',
      type: 'video',
      name: 'Video 1',
      muted: false,
      locked: false,
      solo: false,
      volume: 1.0,
      height_px: 80,
    })
  })

  it('execute calls addTrack with the returned track', async () => {
    const cmd = new AddTrackCommand('proj-1', 'video', 'Video 1')
    await cmd.execute()

    expect(addTrack).toHaveBeenCalledOnce()
    expect(addTrack).toHaveBeenCalledWith(mockTrack)
  })

  it('undo calls deleteTrack with the trackId', async () => {
    const cmd = new AddTrackCommand('proj-1', 'video', 'Video 1')
    await cmd.execute()
    await cmd.undo()

    expect(dbDeleteTrack).toHaveBeenCalledOnce()
    expect(dbDeleteTrack).toHaveBeenCalledWith('test-id-123')
  })

  it('undo calls removeTrack with the trackId', async () => {
    const cmd = new AddTrackCommand('proj-1', 'video', 'Video 1')
    await cmd.execute()
    await cmd.undo()

    expect(removeTrack).toHaveBeenCalledOnce()
    expect(removeTrack).toHaveBeenCalledWith('test-id-123')
  })

  it('undo without execute still uses the trackId from construction', async () => {
    const cmd = new AddTrackCommand('proj-1', 'audio', 'Audio 1')
    // undo without execute — should still call with the generated id
    await cmd.undo()

    expect(dbDeleteTrack).toHaveBeenCalledWith('test-id-123')
    expect(removeTrack).toHaveBeenCalledWith('test-id-123')
  })
})

describe('DeleteTrackCommand', () => {
  const existingTrack: Track = {
    id: 'track-abc',
    project_id: 'proj-1',
    type: 'audio',
    name: 'Audio 1',
    order_index: 1,
    muted: false,
    locked: false,
    solo: false,
    volume: 0.8,
    height_px: 60,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(dbDeleteTrack).mockResolvedValue(undefined)
    vi.mocked(dbCreateTrack).mockResolvedValue(existingTrack)
    vi.mocked(dbRestoreTrack).mockResolvedValue(undefined)
    // Set up projectStore.tracks with the track to delete
    ;(projectStore as { tracks: Track[] }).tracks = [existingTrack]
  })

  it('has the correct description', () => {
    const cmd = new DeleteTrackCommand('track-abc')
    expect(cmd.description).toBe('Delete track')
  })

  it('execute captures before state', async () => {
    const cmd = new DeleteTrackCommand('track-abc')
    await cmd.execute()

    // After execute, undo should be able to recreate
    await cmd.undo()
    expect(dbRestoreTrack).toHaveBeenCalledWith(existingTrack)
  })

  it('execute calls deleteTrack with the trackId', async () => {
    const cmd = new DeleteTrackCommand('track-abc')
    await cmd.execute()

    expect(dbDeleteTrack).toHaveBeenCalledOnce()
    expect(dbDeleteTrack).toHaveBeenCalledWith('track-abc')
  })

  it('execute calls removeTrack with the trackId', async () => {
    const cmd = new DeleteTrackCommand('track-abc')
    await cmd.execute()

    expect(removeTrack).toHaveBeenCalledOnce()
    expect(removeTrack).toHaveBeenCalledWith('track-abc')
  })

  it('undo calls restoreTrack with the captured track data', async () => {
    const cmd = new DeleteTrackCommand('track-abc')
    await cmd.execute()
    await cmd.undo()

    expect(dbRestoreTrack).toHaveBeenCalledOnce()
    expect(dbRestoreTrack).toHaveBeenCalledWith(existingTrack)
  })

  it('undo calls addTrack with the captured track data', async () => {
    const cmd = new DeleteTrackCommand('track-abc')
    await cmd.execute()
    await cmd.undo()

    expect(addTrack).toHaveBeenCalledOnce()
    expect(addTrack).toHaveBeenCalledWith(existingTrack)
  })

  it('undo does nothing if execute was never called', async () => {
    const cmd = new DeleteTrackCommand('track-abc')
    // No execute — deletedTrack is null
    await cmd.undo()

    expect(dbRestoreTrack).not.toHaveBeenCalled()
    expect(addTrack).not.toHaveBeenCalled()
  })

  it('execute handles track not found in store gracefully', async () => {
    ;(projectStore as { tracks: Track[] }).tracks = []
    const cmd = new DeleteTrackCommand('nonexistent-track')
    await cmd.execute()

    // deleteTrack should still be called
    expect(dbDeleteTrack).toHaveBeenCalledWith('nonexistent-track')
    expect(removeTrack).toHaveBeenCalledWith('nonexistent-track')

    // undo should do nothing since track was not found
    await cmd.undo()
    expect(dbRestoreTrack).not.toHaveBeenCalled()
    expect(addTrack).not.toHaveBeenCalled()
  })
})
