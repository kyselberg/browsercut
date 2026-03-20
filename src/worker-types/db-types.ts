export type DbRow = Record<string, unknown>

export type DbWorkerMessage =
  | { type: 'ready' }
  | { type: 'lock-failed' }
  | { type: 'error'; message: string }
