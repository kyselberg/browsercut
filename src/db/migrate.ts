import { getDbClient } from './db-client'

// ---------------------------------------------------------------------------
// Hardcoded migrations list
// ---------------------------------------------------------------------------

const MIGRATIONS = [
  {
    id: '001-initial',
    sql: `-- All times in microseconds (μs)
-- All IDs are nanoid strings (21 chars)

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  resolution_w INTEGER NOT NULL DEFAULT 1920,
  resolution_h INTEGER NOT NULL DEFAULT 1080,
  fps_num INTEGER NOT NULL DEFAULT 30,
  fps_den INTEGER NOT NULL DEFAULT 1,
  sample_rate INTEGER NOT NULL DEFAULT 48000,
  bg_color TEXT NOT NULL DEFAULT '#000000'
);

CREATE TABLE IF NOT EXISTS media_files (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  opfs_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  duration_us INTEGER,
  width INTEGER,
  height INTEGER,
  fps_num INTEGER,
  fps_den INTEGER,
  video_codec TEXT,
  audio_codec TEXT,
  sample_rate INTEGER,
  channels INTEGER,
  has_waveform INTEGER NOT NULL DEFAULT 0,
  has_thumbnails INTEGER NOT NULL DEFAULT 0,
  probe_json TEXT,
  imported_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tracks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('video', 'audio')),
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  muted INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 0,
  solo INTEGER NOT NULL DEFAULT 0,
  volume REAL NOT NULL DEFAULT 1.0,
  height_px INTEGER NOT NULL DEFAULT 80
);

CREATE TABLE IF NOT EXISTS clips (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  media_file_id TEXT REFERENCES media_files(id) ON DELETE SET NULL,
  clip_type TEXT NOT NULL CHECK(clip_type IN ('video', 'audio', 'text')),
  position_us INTEGER NOT NULL,
  duration_us INTEGER NOT NULL,
  source_start_us INTEGER NOT NULL DEFAULT 0,
  source_end_us INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  volume REAL NOT NULL DEFAULT 1.0,
  opacity REAL NOT NULL DEFAULT 1.0,
  text_props TEXT
);

CREATE TABLE IF NOT EXISTS effects (
  id TEXT PRIMARY KEY,
  clip_id TEXT NOT NULL REFERENCES clips(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  params TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1,
  order_index INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS thumbnails (
  id TEXT PRIMARY KEY,
  media_file_id TEXT NOT NULL REFERENCES media_files(id) ON DELETE CASCADE,
  timestamp_us INTEGER NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  opfs_path TEXT NOT NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_media_files_project ON media_files(project_id);
CREATE INDEX IF NOT EXISTS idx_tracks_project ON tracks(project_id, order_index);
CREATE INDEX IF NOT EXISTS idx_clips_track ON clips(track_id);
CREATE INDEX IF NOT EXISTS idx_clips_position ON clips(position_us);
CREATE INDEX IF NOT EXISTS idx_clips_media ON clips(media_file_id);
CREATE INDEX IF NOT EXISTS idx_effects_clip ON effects(clip_id, order_index);
CREATE INDEX IF NOT EXISTS idx_thumbnails_media ON thumbnails(media_file_id, timestamp_us);`,
  },
]

// ---------------------------------------------------------------------------
// Migration runner
// ---------------------------------------------------------------------------

/**
 * Run a single migration SQL string, splitting on semicolons so that each
 * statement is executed individually within a transaction.
 */
async function runMigration(sql: string): Promise<void> {
  const client = getDbClient()
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'))

  await client.run('BEGIN')
  try {
    for (const stmt of statements) {
      await client.run(stmt)
    }
    await client.run('COMMIT')
  } catch (err) {
    await client.run('ROLLBACK')
    throw err
  }
}

/**
 * Run all pending migrations in order.
 * Migrations are tracked in a `_migrations` table.
 * Each migration runs exactly once.
 */
export async function runMigrations(): Promise<void> {
  const client = getDbClient()

  // 1. Create the migrations tracking table if it doesn't exist.
  await client.run(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    )
  `)

  // 2. Get the set of already-applied migration IDs.
  const appliedRows = await client.exec(`SELECT id FROM _migrations`)
  const appliedIds = new Set(appliedRows.map((row) => row['id'] as string))

  // 3. Apply pending migrations in order.
  for (const migration of MIGRATIONS) {
    if (appliedIds.has(migration.id)) continue

    await runMigration(migration.sql)
    await client.run(`INSERT INTO _migrations (id, applied_at) VALUES (?, ?)`, [
      migration.id,
      Date.now(),
    ])
  }
}
