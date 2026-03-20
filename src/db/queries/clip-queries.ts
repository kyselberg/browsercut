import { getDbClient } from '../db-client'
import { fromRow, type Clip } from '../types'

const BOOL_FIELDS: string[] = []

const ALLOWED_CLIP_UPDATE_FIELDS = new Set([
  'media_file_id', 'clip_type', 'position_us', 'duration_us',
  'source_start_us', 'source_end_us', 'name', 'volume', 'opacity', 'text_props',
])

function rowToClip(row: Record<string, unknown>): Clip {
  return fromRow<Clip>(row, BOOL_FIELDS)
}

async function selectRows(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]> {
  const { exec: dbExec } = getDbClient()
  return dbExec(sql, params)
}

async function mutate(sql: string, params?: unknown[]): Promise<number> {
  return getDbClient().run(sql, params)
}

export async function createClip(clip: Clip): Promise<Clip> {
  await mutate(
    `INSERT INTO clips
      (id, track_id, media_file_id, clip_type, position_us, duration_us,
       source_start_us, source_end_us, name, volume, opacity, text_props)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clip.id,
      clip.track_id,
      clip.media_file_id,
      clip.clip_type,
      clip.position_us,
      clip.duration_us,
      clip.source_start_us,
      clip.source_end_us,
      clip.name,
      clip.volume,
      clip.opacity,
      clip.text_props,
    ],
  )
  const rows = await selectRows(`SELECT * FROM clips WHERE id = ?`, [clip.id])
  return rowToClip(rows[0])
}

export async function listClips(trackId: string): Promise<Clip[]> {
  const rows = await selectRows(
    `SELECT * FROM clips WHERE track_id = ? ORDER BY position_us ASC`,
    [trackId],
  )
  return rows.map(rowToClip)
}

/**
 * Return all clips in a project that overlap the given time position.
 * A clip is active when: position_us <= timeUs < position_us + duration_us
 */
export async function listClipsAtTime(projectId: string, timeUs: number): Promise<Clip[]> {
  const rows = await selectRows(
    `SELECT c.* FROM clips c
     JOIN tracks t ON c.track_id = t.id
     WHERE t.project_id = ?
       AND c.position_us <= ?
       AND (c.position_us + c.duration_us) > ?
     ORDER BY c.position_us ASC`,
    [projectId, timeUs, timeUs],
  )
  return rows.map(rowToClip)
}

export async function updateClip(id: string, updates: Partial<Clip>): Promise<void> {
  const fields = Object.keys(updates).filter(f => ALLOWED_CLIP_UPDATE_FIELDS.has(f))
  if (fields.length === 0) return
  const unknownKeys = Object.keys(updates).filter(f => !ALLOWED_CLIP_UPDATE_FIELDS.has(f))
  if (unknownKeys.length > 0) throw new Error(`updateClip: unknown fields: ${unknownKeys.join(', ')}`)

  const setClauses = fields.map((f) => `${f} = ?`).join(', ')
  const values = fields.map((f) => updates[f as keyof typeof updates])

  await mutate(`UPDATE clips SET ${setClauses} WHERE id = ?`, [...values, id])
}

export async function deleteClip(id: string): Promise<void> {
  await mutate(`DELETE FROM clips WHERE id = ?`, [id])
}
