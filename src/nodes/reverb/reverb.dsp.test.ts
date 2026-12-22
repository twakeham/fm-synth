import { describe, expect, it } from 'vitest';
import type { ParamValue } from '@/model/types';
import { hasNonFinite, rms } from '@/test/audio/analysis';
import {
  SETTLE_SECONDS,
  TEST_SAMPLE_RATE as SR,
  blipSource,
  mergeGraphs,
  renderGraphChannels,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

/** Blip → Reverb → Output, rendered in stereo. */
const renderReverb = (params: Record<string, ParamValue>, seconds = 2) =>
  renderGraphChannels(
    mergeGraphs(blipSource(), {
      nodes: [testNode('reverb', 'r', params), unityOutput()],
      edges: [wire('blip.out', 'r.in'), wire('r.out', 'out.in')],
    }),
    seconds,
  );

/** RMS in a 50 ms window starting `seconds` into the render. */
const levelAt = (samples: Float32Array, seconds: number) => {
  const from = Math.round((seconds - SETTLE_SECONDS) * SR);
  return rms(samples.subarray(from, from + Math.round(0.05 * SR)));
};

describe('Reverb', () => {
  it('rings on after the sound stops, longer with more Decay', async () => {
    const [[short], [long]] = await Promise.all([
      renderReverb({ decay: 0.4, mix: 1 }),
      renderReverb({ decay: 3, mix: 1 }),
    ]);
    expect(hasNonFinite(long!)).toBe(false);
    expect(levelAt(long!, 0.2)).toBeGreaterThan(0.005);
    // −60 dB in 0.4 s: gone by 1 s. With 3 s decay, still within 20 dB or so.
    expect(levelAt(short!, 1) / levelAt(short!, 0.2)).toBeLessThan(0.001);
    expect(levelAt(long!, 1) / levelAt(long!, 0.2)).toBeGreaterThan(0.1);
  });

  it('is stereo: the two sides carry different tails', async () => {
    const [left, right] = await renderReverb({ decay: 1, mix: 1 });
    const from = Math.round(0.2 * SR);
    const l = left!.subarray(from, from + SR / 2);
    const r = right!.subarray(from, from + SR / 2);
    let lr = 0;
    for (let i = 0; i < l.length; i++) lr += l[i]! * r[i]!;
    expect(rms(r)).toBeGreaterThan(0.001);
    expect(Math.abs(lr / l.length) / (rms(l) * rms(r))).toBeLessThan(0.3);
  });

  it('is dry only at Mix 0', async () => {
    const [left] = await renderReverb({ decay: 2, mix: 0 });
    expect(levelAt(left!, 0.3)).toBeLessThan(1e-4);
  });
});
