/**
 * OPFS (Origin Private File System) wrapper.
 * Provides async file I/O backed by the browser's private file system.
 * All heavy work happens on the main thread; workers may use sync handles separately.
 */

function assertOPFSAvailable(): void {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    throw new Error('OPFS is not available in this environment. Requires Chrome 86+ or Firefox 111+.')
  }
}

/**
 * Navigate to (and optionally create) a directory handle from a path segment array.
 * @param segments - Directory path segments (excluding the filename)
 * @param create - Whether to create missing directories
 */
async function getDirectoryHandle(
  segments: string[],
  create: boolean
): Promise<FileSystemDirectoryHandle> {
  assertOPFSAvailable()
  const root = await navigator.storage.getDirectory()
  let current = root
  for (const segment of segments) {
    current = await current.getDirectoryHandle(segment, { create })
  }
  return current
}

/** Split a path string into non-empty segments */
function splitPath(path: string): string[] {
  return path.split('/').filter((s) => s.length > 0)
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Write data to OPFS at the given path.
 * Creates intermediate directories automatically.
 * @param path - Path like 'projects/abc123/media/video.mp4'
 * @param data - Data to write (ArrayBuffer, Blob, or Uint8Array)
 * NOTE: Not safe for concurrent writes to the same path. Callers are responsible
 * for ensuring writes to the same file are serialized.
 */
export async function writeFile(
  path: string,
  data: ArrayBuffer | Blob | Uint8Array
): Promise<void> {
  const segments = splitPath(path)
  if (segments.length === 0) throw new Error('writeFile: path must not be empty')

  const fileName = segments[segments.length - 1]
  const dirSegments = segments.slice(0, -1)

  const dir = await getDirectoryHandle(dirSegments, true)
  const fileHandle = await dir.getFileHandle(fileName, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(data as FileSystemWriteChunkType)
  await writable.close()
}

/**
 * Read a file from OPFS.
 * @throws Error if the file does not exist
 */
export async function readFile(path: string): Promise<ArrayBuffer> {
  const segments = splitPath(path)
  if (segments.length === 0) throw new Error('readFile: path must not be empty')

  const fileName = segments[segments.length - 1]
  const dirSegments = segments.slice(0, -1)

  const dir = await getDirectoryHandle(dirSegments, false)
  const fileHandle = await dir.getFileHandle(fileName, { create: false })
  const file = await fileHandle.getFile()
  return file.arrayBuffer()
}

/**
 * Delete a file from OPFS.
 * No-ops silently if the file does not exist.
 */
export async function deleteFile(path: string): Promise<void> {
  const segments = splitPath(path)
  if (segments.length === 0) throw new Error('deleteFile: path must not be empty')

  const fileName = segments[segments.length - 1]
  const dirSegments = segments.slice(0, -1)

  try {
    const dir = await getDirectoryHandle(dirSegments, false)
    await dir.removeEntry(fileName)
  } catch (err) {
    // Swallow NotFoundError (file or parent directory doesn't exist)
    // TypeMismatchError: a segment in the path refers to a file instead of a directory
    // (parent path is wrong) — treat as "not found"
    if (err instanceof Error && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
      return
    }
    throw err
  }
}

/**
 * Delete a directory and all its contents recursively.
 * No-ops silently if the directory does not exist.
 */
export async function deleteDirectory(path: string): Promise<void> {
  const segments = splitPath(path)
  if (segments.length === 0) throw new Error('deleteDirectory: path must not be empty')

  const dirName = segments[segments.length - 1]
  const parentSegments = segments.slice(0, -1)

  try {
    const parent = await getDirectoryHandle(parentSegments, false)
    await parent.removeEntry(dirName, { recursive: true })
  } catch (err) {
    if (err instanceof Error && err.name === 'NotFoundError') {
      return
    }
    throw err
  }
}

/**
 * List all file names within a directory (non-recursive).
 * Returns empty array if directory does not exist.
 * Each entry is the full path: dirPath + '/' + name.
 */
export async function listFiles(dirPath: string): Promise<string[]> {
  const segments = splitPath(dirPath)

  try {
    const dir = await getDirectoryHandle(segments, false)
    const names: string[] = []
    for await (const [name, handle] of dir as unknown as AsyncIterable<[string, FileSystemHandle]>) {
      if (handle.kind === 'file') {
        const prefix = segments.length > 0 ? segments.join('/') + '/' : ''
        names.push(prefix + name)
      }
    }
    return names
  } catch (err) {
    if (err instanceof Error && err.name === 'NotFoundError') {
      return []
    }
    throw err
  }
}

/**
 * Check if a file exists at the given path.
 */
export async function exists(path: string): Promise<boolean> {
  const segments = splitPath(path)
  if (segments.length === 0) return false

  try {
    const dirSegments = segments.slice(0, -1)
    const filename = segments[segments.length - 1]
    const dir = await getDirectoryHandle(dirSegments, false)
    await dir.getFileHandle(filename, { create: false })
    return true
  } catch (err) {
    if (err instanceof Error && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) {
      return false
    }
    throw err // re-throw unexpected errors
  }
}

/**
 * Get storage usage information.
 */
export async function getUsage(): Promise<{ used: number; available: number }> {
  const estimate = await navigator.storage.estimate()
  const used = estimate.usage ?? 0
  const quota = estimate.quota ?? 0
  return {
    used,
    available: quota - used,
  }
}
