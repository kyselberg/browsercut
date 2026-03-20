import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock media-import
vi.mock('../../../src/storage/media-import', () => ({
  importMediaFile: vi.fn(),
}))

// Mock opfs
vi.mock('../../../src/storage/opfs', () => ({
  deleteDirectory: vi.fn(),
}))

// Mock db queries
vi.mock('../../../src/db/queries/media-queries', () => ({
  insertMediaFile: vi.fn(),
  deleteMediaFile: vi.fn(),
}))

// Mock store
vi.mock('../../../src/stores/project-store', () => ({
  addMediaFile: vi.fn(),
  removeMediaFile: vi.fn(),
  projectStore: {
    mediaFiles: [] as import('../../../src/db/types').MediaFile[],
  },
}))

import { importMediaFile } from '../../../src/storage/media-import'
import { deleteDirectory } from '../../../src/storage/opfs'
import { insertMediaFile, deleteMediaFile } from '../../../src/db/queries/media-queries'
import { addMediaFile, removeMediaFile, projectStore } from '../../../src/stores/project-store'
import { ImportMediaCommand, DeleteMediaCommand } from '../../../src/commands/media-commands'
import type { MediaFile } from '../../../src/db/types'
import type { MediaMetadata } from '../../../src/storage/media-import'

const mockMetadata: MediaMetadata = {
  id: 'media-id-1',
  filename: 'test.mp4',
  opfsPath: 'projects/proj-1/media/media-id-1/test.mp4',
  mimeType: 'video/mp4',
  fileSize: 1024,
  durationUs: 5000000,
  width: 1920,
  height: 1080,
  fpsNum: 30,
  fpsDen: 1,
  videoCodec: 'avc1.64001f',
  audioCodec: 'mp4a.40.2',
  sampleRate: 44100,
  channels: 2,
  probeJson: '{}',
}

const mockMediaFile: MediaFile = {
  id: 'media-id-1',
  project_id: 'proj-1',
  filename: 'test.mp4',
  opfs_path: 'projects/proj-1/media/media-id-1/test.mp4',
  mime_type: 'video/mp4',
  file_size: 1024,
  duration_us: 5000000,
  width: 1920,
  height: 1080,
  fps_num: 30,
  fps_den: 1,
  video_codec: 'avc1.64001f',
  audio_codec: 'mp4a.40.2',
  sample_rate: 44100,
  channels: 2,
  has_waveform: false,
  has_thumbnails: false,
  probe_json: '{}',
  imported_at: 1000,
}

const mockFile = new File(['video data'], 'test.mp4', { type: 'video/mp4' })

describe('ImportMediaCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(importMediaFile).mockResolvedValue(mockMetadata)
    vi.mocked(insertMediaFile).mockResolvedValue(mockMediaFile)
    vi.mocked(deleteMediaFile).mockResolvedValue(undefined)
    vi.mocked(deleteDirectory).mockResolvedValue(undefined)
  })

  it('has the correct description', () => {
    const cmd = new ImportMediaCommand(mockFile, 'proj-1')
    expect(cmd.description).toBe('Import media')
  })

  it('execute calls importMediaFile with correct args', async () => {
    const cmd = new ImportMediaCommand(mockFile, 'proj-1')
    await cmd.execute()

    expect(importMediaFile).toHaveBeenCalledOnce()
    expect(importMediaFile).toHaveBeenCalledWith(mockFile, 'proj-1')
  })

  it('execute calls insertMediaFile with converted MediaFile fields', async () => {
    const cmd = new ImportMediaCommand(mockFile, 'proj-1')
    await cmd.execute()

    expect(insertMediaFile).toHaveBeenCalledOnce()
    const arg = vi.mocked(insertMediaFile).mock.calls[0][0]
    expect(arg.id).toBe('media-id-1')
    expect(arg.project_id).toBe('proj-1')
    expect(arg.filename).toBe('test.mp4')
    expect(arg.opfs_path).toBe('projects/proj-1/media/media-id-1/test.mp4')
    expect(arg.mime_type).toBe('video/mp4')
    expect(arg.file_size).toBe(1024)
    expect(arg.duration_us).toBe(5000000)
    expect(arg.width).toBe(1920)
    expect(arg.height).toBe(1080)
    expect(arg.fps_num).toBe(30)
    expect(arg.fps_den).toBe(1)
    expect(arg.video_codec).toBe('avc1.64001f')
    expect(arg.audio_codec).toBe('mp4a.40.2')
    expect(arg.sample_rate).toBe(44100)
    expect(arg.channels).toBe(2)
    expect(arg.probe_json).toBe('{}')
    // has_waveform/has_thumbnails must NOT be in the arg
    expect('has_waveform' in arg).toBe(false)
    expect('has_thumbnails' in arg).toBe(false)
  })

  it('execute calls addMediaFile with the returned MediaFile from insertMediaFile', async () => {
    const cmd = new ImportMediaCommand(mockFile, 'proj-1')
    await cmd.execute()

    expect(addMediaFile).toHaveBeenCalledOnce()
    expect(addMediaFile).toHaveBeenCalledWith(mockMediaFile)
  })

  it('undo calls deleteMediaFile with the mediaFileId', async () => {
    const cmd = new ImportMediaCommand(mockFile, 'proj-1')
    await cmd.execute()
    await cmd.undo()

    expect(deleteMediaFile).toHaveBeenCalledOnce()
    expect(deleteMediaFile).toHaveBeenCalledWith('media-id-1')
  })

  it('undo calls removeMediaFile with the mediaFileId', async () => {
    const cmd = new ImportMediaCommand(mockFile, 'proj-1')
    await cmd.execute()
    await cmd.undo()

    expect(removeMediaFile).toHaveBeenCalledOnce()
    expect(removeMediaFile).toHaveBeenCalledWith('media-id-1')
  })

  it('undo calls deleteDirectory with the parent directory of opfsPath', async () => {
    const cmd = new ImportMediaCommand(mockFile, 'proj-1')
    await cmd.execute()
    await cmd.undo()

    expect(deleteDirectory).toHaveBeenCalledOnce()
    expect(deleteDirectory).toHaveBeenCalledWith('projects/proj-1/media/media-id-1')
  })

  it('undo does nothing if execute was never called', async () => {
    const cmd = new ImportMediaCommand(mockFile, 'proj-1')
    await cmd.undo()

    expect(deleteMediaFile).not.toHaveBeenCalled()
    expect(removeMediaFile).not.toHaveBeenCalled()
    expect(deleteDirectory).not.toHaveBeenCalled()
  })
})

