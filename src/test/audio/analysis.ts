/**
 * Signal-analysis helpers for DSP tests. Pure functions so they work in any
 * environment; `renderOffline` needs a real browser (OfflineAudioContext).
 */

export function rms(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

export function peak(samples: Float32Array): number {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  return max;
}

export function toDb(amplitude: number): number {
  return amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity;
}

/**
 * Fundamental estimate from rising zero crossings with linear interpolation.
 * Accurate for clean periodic signals; use `magnitudeAt` for complex spectra.
 */
export function estimateFrequency(samples: Float32Array, sampleRate: number): number {
  const crossings: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    if (a < 0 && b >= 0) crossings.push(i - 1 + a / (a - b));
  }
  if (crossings.length < 2) return 0;
  const span = crossings.at(-1)! - crossings[0]!;
  return ((crossings.length - 1) * sampleRate) / span;
}

/** Amplitude of a single frequency component (Goertzel), scaled so a unit sine reads ~1. */
export function magnitudeAt(samples: Float32Array, sampleRate: number, frequency: number): number {
  const omega = (2 * Math.PI * frequency) / sampleRate;
  const coeff = 2 * Math.cos(omega);
  let s1 = 0;
  let s2 = 0;
  for (const x of samples) {
    const s0 = x + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return (2 * Math.sqrt(Math.max(power, 0))) / samples.length;
}

export function hasNonFinite(samples: Float32Array): boolean {
  return samples.some((s) => !Number.isFinite(s));
}

export interface OfflineRenderOptions {
  seconds: number;
  sampleRate?: number;
  channels?: number;
}

/** Renders a graph built by `build` and returns channel 0. */
export async function renderOffline(
  options: OfflineRenderOptions,
  build: (ctx: OfflineAudioContext) => void | Promise<void>,
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const sampleRate = options.sampleRate ?? 48_000;
  const ctx = new OfflineAudioContext({
    numberOfChannels: options.channels ?? 1,
    length: Math.round(options.seconds * sampleRate),
    sampleRate,
  });
  await build(ctx);
  const buffer = await ctx.startRendering();
  return { samples: buffer.getChannelData(0), sampleRate };
}
