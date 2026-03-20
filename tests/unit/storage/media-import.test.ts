import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Movie } from 'mp4box'

// ---------------------------------------------------------------------------
// Mock opfs module — must be hoisted before the import under test
// ---------------------------------------------------------------------------

vi.mock('../../../src/storage/opfs', () => ({
  writeFile: vi.fn().mockResolvedValue(undefined),
}))

// Mock mp4box — we'll override per-test as needed
vi.mock('mp4box', () => ({
  createFile: vi.fn(),
}))

// After mocks are registered, import the modules under test
import { importMediaFile, getMediaOpfsPath, fpsToRational } from '../../../src/storage/media-import'
import { writeFile } from '../../../src/storage/opfs'
import { createFile } from 'mp4box'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal Movie info object for mp4box onReady */
function makeMockInfo(overrides: Partial<Movie> = {}): Movie {
  return {
    hasMoov: true,
    audioTracks: [],
    brands: ['isom'],
    created: new Date(),
    duration: 30_000,
    hasIOD: false,
    hintTracks: [],
    isFragmented: false,
    isProgressive: true,
    metadataTracks: [],
    mime: 'video/mp4',
    modified: new Date(),
    otherTracks: [],
    subtitleTracks: [],
    timescale: 1000,
    tracks: [],
    videoTracks: [],
    ...overrides,
  }
}

/** Create a mock mp4 file object that calls onReady synchronously */
function makeMp4FileMock(info: Movie) {
  const mock = {
    onReady: null as ((info: Movie) => void) | null,
    onError: null as ((e: unknown) => void) | null,
    appendBuffer: vi.fn().mockImplementation(function (this: typeof mock) {
      // trigger onReady synchronously after appendBuffer
      if (this.onReady) {
        this.onReady(info)
      }
    }),
    flush: vi.fn(),
  }
  return mock
}

/** Create a File-like object */
function makeFile(name: string, type: string, size = 1024): File {
  const buffer = new ArrayBuffer(size)
  return new File([buffer], name, { type })
}

// ---------------------------------------------------------------------------
// getMediaOpfsPath
// ---------------------------------------------------------------------------

describe('getMediaOpfsPath', () => {
  it('returns the expected path format', () => {
    const path = getMediaOpfsPath('proj1', 'file1', 'video.mp4')
    expect(path).toBe('projects/proj1/media/file1/video.mp4')
  })

  it('handles filenames with spaces', () => {
    const path = getMediaOpfsPath('p', 'f', 'my video.mp4')
    expect(path).toBe('projects/p/media/f/my video.mp4')
  })

  it('includes the full hierarchy', () => {
    const path = getMediaOpfsPath('projectA', 'fileB', 'clip.mov')
    expect(path).toContain('projects/projectA/media/fileB/clip.mov')
  })
})

// ---------------------------------------------------------------------------
// fpsToRational
// ---------------------------------------------------------------------------

describe('fpsToRational', () => {
  it('converts 24 fps to 24/1', () => {
    expect(fpsToRational(24)).toEqual({ fpsNum: 24, fpsDen: 1 })
  })

  it('converts 25 fps to 25/1', () => {
    expect(fpsToRational(25)).toEqual({ fpsNum: 25, fpsDen: 1 })
  })

  it('converts 30 fps to 30/1', () => {
    expect(fpsToRational(30)).toEqual({ fpsNum: 30, fpsDen: 1 })
  })

  it('converts 60 fps to 60/1', () => {
    expect(fpsToRational(60)).toEqual({ fpsNum: 60, fpsDen: 1 })
  })

  it('converts 29.97 fps to 30000/1001', () => {
    expect(fpsToRational(29.97)).toEqual({ fpsNum: 30000, fpsDen: 1001 })
  })

  it('converts 23.976 fps to 24000/1001', () => {
    expect(fpsToRational(23.976)).toEqual({ fpsNum: 24000, fpsDen: 1001 })
  })

  it('converts 59.94 fps to 60000/1001', () => {
    expect(fpsToRational(59.94)).toEqual({ fpsNum: 60000, fpsDen: 1001 })
  })

  it('falls back to rounded integer for unknown fps', () => {
    expect(fpsToRational(15)).toEqual({ fpsNum: 15, fpsDen: 1 })
  })

  it('rounds unknown fps to nearest integer', () => {
    expect(fpsToRational(12.5)).toEqual({ fpsNum: 13, fpsDen: 1 })
  })
})

// ---------------------------------------------------------------------------
// importMediaFile — OPFS write
// ---------------------------------------------------------------------------

