const MIN_VELOCITY = 0.25;

/** MIDI note of C in the given octave (C4 = 60). */
export const octaveStart = (octave: number) => (octave + 1) * 12;

/** Velocity from where a key is struck: quiet near the top, loud near the front edge. */
export function velocityFromPosition(fraction: number): number {
  const f = Math.min(1, Math.max(0, fraction));
  return MIN_VELOCITY + (1 - MIN_VELOCITY) * f;
}
