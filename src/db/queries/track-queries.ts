import { getDbClient } from '../db-client'
import { fromRow, type Track } from '../types'

const BOOL_FIELDS = ['muted', 'locked', 'solo']

const ALLOWED_TRACK_UPDATE_FIELDS = new Set([
  'name', 'type', 'order_index', 'muted', 'locked', 'solo', 'volume', 'height_px',
])

const TRACK_BOOL_FIELDS = new Set(['muted', 'locked', 'solo'])

function rowToTrack(row: Record<string, unknown>): Track {
  return fromRow<Track>(row, BOOL_FIELDS)
}

async function selectRows(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]> {
  const { exec: dbExec } = getDbClient()
  return dbExec(sql, params)
}

async function mutate(sql: string, params?: unknown[]): Promise<number> {
  return getDbClient().run(sql, params)
}

export async function createTrack(track: Omit<Track, 'order_index'>): Promise<Track> {
  const client = getDbClient()
  await client.run('BEGIN')
  try {
    const rows = await selectRows(
      `SELECT COALESCE(MAX(order_index), -1) + 1 AS next_order FROM tracks WHERE project_id = ?`,
      [track.project_id],
    )
    const orderIndex = (rows[0]?.['next_order'] as number) ?? 0

    await client.run(
      `INSERT INTO tracks
        (id, project_id, type, name, order_index, muted, locked, solo, volume, height_px)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        track.id,
        track.project_id,
        track.type,
        track.name,
        orderIndex,
        track.muted ? 1 : 0,
        track.locked ? 1 : 0,
        track.solo ? 1 : 0,
        track.volume,
        track.height_px,
      ],
    )
    await client.run('COMMIT')
  } catch (err) {
    await client.run('ROLLBACK')
    throw err
  }

  const created = await selectRows(`SELECT * FROM tracks WHERE id = ?`, [track.id])
  return rowToTrack(created[0])
}

export async function listTracks(projectId: string): Promise<Track[]> {
  const rows = await selectRows(
    `SELECT * FROM tracks WHERE project_id = ? ORDER BY order_index ASC`,
    [projectId],
  )
  return rows.map(rowToTrack)
}

export async function updateTrack(id: string, updates: Partial<Track>): Promise<void> {
  const fields = Object.keys(updates).filter(f => ALLOWED_TRACK_UPDATE_FIELDS.has(f))
  if (fields.length === 0) return
  const unknownKeys = Object.keys(updates).filter(f => !ALLOWED_TRACK_UPDATE_FIELDS.has(f))
  if (unknownKeys.length > 0) throw new Error(`updateTrack: unknown fields: ${unknownKeys.join(', ')}`)

  const rawUpdates: Record<string, unknown> = {}
  for (const field of fields) {
    const val = updates[field as keyof typeof updates]
    rawUpdates[field] = TRACK_BOOL_FIELDS.has(field) ? (val ? 1 : 0) : val
  }

  const setClauses = fields.map((f) => `${f} = ?`).join(', ')
  const values = fields.map((f) => rawUpdates[f])

  await mutate(`UPDATE tracks SET ${setClauses} WHERE id = ?`, [...values, id])
}

export async function deleteTrack(id: string): Promise<void> {
  await mutate(`DELETE FROM tracks WHERE id = ?`, [id])
}

/**
 * Restore a deleted track with its original order_index.
 * Used by undo operations. Uses INSERT with explicit order_index.
 */
export async function restoreTrack(track: Track): Promise<void> {
  const client = getDbClient()
  await client.run(
    `INSERT INTO tracks (id, project_id, type, name, order_index, muted, locked, solo, volume, height_px)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      track.id,
      track.project_id,
      track.type,
      track.name,
      track.order_index,
      track.muted ? 1 : 0,
      track.locked ? 1 : 0,
      track.solo ? 1 : 0,
      track.volume,
      track.height_px,
    ]
  )
}

/**
 * Reorder tracks by setting order_index based on the position in the trackIds array.
 */
export async function reorderTracks(trackIds: string[]): Promise<void> {
  const client = getDbClient()
  await client.run('BEGIN')
  try {
    for (let i = 0; i < trackIds.length; i++) {
      await client.run(`UPDATE tracks SET order_index = ? WHERE id = ?`, [i, trackIds[i]])
    }
    await client.run('COMMIT')
  } catch (err) {
    await client.run('ROLLBACK')
    throw err
  }
}
