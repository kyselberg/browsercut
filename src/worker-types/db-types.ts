export type DbRow = Record<string, unknown>

export interface DbWorkerMessage {
  type: 'ready' | 'lock-failed' | 'error'
  message?: string
}
