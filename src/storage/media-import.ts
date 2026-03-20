/**
 * Media import pipeline: copy a File to OPFS and probe for metadata.
 * Supports MP4/MOV via mp4box.js; falls back to <video> element for other formats.
 */

import { createFile } from 'mp4box'
import type { Movie, Track } from 'mp4box'
import { writeFile } from './opfs'
import { generateId } from '../lib/id'

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface MediaMetadata {
  /** The file's ID (will become media_files.id) */
  id: string
  /** Original filename */
  filename: string
  /** Where the file was stored in OPFS */
  opfsPath: string
  /** MIME type (from File.type) */
  mimeType: string
  /** File size in bytes */
  fileSize: number
  /** Duration in microseconds (null if could not probe) */
  durationUs: number | null
  /** Video width (null if audio-only or probe failed) */
  width: number | null
  /** Video height */
  height: number | null
  /** FPS numerator (null if no video track) */
  fpsNum: number | null
  /** FPS denominator */
  fpsDen: number | null
  /** Video codec string (e.g. 'avc1.64001f') */
  videoCodec: string | null
  /** Audio codec string (e.g. 'mp4a.40.2') */
  audioCodec: string | null
  /** Audio sample rate */
  sampleRate: number | null
  /** Audio channel count */
  channels: number | null
  /** Raw probe output from mp4box (JSON string) or null */
  probeJson: string | null
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Get the OPFS path for a media file.
 * Format: projects/{projectId}/media/{fileId}/{filename}
 */
export function getMediaOpfsPath(projectId: string, fileId: string, filename: string): string {
  return `projects/${projectId}/media/${fileId}/${filename}`
}

/**
 * Import a media file: copy to OPFS and probe for metadata.
 *
 * @param file - The File object from a file input or drop
 * @param projectId - The project this file belongs to
 * @returns Metadata about the imported file
 */
export async function importMediaFile(file: File, projectId: string): Promise<MediaMetadata> {
  const id = generateId()
  const opfsPath = getMediaOpfsPath(projectId, id, file.name)

  // 1. Copy file to OPFS
  const buffer = await file.arrayBuffer()
  await writeFile(opfsPath, buffer)

  // 2. Probe with mp4box.js (for MP4/MOV files) or fall back to <video>
  const nameLower = file.name.toLowerCase()
  const isMp4 =
    file.type === 'video/mp4' ||
    file.type === 'video/quicktime' ||
    nameLower.endsWith('.mp4') ||
    nameLower.endsWith('.mov')

  let metadata: Partial<MediaMetadata> = {}

  if (isMp4) {
    try {
      metadata = await probeWithMp4box(buffer, file.name)
    } catch (e) {
      console.warn('mp4box probe failed, falling back to video element:', e)
      metadata = await probeWithVideoElement(file)
    }
  } else {
    metadata = await probeWithVideoElement(file)
  }

  return {
    id,
    filename: file.name,
    opfsPath,
    mimeType: file.type || 'application/octet-stream',
    fileSize: file.size,
    durationUs: metadata.durationUs ?? null,
    width: metadata.width ?? null,
    height: metadata.height ?? null,
    fpsNum: metadata.fpsNum ?? null,
    fpsDen: metadata.fpsDen ?? null,
    videoCodec: metadata.videoCodec ?? null,
    audioCodec: metadata.audioCodec ?? null,
    sampleRate: metadata.sampleRate ?? null,
    channels: metadata.channels ?? null,
    probeJson: metadata.probeJson ?? null,
  }
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Convert a floating-point fps value to a rational { fpsNum, fpsDen }.
 * Checks common frame rates first; falls back to a simple integer approximation.
 */
export function fpsToRational(fps: number): { fpsNum: number; fpsDen: number } {
  // Exact integer rates — checked first so that e.g. 24 is not swallowed by the
  // 23.976 NTSC candidate when the wider tolerance is in effect.
  const intRates = [24, 25, 30, 48, 50, 60, 120]
  for (const rate of intRates) {
    if (Math.abs(fps - rate) < 0.01) {
      return { fpsNum: rate, fpsDen: 1 }
    }
  }

  // Common NTSC-style rates use 1001 denominator.
  // Tolerance is ±0.05 so that rounded values like 23.98 map to 24000/1001.
  const ntscCandidates: Array<{ target: number; num: number; den: number }> = [
    { target: 23.976, num: 24000, den: 1001 },
    { target: 29.97, num: 30000, den: 1001 },
    { target: 59.94, num: 60000, den: 1001 },
    { target: 47.952, num: 48000, den: 1001 },
  ]

  for (const { target, num, den } of ntscCandidates) {
    if (Math.abs(fps - target) < 0.05) {
      return { fpsNum: num, fpsDen: den }
    }
  }

  // Generic fallback: round to nearest integer
  return { fpsNum: Math.round(fps), fpsDen: 1 }
}

/**
 * Probe an MP4/MOV file using mp4box.js.
 */
async function probeWithMp4box(
  buffer: ArrayBuffer,
  filename: string,
): Promise<Partial<MediaMetadata>> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`mp4box probe timed out for: ${filename}`))
    }, 10_000)

    const mp4File = createFile()

    mp4File.onError = (e: unknown) => {
      clearTimeout(timeout)
      reject(new Error(`mp4box error: ${String(e)}`))
    }

    mp4File.onReady = (info: Movie) => {
      clearTimeout(timeout)
      try {
        const result = extractMetadataFromInfo(info)
        resolve(result)
      } catch (err) {
        reject(err)
      }
    }

    // mp4box requires the buffer to have a fileStart property
    // MP4BoxBuffer extends ArrayBuffer and adds fileStart — we cast to satisfy the API
    const mp4Buffer = buffer as ArrayBuffer & { fileStart: number }
    mp4Buffer.fileStart = 0

    // @ts-expect-error — mp4box expects MP4BoxBuffer but plain ArrayBuffer with fileStart works at runtime
    mp4File.appendBuffer(mp4Buffer)
    mp4File.flush()
  })
}

