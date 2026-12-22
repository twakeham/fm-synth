/*
 * Distortion transfer curves. A WaveShaper curve can't be modulated, so the
 * curves are fixed and span inputs of ±DRIVE_MAX; Drive is a gain of
 * drive / DRIVE_MAX in front of them (a modulatable AudioParam).
 */

export const DISTORTION_CURVES = ['soft', 'hard', 'fold'] as const;
export type DistortionCurve = (typeof DISTORTION_CURVES)[number];

export const DRIVE_MAX = 100;
const POINTS = 1 << 16;

/** Output for input `u` (already multiplied by drive). Each is linear-ish near 0 and bounded to ±1. */
export function shape(curve: DistortionCurve, u: number): number {
  switch (curve) {
    case 'hard':
      return Math.max(-1, Math.min(1, u));
    case 'fold': {
      // A triangle wave through (0, 0) and (1, 1): peaks above 1 fold back down.
      const m = (((u + 1) % 4) + 4) % 4;
      return 1 - Math.abs(m - 2);
    }
    default:
      return Math.tanh(u);
  }
}

const cache = new Map<DistortionCurve, Float32Array<ArrayBuffer>>();

/** WaveShaper curve for `curve` over inputs of ±1 (= ±DRIVE_MAX after the drive gain). */
export function shaperCurve(curve: DistortionCurve): Float32Array<ArrayBuffer> {
  let data = cache.get(curve);
  if (!data) {
    data = new Float32Array(POINTS + 1);
    for (let i = 0; i <= POINTS; i++) data[i] = shape(curve, ((i / POINTS) * 2 - 1) * DRIVE_MAX);
    cache.set(curve, data);
  }
  return data;
}
