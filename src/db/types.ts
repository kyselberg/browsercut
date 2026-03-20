// ---------------------------------------------------------------------------
// TypeScript interfaces matching each SQLite table
// ---------------------------------------------------------------------------

export interface Project {
  id: string
  name: string
  created_at: number  // Unix timestamp ms
  updated_at: number  // Unix timestamp ms
  resolution_w: number
  resolution_h: number
  fps_num: number
  fps_den: number
  sample_rate: number
  bg_color: string
}

export interface MediaFile {
  id: string
  project_id: string
  filename: string
  opfs_path: string
  mime_type: string
  file_size: number
  duration_us: number | null
  width: number | null
  height: number | null
  fps_num: number | null
  fps_den: number | null
  video_codec: string | null
  audio_codec: string | null
  sample_rate: number | null
  channels: number | null
  has_waveform: boolean
  has_thumbnails: boolean
  probe_json: string | null
  imported_at: number
}

export interface Track {
  id: string
  project_id: string
  type: 'video' | 'audio'
  name: string
  order_index: number
  muted: boolean
  locked: boolean
  solo: boolean
  volume: number
  height_px: number
}

export interface Clip {
  id: string
  track_id: string
  media_file_id: string | null
  clip_type: 'video' | 'audio' | 'text'
  position_us: number
  duration_us: number
  source_start_us: number
  source_end_us: number
  name: string
  volume: number
  opacity: number
  text_props: string | null
}

export interface Effect {
  id: string
  clip_id: string
  type: string
  params: string  // JSON
  enabled: boolean
  order_index: number
}

export interface Thumbnail {
  id: string
  media_file_id: string
  timestamp_us: number
  width: number
  height: number
  opfs_path: string
}

// ---------------------------------------------------------------------------
// Row conversion helper
// ---------------------------------------------------------------------------

/**
 * Convert a raw SQLite row (0/1 integers for booleans) to a typed record.
 * Fields listed in `boolFields` will be coerced from integer to boolean.
 */
export function fromRow<T>(row: Record<string, unknown>, boolFields: string[]): T {
  const result: Record<string, unknown> = { ...row }
  for (const field of boolFields) {
    if (field in result) {
      result[field] = result[field] === 1
    }
  }
  return result as T
}