/**
 * Extract MediaMetadata fields from the mp4box Movie info object.
 */
function extractMetadataFromInfo(info: Movie): Partial<MediaMetadata> {
  // Duration in microseconds: info.duration is in timescale units
  const durationUs =
    typeof info.duration === 'number' && info.timescale
      ? Math.round((info.duration / info.timescale) * 1_000_000)
      : null

  let width: number | null = null
  let height: number | null = null
  let fpsNum: number | null = null
  let fpsDen: number | null = null
  let videoCodec: string | null = null
  let audioCodec: string | null = null
  let sampleRate: number | null = null
  let channels: number | null = null

  // Video track
  const videoTrack: Track | undefined = info.videoTracks?.[0]
  if (videoTrack) {
    width = videoTrack.video?.width ?? null
    height = videoTrack.video?.height ?? null
    videoCodec = videoTrack.codec ?? null

    // Calculate fps from sample count and duration
    if (videoTrack.nb_samples > 0 && videoTrack.duration > 0 && videoTrack.timescale > 0) {
      const fps = videoTrack.nb_samples / (videoTrack.duration / videoTrack.timescale)
      const rational = fpsToRational(fps)
      fpsNum = rational.fpsNum
      fpsDen = rational.fpsDen
    }
  }

  // Audio track
  const audioTrack: Track | undefined = info.audioTracks?.[0]
  if (audioTrack) {
    audioCodec = audioTrack.codec ?? null
    sampleRate = audioTrack.audio?.sample_rate ?? null
    channels = audioTrack.audio?.channel_count ?? null
  }

  const probeJson = JSON.stringify({
    duration: info.duration,
    timescale: info.timescale,
    isFragmented: info.isFragmented,
    brands: info.brands,
    tracks: info.tracks.map((t) => ({
      id: t.id,
      type: t.type,
      codec: t.codec,
      duration: t.duration,
      timescale: t.timescale,
      nb_samples: t.nb_samples,
      video: t.video,
      audio: t.audio,
    })),
  })

  return {
    durationUs,
    width,
    height,
    fpsNum,
    fpsDen,
    videoCodec,
    audioCodec,
    sampleRate,
    channels,
    probeJson,
  }
}

/**
 * Probe any video/audio file using a hidden <video> element.
 * Only provides duration and dimensions — no codec info.
 */
async function probeWithVideoElement(file: File): Promise<Partial<MediaMetadata>> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'

    video.onloadedmetadata = () => {
      const result: Partial<MediaMetadata> = {
        durationUs: Number.isFinite(video.duration) ? Math.round(video.duration * 1_000_000) : null,
        width: video.videoWidth || null,
        height: video.videoHeight || null,
      }
      URL.revokeObjectURL(url)
      video.src = ''
      resolve(result)
    }

    video.onerror = () => {
      URL.revokeObjectURL(url)
      video.src = ''
      reject(new Error(`Could not load video metadata for ${file.name}`))
    }

    video.src = url
  })
}
