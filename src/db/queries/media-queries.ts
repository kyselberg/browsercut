import { getDbClient } from '../db-client'
import { fromRow, type MediaFile } from '../types'

const BOOL_FIELDS = ['has_waveform', 'has_thumbnails']

const ALLOWED_MEDIA_UPDATE_FIELDS = new Set([
  'filename', 'opfs_path', 'mime_type', 'file_size', 'duration_us', 'width', 'height',
  'fps_num', 'fps_den', 'video_codec', 'audio_codec', 'sample_rate', 'channels',
  'has_waveform', 'has_thumbnails', 'probe_json', 'imported_at',
])

const MEDIA_BOOL_FIELDS = new Set(['has_waveform', 'has_thumbnails'])

function rowToMediaFile(row: Record<string, unknown>): MediaFile {
  return fromRow<MediaFile>(row, BOOL_FIELDS)
}

/** Select rows — wraps the db client query method */
async function selectRows(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]> {
  const { exec: dbExec } = getDbClient()
  return dbExec(sql, params)
}

async function mutate(sql: string, params?: unknown[]): Promise<number> {
  return getDbClient().run(sql, params)
}

export async function insertMediaFile(
  media: Omit<MediaFile, 'has_waveform' | 'has_thumbnails'>,
): Promise<MediaFile> {
  await mutate(
    `INSERT INTO media_files
      (id, project_id, filename, opfs_path, mime_type, file_size, duration_us, width, height,
       fps_num, fps_den, video_codec, audio_codec, sample_rate, channels,
       has_waveform, has_thumbnails, probe_json, imported_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
    [
      media.id,
      media.project_id,
      media.filename,
      media.opfs_path,
      media.mime_type,
      media.file_size,
      media.duration_us,
      media.width,
      media.height,
      media.fps_num,
      media.fps_den,
      media.video_codec,
      media.audio_codec,
      media.sample_rate,
      media.channels,
      media.probe_json,
      media.imported_at,
    ],
  )
  const rows = await selectRows(`SELECT * FROM media_files WHERE id = ?`, [media.id])
  return rowToMediaFile(rows[0])
}

export async function getMediaFile(id: string): Promise<MediaFile | null> {
  const rows = await selectRows(`SELECT * FROM media_files WHERE id = ?`, [id])
  if (rows.length === 0) return null
  return rowToMediaFile(rows[0])
}

export async function listMediaFiles(projectId: string): Promise<MediaFile[]> {
  const rows = await selectRows(
    `SELECT * FROM media_files WHERE project_id = ? ORDER BY imported_at ASC`,
    [projectId],
  )
  return rows.map(rowToMediaFile)
}

export async function updateMediaFile(
  id: string,
  updates: Partial<MediaFile>,
): Promise<void> {
  const fields = Object.keys(updates).filter(f => ALLOWED_MEDIA_UPDATE_FIELDS.has(f))
  if (fields.length === 0) return
  const unknownKeys = Object.keys(updates).filter(f => !ALLOWED_MEDIA_UPDATE_FIELDS.has(f))
  if (unknownKeys.length > 0) throw new Error(`updateMediaFile: unknown fields: ${unknownKeys.join(', ')}`)

  // SQLite stores booleans as integers; coerce boolean values
  const rawUpdates: Record<string, unknown> = {}
  for (const field of fields) {
    const val = updates[field as keyof typeof updates]
    rawUpdates[field] = MEDIA_BOOL_FIELDS.has(field) ? (val ? 1 : 0) : val
  }

  const setClauses = fields.map((f) => `${f} = ?`).join(', ')
  const values = fields.map((f) => rawUpdates[f])

  await mutate(`UPDATE media_files SET ${setClauses} WHERE id = ?`, [...values, id])
}

export async function deleteMediaFile(id: string): Promise<void> {
  await mutate(`DELETE FROM media_files WHERE id = ?`, [id])
}
