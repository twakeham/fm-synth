/*
 * Pure helpers that turn analyser data into display coordinates for the
 * Scope node. Kept free of canvas calls so they're unit-testable.
 */

/** Below this absolute amplitude the scope treats the input as silent. */
export const SILENCE_AMPLITUDE = 1e-4;
export const SPECTRUM_MIN_HZ = 20;
export const SPECTRUM_MAX_HZ = 20000;
export const SPECTRUM_MIN_DB = -100;
export const SPECTRUM_MAX_DB = 0;

/**
 * Index of the first rising zero crossing that still leaves `length` samples
 * to draw, so periodic signals render steadily frame to frame. 0 if none.
 */
export function findTrigger(samples: ArrayLike<number>, length: number): number {
  const last = samples.length - length;
  for (let i = 1; i <= last; i++) {
    if (samples[i - 1]! < 0 && samples[i]! >= 0) return i;
  }
  return 0;
}

/**
 * Shared trigger for several channels: the first rising zero crossing of the
 * first channel with a signal, applied to all so their relative phase shows.
 */
export function findSharedTrigger(channels: readonly ArrayLike<number>[], length: number): number {
  const lead = channels.find((c) => peakAmplitude(c) > SILENCE_AMPLITUDE);
  return lead ? findTrigger(lead, length) : 0;
}

/** Fundamental from rising zero crossings with interpolation; null if fewer than two. */
export function estimateFrequency(samples: ArrayLike<number>, sampleRate: number): number | null {
  let first = -1;
  let last = -1;
  let count = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    if (a < 0 && b >= 0) {
      const crossing = i - 1 + a / (a - b);
      if (first < 0) first = crossing;
      last = crossing;
      count++;
    }
  }
  return count >= 2 ? ((count - 1) * sampleRate) / (last - first) : null;
}

export function peakAmplitude(samples: ArrayLike<number>): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]!));
  return peak;
}

/**
 * Y pixel per x pixel for a waveform window: `length` samples from `start`,
 * resampled to `width` columns, with ±`range` mapped to 90% of the half-height.
 * Values beyond the range are pinned to the edge of the display.
 */
export function waveformPoints(
  samples: ArrayLike<number>,
  start: number,
  length: number,
  width: number,
  height: number,
  range = 1,
): number[] {
  const mid = height / 2;
  const points: number[] = [];
  for (let x = 0; x < width; x++) {
    const index =
      start + Math.min(length - 1, Math.floor((x / Math.max(1, width - 1)) * (length - 1)));
    const value = Math.max(-1, Math.min(1, (samples[index] ?? 0) / range));
    points.push(mid - value * mid * 0.9);
  }
  return points;
}

/** Y pixel for an amplitude on a waveform display of ±`range`. */
export function amplitudeToY(amplitude: number, height: number, range = 1): number {
  return height / 2 - (amplitude / range) * (height / 2) * 0.9;
}

/** Signals beyond full scale (±1.0) would clip at the speakers. */
export const FULL_SCALE = 1;
/** How long a clip warning stays lit after the last overshoot. */
export const CLIP_HOLD_MS = 1000;

/**
 * Updates per-channel clip-hold deadlines from the latest peaks and returns
 * the channels whose warning is lit at `now`.
 */
export function updateClipHold(
  holdUntil: Map<number, number>,
  peaks: ReadonlyMap<number, number>,
  now: number,
  holdMs = CLIP_HOLD_MS,
): number[] {
  for (const [channel, peak] of peaks) {
    if (peak > FULL_SCALE) holdUntil.set(channel, now + holdMs);
  }
  return [...holdUntil.entries()]
    .filter(([, until]) => until > now)
    .map(([channel]) => channel)
    .sort((a, b) => a - b);
}

/** Frequency shown at column `x` on a log axis from SPECTRUM_MIN_HZ to SPECTRUM_MAX_HZ. */
export function columnFrequency(x: number, width: number): number {
  const t = width <= 1 ? 0 : x / (width - 1);
  return SPECTRUM_MIN_HZ * Math.pow(SPECTRUM_MAX_HZ / SPECTRUM_MIN_HZ, t);
}

/**
 * Y pixel per x pixel for a log-frequency spectrum. Each column takes the
 * loudest bin it covers so narrow peaks aren't lost at high frequencies.
 */
export function spectrumPoints(
  spectrumDb: ArrayLike<number>,
  sampleRate: number,
  width: number,
  height: number,
): number[] {
  const binHz = sampleRate / 2 / spectrumDb.length;
  const toBin = (hz: number) =>
    Math.min(spectrumDb.length - 1, Math.max(0, Math.round(hz / binHz)));
  const points: number[] = [];
  for (let x = 0; x < width; x++) {
    const from = toBin(columnFrequency(x - 0.5, width));
    const to = Math.max(from, toBin(columnFrequency(x + 0.5, width)));
    let db = -Infinity;
    for (let bin = from; bin <= to; bin++) db = Math.max(db, spectrumDb[bin]!);
    const t =
      (Math.max(SPECTRUM_MIN_DB, Math.min(SPECTRUM_MAX_DB, db)) - SPECTRUM_MIN_DB) /
      (SPECTRUM_MAX_DB - SPECTRUM_MIN_DB);
    points.push(height - t * height);
  }
  return points;
}
