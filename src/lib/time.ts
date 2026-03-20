/** Convert seconds to microseconds */
export function secondsToUs(seconds: number): number {
  return seconds * 1_000_000
}

/** Convert microseconds to seconds */
export function usToSeconds(us: number): number {
  return us / 1_000_000
}

/** Compute frame duration in microseconds given rational fps */
export function frameDurationUs(fpsNum: number, fpsDen: number): number {
  return (fpsDen * 1_000_000) / fpsNum
}

/** Convert frame number to microseconds given rational fps */
export function frameToUs(frame: number, fpsNum: number, fpsDen: number): number {
  return (frame * fpsDen * 1_000_000) / fpsNum
}

/** Convert microseconds to frame number given rational fps */
export function usToFrame(us: number, fpsNum: number, fpsDen: number): number {
  return Math.floor((us * fpsNum) / (fpsDen * 1_000_000))
}

/** Format microseconds as HH:MM:SS:FF timecode */
export function usToTimecode(us: number, fpsNum: number, fpsDen: number): string {
  if (us < 0 || !isFinite(us)) throw new Error('usToTimecode: us must be a non-negative finite number')
  const totalFrames = Math.floor((us * fpsNum) / (fpsDen * 1_000_000))
  const fps = Math.round(fpsNum / fpsDen)
  const frames = totalFrames % fps
  const totalSeconds = Math.floor(totalFrames / fps)
  const seconds = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const hours = Math.floor(totalMinutes / 60)

  const pad2 = (n: number) => String(n).padStart(2, '0')
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}:${pad2(frames)}`
}

/** Parse HH:MM:SS:FF timecode to microseconds */
export function timecodeToUs(timecode: string, fpsNum: number, fpsDen: number): number {
  const parts = timecode.split(':')
  if (parts.length !== 4) {
    throw new Error(`Invalid timecode format: "${timecode}". Expected HH:MM:SS:FF`)
  }
  const hours = parseInt(parts[0], 10)
  const minutes = parseInt(parts[1], 10)
  const seconds = parseInt(parts[2], 10)
  const frames = parseInt(parts[3], 10)

  const fps = Math.round(fpsNum / fpsDen)
  const totalFrames = frames + fps * (seconds + 60 * (minutes + 60 * hours))
  return frameToUs(totalFrames, fpsNum, fpsDen)
}
