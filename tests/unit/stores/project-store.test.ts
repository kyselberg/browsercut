/**
 * Unit tests for project-store.ts
 *
 * The db query modules are mocked so no real SQLite / OPFS I/O occurs.
 * SolidJS stores work fine outside a component tree; createRoot is used
 * where we need to ensure a reactive owner exists for produce-based mutations.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createRoot } from 'solid-js'
import type { Project, Track, Clip, MediaFile } from '../../../src/db/types'

// ---------------------------------------------------------------------------
// Mock db query modules
// ---------------------------------------------------------------------------

const mockGetProject = vi.fn()
const mockListTracks = vi.fn()
const mockListClips = vi.fn()
const mockListMediaFiles = vi.fn()

vi.mock('../../../src/db/queries/project-queries', () => ({
  getProject: (...args: unknown[]) => mockGetProject(...args),
}))

vi.mock('../../../src/db/queries/track-queries', () => ({
  listTracks: (...args: unknown[]) => mockListTracks(...args),
}))

vi.mock('../../../src/db/queries/clip-queries', () => ({
  listClips: (...args: unknown[]) => mockListClips(...args),
}))

vi.mock('../../../src/db/queries/media-queries', () => ({
  listMediaFiles: (...args: unknown[]) => mockListMediaFiles(...args),
}))

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------

import {
  projectStore,
  clearProject,
  addTrack,
  removeTrack,
  patchTrack,
  addClip,
  removeClip,
  patchClip,
  addMediaFile,
  removeMediaFile,
  patchMediaFile,
  loadProject,
} from '../../../src/stores/project-store'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'proj_1',
    name: 'Test Project',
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

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: 'track_1',
    project_id: 'proj_1',
    type: 'video',
    name: 'Video 1',
    order_index: 0,
    muted: false,
    locked: false,
    solo: false,
    volume: 1,
    height_px: 80,
    ...overrides,
  }
}

function makeClip(overrides: Partial<Clip> = {}): Clip {
  return {
    id: 'clip_1',
    track_id: 'track_1',
    media_file_id: 'media_1',
    clip_type: 'video',
    position_us: 0,
    duration_us: 5_000_000,
    source_start_us: 0,
    source_end_us: 5_000_000,
    name: 'Clip 1',
    volume: 1,
    opacity: 1,
    text_props: null,
    ...overrides,
  }
}

function makeMediaFile(overrides: Partial<MediaFile> = {}): MediaFile {
  return {
    id: 'media_1',
    project_id: 'proj_1',
    filename: 'video.mp4',
    opfs_path: '/opfs/video.mp4',
    mime_type: 'video/mp4',
    file_size: 1024,
    duration_us: 30_000_000,
    width: 1920,
    height: 1080,
    fps_num: 30,
    fps_den: 1,
    video_codec: 'avc1',
    audio_codec: 'mp4a',
    sample_rate: 48000,
    channels: 2,
    has_waveform: false,
    has_thumbnails: false,
    probe_json: null,
    imported_at: 1700000000000,
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// Reset store state before each test
// ---------------------------------------------------------------------------

beforeEach(() => {
  clearProject()
  vi.clearAllMocks()
})

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('addTrack', () => {
  it('adds a track to the store', () => {
    createRoot(dispose => {
      const track = makeTrack()
      addTrack(track)
      expect(projectStore.tracks).toHaveLength(1)
      expect(projectStore.tracks[0].id).toBe('track_1')
      dispose()
    })
  })

  it('creates an empty clips array for the new track', () => {
    createRoot(dispose => {
      const track = makeTrack()
      addTrack(track)
      expect(projectStore.clips['track_1']).toEqual([])
      dispose()
    })
  })

  it('appends multiple tracks in order', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1', order_index: 0 }))
      addTrack(makeTrack({ id: 'track_2', order_index: 1 }))
      expect(projectStore.tracks).toHaveLength(2)
      expect(projectStore.tracks[1].id).toBe('track_2')
      dispose()
    })
  })
})

describe('removeTrack', () => {
  it('removes the track from the tracks array', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      addTrack(makeTrack({ id: 'track_2', order_index: 1 }))
      removeTrack('track_1')
      expect(projectStore.tracks).toHaveLength(1)
      expect(projectStore.tracks[0].id).toBe('track_2')
      dispose()
    })
  })

  it('removes the clips entry for the deleted track', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      addClip(makeClip({ id: 'clip_1', track_id: 'track_1' }))
      removeTrack('track_1')
      expect(projectStore.clips['track_1']).toBeUndefined()
      dispose()
    })
  })

  it('does nothing if track does not exist', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      removeTrack('nonexistent')
      expect(projectStore.tracks).toHaveLength(1)
      dispose()
    })
  })
})

describe('addClip', () => {
  it('appends clip to the correct track clips array', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      const clip = makeClip({ id: 'clip_1', track_id: 'track_1' })
      addClip(clip)
      expect(projectStore.clips['track_1']).toHaveLength(1)
      expect(projectStore.clips['track_1'][0].id).toBe('clip_1')
      dispose()
    })
  })

  it('does not affect clips for other tracks', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      addTrack(makeTrack({ id: 'track_2', order_index: 1 }))
      addClip(makeClip({ id: 'clip_1', track_id: 'track_1' }))
      expect(projectStore.clips['track_2']).toHaveLength(0)
      dispose()
    })
  })

  it('creates clips array if track entry is missing', () => {
    createRoot(dispose => {
      // add clip without calling addTrack first (edge case)
      addClip(makeClip({ id: 'clip_1', track_id: 'orphan_track' }))
      expect(projectStore.clips['orphan_track']).toHaveLength(1)
      dispose()
    })
  })
})

describe('removeClip', () => {
  it('removes the clip from its track', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      addClip(makeClip({ id: 'clip_1', track_id: 'track_1' }))
      addClip(makeClip({ id: 'clip_2', track_id: 'track_1' }))
      removeClip('clip_1')
      expect(projectStore.clips['track_1']).toHaveLength(1)
      expect(projectStore.clips['track_1'][0].id).toBe('clip_2')
      dispose()
    })
  })

  it('does nothing if clip does not exist', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      addClip(makeClip({ id: 'clip_1', track_id: 'track_1' }))
      removeClip('nonexistent')
      expect(projectStore.clips['track_1']).toHaveLength(1)
      dispose()
    })
  })
})

describe('patchClip', () => {
  it('updates a field on the clip', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      addClip(makeClip({ id: 'clip_1', track_id: 'track_1', position_us: 0 }))
      patchClip('clip_1', { position_us: 10_000_000 })
      expect(projectStore.clips['track_1'][0].position_us).toBe(10_000_000)
      dispose()
    })
  })

  it('updates only the specified fields', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      addClip(makeClip({ id: 'clip_1', track_id: 'track_1', name: 'Original', volume: 0.5 }))
      patchClip('clip_1', { name: 'Updated' })
      const clip = projectStore.clips['track_1'][0]
      expect(clip.name).toBe('Updated')
      expect(clip.volume).toBe(0.5)
      dispose()
    })
  })

  it('does nothing if clip does not exist', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1' }))
      addClip(makeClip({ id: 'clip_1', track_id: 'track_1', name: 'Original' }))
      patchClip('nonexistent', { name: 'Changed' })
      expect(projectStore.clips['track_1'][0].name).toBe('Original')
      dispose()
    })
  })
})

describe('patchTrack', () => {
  it('updates a field on the track', () => {
    createRoot(dispose => {
      addTrack(makeTrack({ id: 'track_1', name: 'Old Name' }))
      patchTrack('track_1', { name: 'New Name' })
      expect(projectStore.tracks[0].name).toBe('New Name')
      dispose()
    })
  })
})

describe('addMediaFile / removeMediaFile / patchMediaFile', () => {
  it('adds a media file', () => {
    createRoot(dispose => {
      addMediaFile(makeMediaFile({ id: 'media_1' }))
      expect(projectStore.mediaFiles).toHaveLength(1)
      expect(projectStore.mediaFiles[0].id).toBe('media_1')
      dispose()
    })
  })

  it('removes a media file', () => {
    createRoot(dispose => {
      addMediaFile(makeMediaFile({ id: 'media_1' }))
      addMediaFile(makeMediaFile({ id: 'media_2' }))
      removeMediaFile('media_1')
      expect(projectStore.mediaFiles).toHaveLength(1)
      expect(projectStore.mediaFiles[0].id).toBe('media_2')
      dispose()
    })
  })

  it('patches a media file field', () => {
    createRoot(dispose => {
      addMediaFile(makeMediaFile({ id: 'media_1', has_waveform: false }))
      patchMediaFile('media_1', { has_waveform: true })
      expect(projectStore.mediaFiles[0].has_waveform).toBe(true)
      dispose()
    })
  })
})

describe('loadProject', () => {
  it('populates the store with project, tracks, clips, and media files', async () => {
    const project = makeProject({ id: 'proj_1' })
    const tracks = [
      makeTrack({ id: 'track_1', project_id: 'proj_1' }),
      makeTrack({ id: 'track_2', project_id: 'proj_1', type: 'audio', order_index: 1 }),
    ]
    const clipsTrack1 = [makeClip({ id: 'clip_1', track_id: 'track_1' })]
    const clipsTrack2: Clip[] = []
    const mediaFiles = [makeMediaFile({ id: 'media_1', project_id: 'proj_1' })]

    mockGetProject.mockResolvedValue(project)
    mockListTracks.mockResolvedValue(tracks)
    mockListClips.mockImplementation((trackId: string) => {
      if (trackId === 'track_1') return Promise.resolve(clipsTrack1)
      if (trackId === 'track_2') return Promise.resolve(clipsTrack2)
      return Promise.resolve([])
    })
    mockListMediaFiles.mockResolvedValue(mediaFiles)

    await loadProject('proj_1')

    expect(projectStore.project).toEqual(project)
    expect(projectStore.tracks).toHaveLength(2)
    expect(projectStore.clips['track_1']).toHaveLength(1)
    expect(projectStore.clips['track_1'][0].id).toBe('clip_1')
    expect(projectStore.clips['track_2']).toHaveLength(0)
    expect(projectStore.mediaFiles).toHaveLength(1)
    expect(projectStore.mediaFiles[0].id).toBe('media_1')
  })

  it('throws error if project is not found', async () => {
    mockGetProject.mockResolvedValue(null)
    mockListTracks.mockResolvedValue([])
    mockListMediaFiles.mockResolvedValue([])

    await expect(loadProject('proj_42')).rejects.toThrow('Project not found: proj_42')
  })

  it('calls getProject with the given project id', async () => {
    mockGetProject.mockResolvedValue(makeProject({ id: 'proj_42' }))
    mockListTracks.mockResolvedValue([])
    mockListClips.mockResolvedValue([])
    mockListMediaFiles.mockResolvedValue([])

    await loadProject('proj_42')

    expect(mockGetProject).toHaveBeenCalledWith('proj_42')
    expect(mockListTracks).toHaveBeenCalledWith('proj_42')
    expect(mockListMediaFiles).toHaveBeenCalledWith('proj_42')
  })
})

describe('clearProject', () => {
  it('resets all store fields to their initial state', async () => {
    mockGetProject.mockResolvedValue(makeProject())
    mockListTracks.mockResolvedValue([makeTrack()])
    mockListClips.mockResolvedValue([makeClip()])
    mockListMediaFiles.mockResolvedValue([makeMediaFile()])

    await loadProject('proj_1')

    // Verify data is loaded
    expect(projectStore.project).not.toBeNull()
    expect(projectStore.tracks).toHaveLength(1)

    clearProject()

    expect(projectStore.project).toBeNull()
    expect(projectStore.tracks).toHaveLength(0)
    expect(projectStore.clips).toEqual({})
    expect(projectStore.mediaFiles).toHaveLength(0)
  })
})
