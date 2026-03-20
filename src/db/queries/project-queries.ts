import { getDbClient } from '../db-client'
import { fromRow, type Project } from '../types'

const BOOL_FIELDS: string[] = []

const ALLOWED_PROJECT_UPDATE_FIELDS = new Set([
  'name', 'resolution_w', 'resolution_h', 'fps_num', 'fps_den', 'sample_rate', 'bg_color',
])

function rowToProject(row: Record<string, unknown>): Project {
  return fromRow<Project>(row, BOOL_FIELDS)
}

/** Select rows — wraps the db client query method */
async function query(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]> {
  const { exec: dbExec } = getDbClient()
  return dbExec(sql, params)
}

/** Execute a statement via the client's run method */
async function mutate(sql: string, params?: unknown[]): Promise<number> {
  const client = getDbClient()
  return client.run(sql, params)
}

export async function createProject(
  project: Omit<Project, 'created_at' | 'updated_at'>,
): Promise<Project> {
  const now = Date.now()
  await mutate(
    `INSERT INTO projects
      (id, name, created_at, updated_at, resolution_w, resolution_h, fps_num, fps_den, sample_rate, bg_color)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      project.id,
      project.name,
      now,
      now,
      project.resolution_w,
      project.resolution_h,
      project.fps_num,
      project.fps_den,
      project.sample_rate,
      project.bg_color,
    ],
  )
  const rows = await query(`SELECT * FROM projects WHERE id = ?`, [project.id])
  return rowToProject(rows[0])
}

export async function getProject(id: string): Promise<Project | null> {
  const rows = await query(`SELECT * FROM projects WHERE id = ?`, [id])
  if (rows.length === 0) return null
  return rowToProject(rows[0])
}

export async function listProjects(): Promise<Project[]> {
  const rows = await query(`SELECT * FROM projects ORDER BY created_at DESC`)
  return rows.map(rowToProject)
}

export async function updateProject(
  id: string,
  updates: Partial<Omit<Project, 'id' | 'created_at' | 'updated_at'>>,
): Promise<void> {
  const fields = Object.keys(updates).filter(f => ALLOWED_PROJECT_UPDATE_FIELDS.has(f))
  if (fields.length === 0) return
  const unknownKeys = Object.keys(updates).filter(f => !ALLOWED_PROJECT_UPDATE_FIELDS.has(f))
  if (unknownKeys.length > 0) throw new Error(`updateProject: unknown fields: ${unknownKeys.join(', ')}`)

  const setClauses = fields.map((f) => `${f} = ?`).join(', ')
  const values = [...fields.map(f => updates[f as keyof typeof updates]), Date.now(), id]

  // Always update updated_at
  await mutate(
    `UPDATE projects SET ${setClauses}, updated_at = ? WHERE id = ?`,
    values,
  )
}

export async function deleteProject(id: string): Promise<void> {
  await mutate(`DELETE FROM projects WHERE id = ?`, [id])
}