describe('importMediaFile — OPFS write', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls writeFile with the correct path', async () => {
    // Set up mp4box mock to call onReady
    const info = makeMockInfo()
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('test.mp4', 'video/mp4')
    const result = await importMediaFile(file, 'project-123')

    expect(vi.mocked(writeFile)).toHaveBeenCalledOnce()
    const [calledPath] = vi.mocked(writeFile).mock.calls[0]
    expect(calledPath).toMatch(/^projects\/project-123\/media\/[^/]+\/test\.mp4$/)
    expect(result.opfsPath).toBe(calledPath)
  })

  it('opfsPath matches getMediaOpfsPath format', async () => {
    const info = makeMockInfo()
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('clip.mp4', 'video/mp4')
    const result = await importMediaFile(file, 'proj-abc')

    const expectedPattern = /^projects\/proj-abc\/media\/[\w-]+\/clip\.mp4$/
    expect(result.opfsPath).toMatch(expectedPattern)
  })

  it('stores correct filename and mimeType', async () => {
    const info = makeMockInfo()
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('my-video.mp4', 'video/mp4', 2048)
    const result = await importMediaFile(file, 'proj1')

    expect(result.filename).toBe('my-video.mp4')
    expect(result.mimeType).toBe('video/mp4')
    expect(result.fileSize).toBe(2048)
  })

  it('generates a unique id for each import', async () => {
    const info = makeMockInfo()
    const mp4Mock1 = makeMp4FileMock(info)
    const mp4Mock2 = makeMp4FileMock(info)
    vi.mocked(createFile)
      .mockReturnValueOnce(mp4Mock1 as unknown as ReturnType<typeof createFile>)
      .mockReturnValueOnce(mp4Mock2 as unknown as ReturnType<typeof createFile>)

    const file = makeFile('v.mp4', 'video/mp4')
    const [r1, r2] = await Promise.all([
      importMediaFile(file, 'proj'),
      importMediaFile(file, 'proj'),
    ])

    expect(r1.id).not.toBe(r2.id)
  })
})

// ---------------------------------------------------------------------------
// importMediaFile — mp4box probe for video
// ---------------------------------------------------------------------------

describe('importMediaFile — mp4box probe (video track)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('extracts video track metadata', async () => {
    // 30 fps: 900 samples over 30 seconds at timescale=90000
    // duration ticks = 900 samples * (90000 / 30) = 2,700,000
    // fps = 900 / (2700000 / 90000) = 900 / 30 = 30
    const videoTrack = {
      id: 1,
      type: 'video' as const,
      codec: 'avc1.64001f',
      duration: 2_700_000,
      timescale: 90000,
      nb_samples: 900,
      video: { width: 1920, height: 1080 },
      audio: undefined,
    }
    const info = makeMockInfo({
      duration: 30000,
      timescale: 1000,
      videoTracks: [videoTrack as never],
      tracks: [videoTrack as never],
    })
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('clip.mp4', 'video/mp4')
    const result = await importMediaFile(file, 'proj')

    expect(result.width).toBe(1920)
    expect(result.height).toBe(1080)
    expect(result.videoCodec).toBe('avc1.64001f')
    // 900 samples / (2700000 / 90000) = 900 / 30 = 30 fps → 30/1
    expect(result.fpsNum).toBe(30)
    expect(result.fpsDen).toBe(1)
    expect(result.durationUs).toBe(30_000_000)
  })

  it('extracts 29.97 fps correctly', async () => {
    // 29.97 fps = 30000/1001 — simulate with nb_samples and duration
    // At timescale 90000: 1 frame ≈ 90000 * 1001 / 30000 ticks
    const totalFrames = 300
    const timescale = 90000
    // duration = frames * (timescale / fps) = 300 * (90000 * 1001 / 30000)
    const frameDuration = (timescale * 1001) / 30000
    const trackDuration = Math.round(totalFrames * frameDuration)
    const fps = totalFrames / (trackDuration / timescale)

    const videoTrack = {
      id: 1,
      type: 'video' as const,
      codec: 'avc1.42001e',
      duration: trackDuration,
      timescale,
      nb_samples: totalFrames,
      video: { width: 1280, height: 720 },
      audio: undefined,
    }
    const info = makeMockInfo({
      videoTracks: [videoTrack as never],
      tracks: [videoTrack as never],
    })
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('ntsc.mp4', 'video/mp4')
    const result = await importMediaFile(file, 'proj')

    // fps should be close to 29.97 → 30000/1001
    expect(fps).toBeCloseTo(29.97, 1)
    expect(result.fpsNum).toBe(30000)
    expect(result.fpsDen).toBe(1001)
  })
})

// ---------------------------------------------------------------------------
// importMediaFile — mp4box probe for audio
// ---------------------------------------------------------------------------

describe('importMediaFile — mp4box probe (audio track)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('extracts audio track metadata', async () => {
    const audioTrack = {
      id: 2,
      type: 'audio' as const,
      codec: 'mp4a.40.2',
      duration: 30000,
      timescale: 1000,
      nb_samples: 1411,
      video: undefined,
      audio: { sample_rate: 48000, channel_count: 2, sample_size: 16 },
    }
    const info = makeMockInfo({
      audioTracks: [audioTrack as never],
      tracks: [audioTrack as never],
    })
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('audio.mp4', 'video/mp4')
    const result = await importMediaFile(file, 'proj')

    expect(result.audioCodec).toBe('mp4a.40.2')
    expect(result.sampleRate).toBe(48000)
    expect(result.channels).toBe(2)
  })
})

