/** Common codec strings for H.264 */
export const H264_CODECS = {
  BASELINE: 'avc1.42E01E',
  MAIN: 'avc1.4D401F',
  HIGH: 'avc1.64001F',
  HIGH_4K: 'avc1.640032',
} as const

/** Common codec strings for AAC */
export const AAC_CODECS = {
  LC: 'mp4a.40.2',
  HE: 'mp4a.40.5',
} as const

/**
 * Check if a video codec config is supported by WebCodecs.
 * Returns `false` on error or if the WebCodecs API is unavailable, rather than throwing.
 */
export async function isVideoConfigSupported(config: VideoDecoderConfig): Promise<boolean> {
  if (typeof VideoDecoder === 'undefined') {
    return false
  }
  try {
    const result = await VideoDecoder.isConfigSupported(config)
    return result.supported === true
  } catch {
    return false
  }
}

/**
 * Check if an audio codec config is supported by WebCodecs.
 * Returns `false` on error or if the WebCodecs API is unavailable, rather than throwing.
 */
export async function isAudioConfigSupported(config: AudioDecoderConfig): Promise<boolean> {
  if (typeof AudioDecoder === 'undefined') {
    return false
  }
  try {
    const result = await AudioDecoder.isConfigSupported(config)
    return result.supported === true
  } catch {
    return false
  }
}

/**
 * Get all H.264 profiles supported by WebCodecs on this platform.
 * Returns `false` on error (via `isVideoConfigSupported`) rather than throwing.
 */
export async function getSupportedH264Profiles(): Promise<string[]> {
  const profiles = Object.values(H264_CODECS)
  const supported: string[] = []

  for (const codec of profiles) {
    const config: VideoDecoderConfig = {
      codec,
      codedWidth: 1920,
      codedHeight: 1080,
    }
    if (await isVideoConfigSupported(config)) {
      supported.push(codec)
    }
  }

  return supported
}
