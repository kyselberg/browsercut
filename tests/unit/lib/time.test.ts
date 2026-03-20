import { describe, it, expect } from 'vitest'
import {
  secondsToUs,
  usToSeconds,
  frameToUs,
  usToFrame,
  usToTimecode,
  timecodeToUs,
  frameDurationUs,
} from '../../../src/lib/time'

describe('secondsToUs', () => {
  it('converts 1 second to 1_000_000 microseconds', () => {
    expect(secondsToUs(1)).toBe(1_000_000)
  })

  it('converts 0 seconds to 0 microseconds', () => {
    expect(secondsToUs(0)).toBe(0)
  })

  it('converts fractional seconds', () => {
    expect(secondsToUs(0.5)).toBe(500_000)
  })
})

describe('usToSeconds', () => {
  it('converts 1_000_000 microseconds to 1 second', () => {
    expect(usToSeconds(1_000_000)).toBe(1)
  })

  it('converts 0 microseconds to 0 seconds', () => {
    expect(usToSeconds(0)).toBe(0)
  })

  it('converts 500_000 microseconds to 0.5 seconds', () => {
    expect(usToSeconds(500_000)).toBe(0.5)
  })
})

describe('frameDurationUs', () => {
  it('computes frame duration for 30fps', () => {
    expect(frameDurationUs(30, 1)).toBeCloseTo(1_000_000 / 30, 0)
  })

  it('computes frame duration for 29.97fps (30000/1001)', () => {
    // 1001/30000 * 1_000_000 = 33366.666...
    expect(frameDurationUs(30000, 1001)).toBeCloseTo((1001 * 1_000_000) / 30000, 5)
  })
})

describe('frameToUs', () => {
  it('converts frame 0 to 0 microseconds', () => {
    expect(frameToUs(0, 30, 1)).toBe(0)
  })

  it('converts frame 30 to 1_000_000 microseconds at 30fps', () => {
    expect(frameToUs(30, 30, 1)).toBe(1_000_000)
  })

  it('converts frame 30 at 29.97fps (30000/1001)', () => {
    // 30 * 1001 * 1_000_000 / 30000 = 1_001_000
    expect(frameToUs(30, 30000, 1001)).toBeCloseTo(1_001_000, 0)
  })
})

describe('usToFrame', () => {
  it('converts 0 microseconds to frame 0', () => {
    expect(usToFrame(0, 30, 1)).toBe(0)
  })

  it('converts 1_000_000 microseconds to frame 30 at 30fps', () => {
    expect(usToFrame(1_000_000, 30, 1)).toBe(30)
  })

  it('floors to the current frame', () => {
    // halfway between frame 0 and frame 1 at 30fps = 16666 us
    expect(usToFrame(16_666, 30, 1)).toBe(0)
  })
})

describe('usToTimecode', () => {
  it('formats 0 microseconds as 00:00:00:00', () => {
    expect(usToTimecode(0, 30, 1)).toBe('00:00:00:00')
  })

  it('formats 1_000_000 microseconds as 00:00:01:00 at 30fps', () => {
    expect(usToTimecode(1_000_000, 30, 1)).toBe('00:00:01:00')
  })

  it('formats 3_600_000_000 microseconds as 01:00:00:00 at 30fps', () => {
    expect(usToTimecode(3_600_000_000, 30, 1)).toBe('01:00:00:00')
  })

  it('formats one frame at 30fps as 00:00:00:01', () => {
    // one frame = 1_000_000 / 30 = 33333.33 us
    expect(usToTimecode(33_334, 30, 1)).toBe('00:00:00:01')
  })

  it('formats 90 frames at 30fps as 00:00:03:00', () => {
    expect(usToTimecode(3_000_000, 30, 1)).toBe('00:00:03:00')
  })

  it('throws for negative us in usToTimecode', () => {
    expect(() => usToTimecode(-1000, 30, 1)).toThrow()
  })
})

describe('timecodeToUs', () => {
  it('parses 00:00:00:00 to 0 microseconds', () => {
    expect(timecodeToUs('00:00:00:00', 30, 1)).toBe(0)
  })

  it('parses 00:00:01:00 to 1_000_000 microseconds at 30fps', () => {
    expect(timecodeToUs('00:00:01:00', 30, 1)).toBe(1_000_000)
  })

  it('parses 01:00:00:00 to 3_600_000_000 microseconds at 30fps', () => {
    expect(timecodeToUs('01:00:00:00', 30, 1)).toBe(3_600_000_000)
  })

  it('throws on invalid timecode format', () => {
    expect(() => timecodeToUs('invalid', 30, 1)).toThrow()
  })
})

describe('round-trip timecode conversion', () => {
  it('round-trips at 30fps within 1 frame', () => {
    const fpsNum = 30
    const fpsDen = 1
    const frameDur = (fpsDen * 1_000_000) / fpsNum

    const testValues = [0, 1_000_000, 3_600_000_000, 123_456_789]
    for (const us of testValues) {
      // Snap to frame boundary first to make the comparison exact
      const frameAligned = frameToUs(usToFrame(us, fpsNum, fpsDen), fpsNum, fpsDen)
      const timecode = usToTimecode(frameAligned, fpsNum, fpsDen)
      const result = timecodeToUs(timecode, fpsNum, fpsDen)
      expect(Math.abs(result - frameAligned)).toBeLessThan(frameDur)
    }
  })

  it('round-trips at 29.97fps within 1 frame', () => {
    const fpsNum = 30000
    const fpsDen = 1001
    const frameDur = (fpsDen * 1_000_000) / fpsNum

    const testValues = [0, 1_001_000, 3_603_600_000]
    for (const us of testValues) {
      const frameAligned = frameToUs(usToFrame(us, fpsNum, fpsDen), fpsNum, fpsDen)
      const timecode = usToTimecode(frameAligned, fpsNum, fpsDen)
      const result = timecodeToUs(timecode, fpsNum, fpsDen)
      expect(Math.abs(result - frameAligned)).toBeLessThan(frameDur)
    }
  })
})
