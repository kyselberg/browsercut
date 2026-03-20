import { nanoid } from 'nanoid'

/**
 * Generate a unique ID using nanoid.
 * @param size - Length of the generated ID (default: 21 characters)
 * @returns A URL-safe random string ID
 */
export function generateId(size?: number): string {
  return nanoid(size)
}
