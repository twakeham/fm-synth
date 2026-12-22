/*
 * Generated reverb impulse responses: decaying filtered noise, independent
 * per channel (so the tail is wide), with early reflections. Pure so unit
 * tests can measure decay, damping and decorrelation.
 */

export interface ImpulseOptions {
  sampleRate: number;
  /** 0–1: pre-delay, early-reflection spread and how slowly the tail builds up. */
  size: number;
  /** RT60 in seconds: the time for the tail to fall 60 dB. */
  decay: number;
  /** 0–1: how much faster high frequencies die away than lows. */
  damping: number;
  channels?: number;
  random?: () => number;
}

/** −60 dB = e^−6.9078. */
const LN_1000 = Math.log(1000);
const EARLY_REFLECTIONS = 6;

export const preDelaySeconds = (size: number) => 0.002 + 0.04 * size;

export function generateImpulse({
  sampleRate,
  size,
  decay,
  damping,
  channels = 2,
  random = Math.random,
}: ImpulseOptions): Float32Array[] {
  const preDelay = preDelaySeconds(size);
  const start = Math.round(preDelay * sampleRate);
  const length = start + Math.round(decay * sampleRate);
  const onset = 0.005 + 0.07 * size;
  const decayPerSample = Math.exp(-LN_1000 / (decay * sampleRate));
  // Damping 1: the low-pass cutoff falls ~400× over the RT60.
  const cutoffPerSample = Math.exp((-6 * damping) / (decay * sampleRate));

  return Array.from({ length: channels }, () => {
    const out = new Float32Array(length);
    let envelope = 1;
    let cutoff = 18_000;
    let lowpass = 0;
    for (let i = start; i < length; i++) {
      const t = (i - start) / sampleRate;
      const a = Math.exp((-2 * Math.PI * Math.max(cutoff, 200)) / sampleRate);
      lowpass = (1 - a) * (random() * 2 - 1) + a * lowpass;
      out[i] = lowpass * envelope * Math.min(1, t / onset);
      envelope *= decayPerSample;
      cutoff *= cutoffPerSample;
    }
    // Early reflections: a few discrete taps, different for each channel.
    for (let k = 0; k < EARLY_REFLECTIONS; k++) {
      const at = start + Math.round((0.003 + random() * 0.06 * size) * sampleRate);
      if (at < length) out[at]! += (random() < 0.5 ? -1 : 1) * 0.6 * (1 - k / EARLY_REFLECTIONS);
    }
    normaliseEnergy(out);
    return out;
  });
}

/** Unit energy (Σh² = 1): white noise through the reverb keeps its level, whatever the decay. */
function normaliseEnergy(samples: Float32Array): void {
  let energy = 0;
  for (const s of samples) energy += s * s;
  if (energy <= 0) return;
  const scale = 1 / Math.sqrt(energy);
  for (let i = 0; i < samples.length; i++) samples[i]! *= scale;
}
