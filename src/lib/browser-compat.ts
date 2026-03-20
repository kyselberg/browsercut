export interface CompatibilityResult {
  supported: boolean
  missing: string[]
  warnings: string[]
}

/** Check if WebCodecs API is available */
export function hasWebCodecs(): boolean {
  return typeof VideoDecoder !== 'undefined'
}

/** Check if OPFS is available */
export function hasOPFS(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.storage !== 'undefined' &&
    typeof navigator.storage.getDirectory === 'function'
  )
}

/** Check if Web Workers are available */
export function hasWorkers(): boolean {
  return typeof Worker !== 'undefined'
}

/** Check if SharedArrayBuffer is available (requires COOP/COEP) */
export function hasSharedArrayBuffer(): boolean {
  return typeof SharedArrayBuffer !== 'undefined'
}

/** Check if Web Locks API is available */
function hasWebLocks(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.locks !== 'undefined'
  )
}

/** Check if all required browser APIs are available */
export async function checkBrowserCompatibility(): Promise<CompatibilityResult> {
  const missing: string[] = []
  const warnings: string[] = []

  if (!hasWebCodecs()) {
    missing.push('WebCodecs (VideoDecoder)')
  }

  if (!hasOPFS()) {
    missing.push('OPFS (navigator.storage.getDirectory)')
  }

  if (!hasWorkers()) {
    missing.push('Web Workers')
  }

  if (!hasWebLocks()) {
    missing.push('Web Locks (navigator.locks)')
  }

  if (!hasSharedArrayBuffer()) {
    warnings.push('SharedArrayBuffer is not available (requires COOP/COEP headers)')
  }

  return {
    supported: missing.length === 0,
    missing,
    warnings,
  }
}
