import { createStore, produce } from 'solid-js/store'
import type { Project, Track, Clip, MediaFile } from '../db/types'
import { getProject } from '../db/queries/project-queries'
import { listTracks } from '../db/queries/track-queries'
import { listClips } from '../db/queries/clip-queries'
import { listMediaFiles } from '../db/queries/media-queries'

export interface ProjectSnapshot {
  project: Project | null
  tracks: Track[]
  clips: Record<string, Clip[]>  // keyed by track_id
  mediaFiles: MediaFile[]
}

// The store — don't export the setter directly, expose patch functions instead
const [projectStore, setProjectStore] = createStore<ProjectSnapshot>({
  project: null,
  tracks: [],
  clips: {},
  mediaFiles: [],
})

// Export the store as read-only
export { projectStore }

/**
 * Load a project from SQLite into the store.
 * Fetches project, tracks, all clips, and media files.
 * Throws if project not found or data loading fails.
 * Partial state is not set on failure.
 */
export async function loadProject(projectId: string): Promise<void> {
  try {
    const [project, tracks, mediaFiles] = await Promise.all([
      getProject(projectId),
      listTracks(projectId),
      listMediaFiles(projectId),
    ])

    // Null check for project
    if (!project) {
      throw new Error(`Project not found: ${projectId}`)
    }

    // Fetch clips for each track in parallel
    const clipArrays = await Promise.all(tracks.map(t => listClips(t.id)))
    const clips: Record<string, Clip[]> = {}
    tracks.forEach((track, i) => {
      clips[track.id] = clipArrays[i]
    })

    setProjectStore({ project, tracks, clips, mediaFiles })
  } catch (err) {
    // Don't partially update the store — rethrow for caller to handle
    throw err
  }
}

/**
 * Clear the current project from the store (e.g., when going back to project list).
 */
export function clearProject(): void {
  setProjectStore({ project: null, tracks: [], clips: {}, mediaFiles: [] })
}

// ---------------------------------------------------------------------------
// Patch functions — called by Commands to update the store after SQLite writes
// ---------------------------------------------------------------------------

export function patchProject(updates: Partial<Project>): void {
  setProjectStore(produce(s => { Object.assign(s.project!, updates) }))
}

export function addTrack(track: Track): void {
  setProjectStore(produce(s => {
    s.tracks.push(track)
    s.clips[track.id] = []
  }))
}

export function removeTrack(trackId: string): void {
  setProjectStore(produce(s => {
    s.tracks = s.tracks.filter(t => t.id !== trackId)
    delete s.clips[trackId]
  }))
}

export function patchTrack(trackId: string, updates: Partial<Track>): void {
  setProjectStore(produce(s => {
    const idx = s.tracks.findIndex(t => t.id === trackId)
    if (idx !== -1) Object.assign(s.tracks[idx], updates)
  }))
}

export function addClip(clip: Clip): void {
  setProjectStore(produce(s => {
    if (!s.clips[clip.track_id]) s.clips[clip.track_id] = []
    s.clips[clip.track_id].push(clip)
  }))
}

export function removeClip(clipId: string): void {
  setProjectStore(produce(s => {
    for (const trackId of Object.keys(s.clips)) {
      const idx = s.clips[trackId].findIndex(c => c.id === clipId)
      if (idx !== -1) {
        s.clips[trackId].splice(idx, 1)
        break
      }
    }
  }))
}

export function patchClip(clipId: string, updates: Partial<Clip>): void {
  setProjectStore(produce(s => {
    for (const trackId of Object.keys(s.clips)) {
      const idx = s.clips[trackId].findIndex(c => c.id === clipId)
      if (idx !== -1) {
        Object.assign(s.clips[trackId][idx], updates)
        break
      }
    }
  }))
}

export function addMediaFile(mediaFile: MediaFile): void {
  setProjectStore(produce(s => {
    s.mediaFiles.push(mediaFile)
  }))
}

export function removeMediaFile(mediaFileId: string): void {
  setProjectStore(produce(s => {
    s.mediaFiles = s.mediaFiles.filter(m => m.id !== mediaFileId)
  }))
}

export function patchMediaFile(mediaFileId: string, updates: Partial<MediaFile>): void {
  setProjectStore(produce(s => {
    const idx = s.mediaFiles.findIndex(m => m.id === mediaFileId)
    if (idx !== -1) Object.assign(s.mediaFiles[idx], updates)
  }))
}
