import { describe, it, expect } from 'vitest'
import { clamp, lerp, snap, mapRange, roundTo } from '../../../src/lib/math'

describe('clamp', () => {
  it('returns the value when within range', () => {
    expect(clamp(5, 0, 10)).toBe(5)
  })

  it('clamps to min when value is below range', () => {
    expect(clamp(-1, 0, 10)).toBe(0)
  })

  it('clamps to max when value is above range', () => {
    expect(clamp(11, 0, 10)).toBe(10)
  })

  it('returns min when value equals min', () => {
    expect(clamp(0, 0, 10)).toBe(0)
  })

  it('returns max when value equals max', () => {
    expect(clamp(10, 0, 10)).toBe(10)
  })
})

describe('lerp', () => {
  it('returns midpoint at t=0.5', () => {
    expect(lerp(0, 10, 0.5)).toBe(5)
  })

  it('returns a at t=0', () => {
    expect(lerp(0, 10, 0)).toBe(0)
  })

  it('returns b at t=1', () => {
    expect(lerp(0, 10, 1)).toBe(10)
  })

  it('interpolates between negative and positive values', () => {
    expect(lerp(-10, 10, 0.5)).toBe(0)
  })
})

describe('snap', () => {
  it('snaps to nearest candidate within threshold', () => {
    expect(snap(100, [95, 105, 200], 10)).toBe(95)
  })

  it('does not snap when all candidates are beyond threshold', () => {
    expect(snap(100, [95, 105, 200], 3)).toBe(100)
  })

  it('snaps to closest candidate when multiple are within threshold', () => {
    // 100 is 5 away from 95 and 5 away from 105 — 95 comes first so it wins on tie
    expect(snap(100, [95, 105], 10)).toBe(95)
  })

  it('returns value unchanged when candidates array is empty', () => {
    expect(snap(100, [], 10)).toBe(100)
  })

  it('snaps exactly on threshold boundary (exclusive)', () => {
    // threshold=5 means dist < 5 snaps; dist=5 should NOT snap
    expect(snap(100, [95], 5)).toBe(100)
  })
})

describe('mapRange', () => {
  it('maps 5 from [0,10] to [0,100] as 50', () => {
    expect(mapRange(5, 0, 10, 0, 100)).toBe(50)
  })

  it('maps min input to min output', () => {
    expect(mapRange(0, 0, 10, 0, 100)).toBe(0)
  })

  it('maps max input to max output', () => {
    expect(mapRange(10, 0, 10, 0, 100)).toBe(100)
  })

  it('maps to a different output range', () => {
    expect(mapRange(5, 0, 10, 100, 200)).toBe(150)
  })

  it('throws when inMin equals inMax', () => {
    expect(() => mapRange(5, 10, 10, 0, 100)).toThrow()
  })
})

describe('roundTo', () => {
  it('rounds to nearest multiple of 5', () => {
    expect(roundTo(7, 5)).toBe(5)
  })

  it('rounds up to nearest multiple of 5', () => {
    expect(roundTo(8, 5)).toBe(10)
  })

  it('returns value when already a multiple', () => {
    expect(roundTo(10, 5)).toBe(10)
  })

  it('rounds to nearest multiple of 10', () => {
    expect(roundTo(14, 10)).toBe(10)
    expect(roundTo(15, 10)).toBe(20)
  })

  it('throws when multiple is zero', () => {
    expect(() => roundTo(10, 0)).toThrow()
  })
})
