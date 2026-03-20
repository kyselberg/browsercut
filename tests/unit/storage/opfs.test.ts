import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  writeFile,
  readFile,
  deleteFile,
  deleteDirectory,
  listFiles,
  exists,
  getUsage,
} from '../../../src/storage/opfs'

// ---------------------------------------------------------------------------
// Mock helpers
// ---------------------------------------------------------------------------

/** Create a minimal mock FileSystemWritableFileStream */
function makeMockWritable() {
  return {
    write: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  }
}

/** Create a mock File-like object whose arrayBuffer() returns the given buffer */
function makeMockFile(buffer: ArrayBuffer) {
  return {
    arrayBuffer: vi.fn().mockResolvedValue(buffer),
  }
}

/** Create a mock FileSystemFileHandle */
function makeMockFileHandle(buffer?: ArrayBuffer) {
  const writable = makeMockWritable()
  const file = makeMockFile(buffer ?? new ArrayBuffer(0))
  return {
    kind: 'file' as const,
    createWritable: vi.fn().mockResolvedValue(writable),
    getFile: vi.fn().mockResolvedValue(file),
    _writable: writable,
    _file: file,
  }
}

/** Build a tree of mock FileSystemDirectoryHandles.
 *
 * Each directory handle exposes:
 *  - getDirectoryHandle(name, opts) → creates/returns a child dir handle
 *  - getFileHandle(name, opts) → creates/returns a child file handle
 *  - removeEntry(name, opts) → removes a child (throws NotFoundError if absent)
 *  - [Symbol.asyncIterator] → iterates over children
 */
function makeMockDirHandle(name = 'root'): MockDirHandle {
  const children: Map<string, MockDirHandle | ReturnType<typeof makeMockFileHandle>> = new Map()

  const handle: MockDirHandle = {
    kind: 'directory' as const,
    name,
    _children: children,

    getDirectoryHandle: vi.fn(async (childName: string, opts?: { create?: boolean }) => {
      if (children.has(childName)) {
        const child = children.get(childName)!
        if (child.kind !== 'directory') throw Object.assign(new Error('TypeMismatchError'), { name: 'TypeMismatchError' })
        return child as MockDirHandle
      }
      if (!opts?.create) {
        throw Object.assign(new Error('NotFoundError'), { name: 'NotFoundError' })
      }
      const child = makeMockDirHandle(childName)
      children.set(childName, child)
      return child
    }),

    getFileHandle: vi.fn(async (childName: string, opts?: { create?: boolean }) => {
      if (children.has(childName)) {
        const child = children.get(childName)!
        if (child.kind !== 'file') throw Object.assign(new Error('TypeMismatchError'), { name: 'TypeMismatchError' })
        return child as ReturnType<typeof makeMockFileHandle>
      }
      if (!opts?.create) {
        throw Object.assign(new Error('NotFoundError'), { name: 'NotFoundError' })
      }
      const child = makeMockFileHandle()
      children.set(childName, child)
      return child
    }),

    removeEntry: vi.fn(async (childName: string, _opts?: { recursive?: boolean }) => {
      if (!children.has(childName)) {
        throw Object.assign(new Error('NotFoundError'), { name: 'NotFoundError' })
      }
      children.delete(childName)
    }),

    [Symbol.asyncIterator]: async function* () {
      for (const [entryName, entryHandle] of children) {
        yield [entryName, entryHandle] as [string, MockDirHandle | ReturnType<typeof makeMockFileHandle>]
      }
    },
  }

  return handle
}

interface MockDirHandle {
  kind: 'directory'
  name: string
  _children: Map<string, MockDirHandle | ReturnType<typeof makeMockFileHandle>>
  getDirectoryHandle: ReturnType<typeof vi.fn>
  getFileHandle: ReturnType<typeof vi.fn>
  removeEntry: ReturnType<typeof vi.fn>
  [Symbol.asyncIterator]: () => AsyncGenerator<[string, MockDirHandle | ReturnType<typeof makeMockFileHandle>]>
}

// ---------------------------------------------------------------------------
// Test setup
// ---------------------------------------------------------------------------

let mockRoot: MockDirHandle

beforeEach(() => {
  mockRoot = makeMockDirHandle('root')

  // Patch navigator.storage.getDirectory to return our mock root
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      storage: {
        getDirectory: vi.fn().mockResolvedValue(mockRoot),
        estimate: vi.fn().mockResolvedValue({ usage: 1024, quota: 10_000 }),
      },
    },
    writable: true,
    configurable: true,
  })
})

