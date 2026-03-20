import { generateId } from '../lib/id'
import {
  createTrack as dbCreateTrack,
  deleteTrack as dbDeleteTrack,
  restoreTrack,
} from '../db/queries/track-queries'
import { addTrack, removeTrack, projectStore } from '../stores/project-store'
import type { Command } from './command'
import type { Track } from '../db/types'

/**
 * Add a new track to the project.
 */
export class AddTrackCommand implements Command {
  readonly description: string
  private trackId: string

  private readonly projectId: string
  private readonly type: 'video' | 'audio'
  private readonly name: string

  constructor(projectId: string, type: 'video' | 'audio', name: string) {
    this.projectId = projectId
    this.type = type
    this.name = name
    this.description = `Add ${type} track`
    this.trackId = generateId()
  }

  async execute(): Promise<void> {
    const track = await dbCreateTrack({
      id: this.trackId,
      project_id: this.projectId,
      type: this.type,
      name: this.name,
      muted: false,
      locked: false,
      solo: false,
      volume: 1.0,
      height_px: 80,
    })
    addTrack(track)
  }

  async undo(): Promise<void> {
    await dbDeleteTrack(this.trackId)
    removeTrack(this.trackId)
  }
}

/**
 * Delete a track from the project.
 */
export class DeleteTrackCommand implements Command {
  readonly description = 'Delete track'
  private deletedTrack: Track | null = null

  private readonly trackId: string

  constructor(trackId: string) {
    this.trackId = trackId
  }

  async execute(): Promise<void> {
    // Capture before state
    this.deletedTrack = projectStore.tracks.find(t => t.id === this.trackId) ?? null
    await dbDeleteTrack(this.trackId)
    removeTrack(this.trackId)
  }

  async undo(): Promise<void> {
    if (!this.deletedTrack) return
    await restoreTrack(this.deletedTrack)
    addTrack(this.deletedTrack)
  }
}