// ---------------------------------------------------------------------------
// importMediaFile — mp4box probe fallback on error
// ---------------------------------------------------------------------------

describe('importMediaFile — mp4box fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('falls back to video element probe when mp4box throws', async () => {
    // mp4box mock that triggers onError
    const errorMock = {
      onReady: null as ((info: Movie) => void) | null,
      onError: null as ((e: unknown) => void) | null,
      appendBuffer: vi.fn().mockImplementation(function (this: typeof errorMock) {
        if (this.onError) {
          this.onError(new Error('corrupt file'))
        }
      }),
      flush: vi.fn(),
    }
    vi.mocked(createFile).mockReturnValue(errorMock as unknown as ReturnType<typeof createFile>)

    // Mock the video element's loadedmetadata
    const mockVideo = {
      preload: '',
      duration: 10.5,
      videoWidth: 640,
      videoHeight: 480,
      onloadedmetadata: null as (() => void) | null,
      onerror: null as (() => void) | null,
      set src(_: string) {
        // Trigger loadedmetadata synchronously when src is set
        setTimeout(() => {
          if (this.onloadedmetadata) this.onloadedmetadata()
        }, 0)
      },
    }
    const createElementSpy = vi.spyOn(document, 'createElement').mockReturnValue(
      mockVideo as unknown as HTMLVideoElement,
    )
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock')
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)

    const file = makeFile('bad.mp4', 'video/mp4')
    const result = await importMediaFile(file, 'proj')

    // Should have used fallback
    expect(result.durationUs).toBe(10_500_000)
    expect(result.width).toBe(640)
    expect(result.height).toBe(480)
    // No codec info from video element
    expect(result.videoCodec).toBeNull()

    createElementSpy.mockRestore()
  })
})

// ---------------------------------------------------------------------------
// importMediaFile — non-MP4 file uses video element
// ---------------------------------------------------------------------------

describe('importMediaFile — non-MP4 files', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('uses video element for WebM files', async () => {
    const mockVideo = {
      preload: '',
      duration: 5,
      videoWidth: 1920,
      videoHeight: 1080,
      onloadedmetadata: null as (() => void) | null,
      onerror: null as (() => void) | null,
      set src(_: string) {
        setTimeout(() => {
          if (this.onloadedmetadata) this.onloadedmetadata()
        }, 0)
      },
    }
    const createElementSpy = vi.spyOn(document, 'createElement').mockReturnValue(
      mockVideo as unknown as HTMLVideoElement,
    )
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock')
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)

    const file = makeFile('clip.webm', 'video/webm')
    const result = await importMediaFile(file, 'proj')

    // mp4box should NOT have been called
    expect(createFile).not.toHaveBeenCalled()
    expect(result.durationUs).toBe(5_000_000)
    expect(result.width).toBe(1920)
    expect(result.height).toBe(1080)

    createElementSpy.mockRestore()
  })

  it('uses video element for .mov files detected by extension', async () => {
    // .mov with 'video/quicktime' type should use mp4box
    const info = makeMockInfo()
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('recording.mov', 'video/quicktime')
    await importMediaFile(file, 'proj')

    expect(createFile).toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// importMediaFile — null/missing fields
// ---------------------------------------------------------------------------

describe('importMediaFile — null field handling', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns null fields when info has no tracks', async () => {
    const info = makeMockInfo({
      duration: 0,
      timescale: 1000,
      videoTracks: [],
      audioTracks: [],
      tracks: [],
    })
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('empty.mp4', 'video/mp4')
    const result = await importMediaFile(file, 'proj')

    expect(result.width).toBeNull()
    expect(result.height).toBeNull()
    expect(result.fpsNum).toBeNull()
    expect(result.fpsDen).toBeNull()
    expect(result.videoCodec).toBeNull()
    expect(result.audioCodec).toBeNull()
    expect(result.sampleRate).toBeNull()
    expect(result.channels).toBeNull()
  })

  it('falls back to application/octet-stream when file.type is empty', async () => {
    const info = makeMockInfo()
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    // File with .mp4 extension but no MIME type
    const file = makeFile('video.mp4', '')
    const result = await importMediaFile(file, 'proj')

    expect(result.mimeType).toBe('application/octet-stream')
  })

  it('probeJson is a valid JSON string when probe succeeds', async () => {
    const info = makeMockInfo()
    const mp4Mock = makeMp4FileMock(info)
    vi.mocked(createFile).mockReturnValue(mp4Mock as unknown as ReturnType<typeof createFile>)

    const file = makeFile('v.mp4', 'video/mp4')
    const result = await importMediaFile(file, 'proj')

    expect(result.probeJson).not.toBeNull()
    expect(() => JSON.parse(result.probeJson!)).not.toThrow()
  })
})