// ---------------------------------------------------------------------------
// writeFile
// ---------------------------------------------------------------------------

describe('writeFile', () => {
  it('creates intermediate directories and writes data', async () => {
    const data = new Uint8Array([1, 2, 3])
    await writeFile('projects/abc123/media/video.mp4', data)

    // Verify directory chain was created
    expect(mockRoot.getDirectoryHandle).toHaveBeenCalledWith('projects', { create: true })

    // Retrieve the created file handle and check write was called
    const projectsDir = await mockRoot._children.get('projects') as MockDirHandle
    const abcDir = await projectsDir._children.get('abc123') as MockDirHandle
    const mediaDir = await abcDir._children.get('media') as MockDirHandle
    const fileHandle = mediaDir._children.get('video.mp4') as ReturnType<typeof makeMockFileHandle>

    expect(fileHandle).toBeDefined()
    expect(fileHandle.createWritable).toHaveBeenCalled()
    expect(fileHandle._writable.write).toHaveBeenCalledWith(data)
    expect(fileHandle._writable.close).toHaveBeenCalled()
  })

  it('writes a file at the root level (no subdirectories)', async () => {
    const data = new ArrayBuffer(4)
    await writeFile('rootfile.bin', data)

    const fileHandle = mockRoot._children.get('rootfile.bin') as ReturnType<typeof makeMockFileHandle>
    expect(fileHandle).toBeDefined()
    expect(fileHandle._writable.write).toHaveBeenCalledWith(data)
    expect(fileHandle._writable.close).toHaveBeenCalled()
  })

  it('throws on empty path', async () => {
    await expect(writeFile('', new ArrayBuffer(0))).rejects.toThrow()
  })
})

// ---------------------------------------------------------------------------
// readFile
// ---------------------------------------------------------------------------

describe('readFile', () => {
  it('reads data from an existing file', async () => {
    const expected = new ArrayBuffer(8)
    // Pre-populate the mock tree
    const fileHandle = makeMockFileHandle(expected)
    // Override getFile to return our buffer-backed mock file
    fileHandle.getFile = vi.fn().mockResolvedValue(makeMockFile(expected))
    mockRoot._children.set('data.bin', fileHandle)

    const result = await readFile('data.bin')
    expect(result).toBe(expected)
  })

  it('reads a deeply nested file', async () => {
    const expected = new ArrayBuffer(16)
    // Build the tree: projects/p1/clip.mp4
    const projectsDir = makeMockDirHandle('projects')
    const p1Dir = makeMockDirHandle('p1')
    const fileHandle = makeMockFileHandle(expected)
    fileHandle.getFile = vi.fn().mockResolvedValue(makeMockFile(expected))

    p1Dir._children.set('clip.mp4', fileHandle)
    projectsDir._children.set('p1', p1Dir)
    mockRoot._children.set('projects', projectsDir)

    const result = await readFile('projects/p1/clip.mp4')
    expect(result).toBe(expected)
  })

  it('throws when file does not exist', async () => {
    await expect(readFile('nonexistent.mp4')).rejects.toThrow()
  })
})

// ---------------------------------------------------------------------------
// deleteFile
// ---------------------------------------------------------------------------

describe('deleteFile', () => {
  it('removes an existing file', async () => {
    const fileHandle = makeMockFileHandle()
    mockRoot._children.set('todelete.bin', fileHandle)

    await deleteFile('todelete.bin')
    expect(mockRoot._children.has('todelete.bin')).toBe(false)
  })

  it('swallows NotFoundError when file does not exist', async () => {
    // No file set — removeEntry will throw NotFoundError
    await expect(deleteFile('ghost.bin')).resolves.toBeUndefined()
  })

  it('swallows NotFoundError when parent directory does not exist', async () => {
    // 'nodir' doesn't exist in root, getDirectoryHandle will throw NotFoundError
    await expect(deleteFile('nodir/ghost.bin')).resolves.toBeUndefined()
  })

  it('re-throws unexpected errors', async () => {
    const unexpectedErr = Object.assign(new Error('DOMException'), { name: 'UnknownError' })
    mockRoot.removeEntry = vi.fn().mockRejectedValue(unexpectedErr)
    // Put a file so parent dir lookup succeeds but removeEntry fails
    mockRoot._children.set('bad.bin', makeMockFileHandle())

    await expect(deleteFile('bad.bin')).rejects.toThrow('DOMException')
  })
})

