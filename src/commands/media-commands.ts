import {
  importMediaFile,
} from '../storage/media-import'
import { deleteDirectory } from '../storage/opfs'
import {
  insertMediaFile,
  deleteMediaFile,
} from '../db/queries/media-queries'
import { addMediaFile, removeMediaFile, projectStore } from '../stores/project-store'
import type { Command } from './command'
import type { MediaFile } from '../db/types'

/**
 * Import a media file into the current project.
 * 1. Copies file to OPFS (done by importMediaFile)
 * 2. Inserts metadata into SQLite
 * 3. Adds to SolidJS store
 *
 * Undo: deletes from SQLite + cleans up OPFS files
 */
export class ImportMediaCommand implements Command {
  readonly description = 'Import media'
  private mediaFileId: string | null = null
  private opfsPath: string | null = null
  private readonly file: File
  private readonly projectId: string

  constructor(file: File, projectId: string) {
    this.file = file
    this.projectId = projectId
  }

  async execute(): Promise<void> {
    // 1. Import file (OPFS copy + probe)
    const metadata = await importMediaFile(this.file, this.projectId)
    this.mediaFileId = metadata.id
    this.opfsPath = metadata.opfsPath

    // 2 & 3. Insert to SQLite + patch store, with OPFS cleanup on failure
    try {
      // 2. Insert into SQLite — convert MediaMetadata to MediaFile (without has_waveform/has_thumbnails)
      const mediaFileInput: Omit<MediaFile, 'has_waveform' | 'has_thumbnails'> = {
        id: metadata.id,
        project_id: this.projectId,
        filename: metadata.filename,
        opfs_path: metadata.opfsPath,
        mime_type: metadata.mimeType,
        file_size: metadata.fileSize,
        duration_us: metadata.durationUs,
        width: metadata.width,
        height: metadata.height,
        fps_num: metadata.fpsNum,
        fps_den: metadata.fpsDen,
        video_codec: metadata.videoCodec,
        audio_codec: metadata.audioCodec,
        sample_rate: metadata.sampleRate,
        channels: metadata.channels,
        probe_json: metadata.probeJson,
        imported_at: Date.now(),
      }
      const mediaFile = await insertMediaFile(mediaFileInput)

      // 3. Patch store
      addMediaFile(mediaFile)
    } catch (err) {
      // SQLite insert failed — clean up the OPFS file we already wrote
      const dirPath = this.opfsPath.split('/').slice(0, -1).join('/')
      try {
        await deleteDirectory(dirPath)
      } catch {
        // best-effort cleanup
      }
      this.mediaFileId = null
      this.opfsPath = null
      throw err
    }
  }

  async undo(): Promise<void> {
    if (!this.mediaFileId) return

    // 1. Remove from SQLite
    await deleteMediaFile(this.mediaFileId)

    // 2. Remove from store
    removeMediaFile(this.mediaFileId)

    // 3. Clean up OPFS files — delete the parent directory (projects/{id}/media/{fileId}/)
    if (this.opfsPath) {
      const dirPath = this.opfsPath.split('/').slice(0, -1).join('/')
      await deleteDirectory(dirPath)
    }
  }
}

/**
 * Delete a media file from the project.
 * Captures the full MediaFile for undo.
 *
 * Note: OPFS file is NOT deleted on execute so that undo can fully restore the record.
 * OPFS cleanup happens when the project is deleted.
 */
export class DeleteMediaCommand implements Command {
  readonly description = 'Delete media'
  private deletedMedia: MediaFile | null = null

  private readonly mediaFileId: string

  constructor(mediaFileId: string) {
    this.mediaFileId = mediaFileId
  }

  async execute(): Promise<void> {
    // Capture before state
    this.deletedMedia = projectStore.mediaFiles.find(m => m.id === this.mediaFileId) ?? null

    // Remove from SQLite (OPFS file kept for undo)
    await deleteMediaFile(this.mediaFileId)

    // Remove from store
    removeMediaFile(this.mediaFileId)
  }

  async undo(): Promise<void> {
    if (!this.deletedMedia) return
    // insertMediaFile expects Omit<MediaFile, 'has_waveform' | 'has_thumbnails'>
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { has_waveform, has_thumbnails, ...mediaInput } = this.deletedMedia
    await insertMediaFile(mediaInput)
    addMediaFile(this.deletedMedia)
  }
}
