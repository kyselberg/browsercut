import { nanoid } from 'nanoid'

/** Generate a unique ID (21 chars by default) */
export function generateId(size?: number): string {
  return nanoid(size)
}