// ---------------------------------------------------------------------------
// deleteDirectory
// ---------------------------------------------------------------------------

describe('deleteDirectory', () => {
  it('removes an existing directory', async () => {
    const subDir = makeMockDirHandle('subdir')
    mockRoot._children.set('subdir', subDir)

    await deleteDirectory('subdir')
    expect(mockRoot._children.has('subdir')).toBe(false)
  })

  it('no-ops when directory does not exist', async () => {
    await expect(deleteDirectory('nonexistent')).resolves.toBeUndefined()
  })

  it('no-ops when parent does not exist', async () => {
    await expect(deleteDirectory('a/b/c')).resolves.toBeUndefined()
  })
})

// ---------------------------------------------------------------------------
// listFiles
// ---------------------------------------------------------------------------

describe('listFiles', () => {
  it('returns file paths within a directory', async () => {
    const dir = makeMockDirHandle('media')
    dir._children.set('a.mp4', makeMockFileHandle())
    dir._children.set('b.mp4', makeMockFileHandle())
    // Add a subdirectory that should NOT appear
    dir._children.set('subdir', makeMockDirHandle('subdir'))
    mockRoot._children.set('media', dir)

    const files = await listFiles('media')
    expect(files).toHaveLength(2)
    expect(files).toContain('media/a.mp4')
    expect(files).toContain('media/b.mp4')
  })

  it('returns empty array when directory does not exist', async () => {
    const files = await listFiles('doesnotexist')
    expect(files).toEqual([])
  })

  it('lists files at root level', async () => {
    mockRoot._children.set('top.bin', makeMockFileHandle())

    const files = await listFiles('')
    expect(files).toContain('top.bin')
  })
})

// ---------------------------------------------------------------------------
// exists
// ---------------------------------------------------------------------------

describe('exists', () => {
  it('returns true when file exists', async () => {
    mockRoot._children.set('present.mp4', makeMockFileHandle())
    expect(await exists('present.mp4')).toBe(true)
  })

  it('returns false when file does not exist', async () => {
    expect(await exists('absent.mp4')).toBe(false)
  })

  it('returns false when parent directory does not exist', async () => {
    expect(await exists('nodir/file.mp4')).toBe(false)
  })

  it('returns false for empty path', async () => {
    expect(await exists('')).toBe(false)
  })

  it('returns true for a deeply nested file', async () => {
    const projectsDir = makeMockDirHandle('projects')
    const p1Dir = makeMockDirHandle('p1')
    p1Dir._children.set('clip.mp4', makeMockFileHandle())
    projectsDir._children.set('p1', p1Dir)
    mockRoot._children.set('projects', projectsDir)

    expect(await exists('projects/p1/clip.mp4')).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// getUsage
// ---------------------------------------------------------------------------

describe('getUsage', () => {
  it('returns used and available from storage.estimate', async () => {
    const usage = await getUsage()
    expect(usage.used).toBe(1024)
    expect(usage.available).toBe(10_000 - 1024)
  })

  it('handles undefined usage/quota gracefully (defaults to 0)', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        storage: {
          getDirectory: vi.fn().mockResolvedValue(mockRoot),
          estimate: vi.fn().mockResolvedValue({}),
        },
      },
      writable: true,
      configurable: true,
    })

    const usage = await getUsage()
    expect(usage.used).toBe(0)
    expect(usage.available).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// Path splitting edge cases
// ---------------------------------------------------------------------------

describe('path splitting', () => {
  it('handles paths with leading slash', async () => {
    mockRoot._children.set('file.bin', makeMockFileHandle())
    // Leading slash should be filtered — same as 'file.bin'
    expect(await exists('/file.bin')).toBe(true)
  })

  it('handles paths with trailing slash treated as file not found', async () => {
    // 'dir/' splits to ['dir'] — treated as a file named 'dir', which doesn't exist
    expect(await exists('dir/')).toBe(false)
  })

  it('handles double slashes in path', async () => {
    const subDir = makeMockDirHandle('a')
    subDir._children.set('file.bin', makeMockFileHandle())
    mockRoot._children.set('a', subDir)

    // 'a//file.bin' → segments ['a', 'file.bin'] after filtering empty
    expect(await exists('a//file.bin')).toBe(true)
  })
})
