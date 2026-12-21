export interface Level {
  rmsDb: number;
  peakDb: number;
}

export const SILENCE_DB = -Infinity;

export const toDb = (amplitude: number): number =>
  amplitude > 0 ? 20 * Math.log10(amplitude) : SILENCE_DB;

export function levelOf(samples: Float32Array): Level {
  let sum = 0;
  let peak = 0;
  for (const s of samples) {
    sum += s * s;
    peak = Math.max(peak, Math.abs(s));
  }
  const rms = samples.length ? Math.sqrt(sum / samples.length) : 0;
  return { rmsDb: toDb(rms), peakDb: toDb(peak) };
}

/**
 * Dominant frequency from an analyser's dB spectrum, refined with parabolic
 * interpolation between neighbouring bins. Returns null below `floorDb`.
 */
export function peakFrequency(
  spectrumDb: Float32Array,
  sampleRate: number,
  floorDb = -100,
): number | null {
  let index = -1;
  let max = floorDb;
  for (let i = 1; i < spectrumDb.length - 1; i++) {
    const v = spectrumDb[i]!;
    if (v > max) {
      max = v;
      index = i;
    }
  }
  if (index < 0) return null;
  const binHz = sampleRate / (2 * spectrumDb.length);
  const a = spectrumDb[index - 1]!;
  const b = spectrumDb[index]!;
  const c = spectrumDb[index + 1]!;
  const denominator = a - 2 * b + c;
  const offset =
    denominator === 0 || !Number.isFinite(denominator) ? 0 : (0.5 * (a - c)) / denominator;
  return (index + offset) * binHz;
}
