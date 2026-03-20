/** Clamp value between min and max */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** Linear interpolation */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/**
 * Snap value to nearest candidate if distance is strictly less than threshold.
 * Returns the unmodified value if no candidate is within threshold.
 * @param value - The value to snap
 * @param candidates - Snap target positions
 * @param threshold - Maximum distance to snap (exclusive)
 */
export function snap(value: number, candidates: number[], threshold: number): number {
  let best = value
  let bestDist = threshold

  for (const candidate of candidates) {
    const dist = Math.abs(value - candidate)
    if (dist < bestDist) {
      bestDist = dist
      best = candidate
    }
  }

  return best
}

/** Linear map from one range to another */
export function mapRange(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
): number {
  if (inMax === inMin) throw new Error('mapRange: inMin and inMax cannot be equal (division by zero)')
  return outMin + ((value - inMin) / (inMax - inMin)) * (outMax - outMin)
}

/** Round to nearest multiple */
export function roundTo(value: number, multiple: number): number {
  if (multiple === 0) throw new Error('roundTo: multiple cannot be zero (division by zero)')
  return Math.round(value / multiple) * multiple
}