describe('DeleteMediaCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(deleteMediaFile).mockResolvedValue(undefined)
    vi.mocked(insertMediaFile).mockResolvedValue(mockMediaFile)
    // Set up store with the media file
    ;(projectStore as { mediaFiles: MediaFile[] }).mediaFiles = [mockMediaFile]
  })

  it('has the correct description', () => {
    const cmd = new DeleteMediaCommand('media-id-1')
    expect(cmd.description).toBe('Delete media')
  })

  it('execute captures before state', async () => {
    const cmd = new DeleteMediaCommand('media-id-1')
    await cmd.execute()

    // After execute, undo should be able to restore
    await cmd.undo()
    expect(insertMediaFile).toHaveBeenCalledOnce()
    expect(addMediaFile).toHaveBeenCalledOnce()
  })

  it('execute calls deleteMediaFile with the mediaFileId', async () => {
    const cmd = new DeleteMediaCommand('media-id-1')
    await cmd.execute()

    expect(deleteMediaFile).toHaveBeenCalledOnce()
    expect(deleteMediaFile).toHaveBeenCalledWith('media-id-1')
  })

  it('execute calls removeMediaFile with the mediaFileId', async () => {
    const cmd = new DeleteMediaCommand('media-id-1')
    await cmd.execute()

    expect(removeMediaFile).toHaveBeenCalledOnce()
    expect(removeMediaFile).toHaveBeenCalledWith('media-id-1')
  })

  it('undo calls insertMediaFile without has_waveform and has_thumbnails', async () => {
    const cmd = new DeleteMediaCommand('media-id-1')
    await cmd.execute()
    await cmd.undo()

    expect(insertMediaFile).toHaveBeenCalledOnce()
    const arg = vi.mocked(insertMediaFile).mock.calls[0][0]
    expect('has_waveform' in arg).toBe(false)
    expect('has_thumbnails' in arg).toBe(false)
    expect(arg.id).toBe('media-id-1')
  })

  it('undo calls addMediaFile with the captured media data', async () => {
    const cmd = new DeleteMediaCommand('media-id-1')
    await cmd.execute()
    await cmd.undo()

    expect(addMediaFile).toHaveBeenCalledOnce()
    expect(addMediaFile).toHaveBeenCalledWith(mockMediaFile)
  })

  it('undo does nothing if execute was never called', async () => {
    const cmd = new DeleteMediaCommand('media-id-1')
    await cmd.undo()

    expect(insertMediaFile).not.toHaveBeenCalled()
    expect(addMediaFile).not.toHaveBeenCalled()
  })

  it('execute handles media not found in store gracefully', async () => {
    ;(projectStore as { mediaFiles: MediaFile[] }).mediaFiles = []
    const cmd = new DeleteMediaCommand('nonexistent-media')
    await cmd.execute()

    // deleteMediaFile should still be called
    expect(deleteMediaFile).toHaveBeenCalledWith('nonexistent-media')
    expect(removeMediaFile).toHaveBeenCalledWith('nonexistent-media')

    // undo should do nothing since media was not found
    await cmd.undo()
    expect(insertMediaFile).not.toHaveBeenCalled()
    expect(addMediaFile).not.toHaveBeenCalled()
  })
})
