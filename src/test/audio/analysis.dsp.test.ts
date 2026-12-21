import { describe, expect, it } from 'vitest';
import { estimateFrequency, hasNonFinite, magnitudeAt, peak, renderOffline, rms } from './analysis';

// Harness check: proves OfflineAudioContext rendering and the analysis helpers
// agree with a known signal before later phases rely on them.
describe('DSP harness (OfflineAudioContext)', () => {
  it('renders a 440 Hz sine that the analysis helpers measure correctly', async () => {
    const { samples, sampleRate } = await renderOffline({ seconds: 0.5 }, (ctx) => {
      const osc = new OscillatorNode(ctx, { type: 'sine', frequency: 440 });
      osc.connect(ctx.destination);
      osc.start();
    });

    expect(hasNonFinite(samples)).toBe(false);
    expect(estimateFrequency(samples, sampleRate)).toBeCloseTo(440, 0);
    expect(rms(samples)).toBeCloseTo(Math.SQRT1_2, 2);
    expect(peak(samples)).toBeCloseTo(1, 2);
    expect(magnitudeAt(samples, sampleRate, 440)).toBeCloseTo(1, 1);
    expect(magnitudeAt(samples, sampleRate, 880)).toBeLessThan(0.01);
  });

  it('applies GainNode scaling', async () => {
    const { samples } = await renderOffline({ seconds: 0.25 }, (ctx) => {
      const osc = new OscillatorNode(ctx, { frequency: 220 });
      const gain = new GainNode(ctx, { gain: 0.25 });
      osc.connect(gain).connect(ctx.destination);
      osc.start();
    });
    expect(peak(samples)).toBeCloseTo(0.25, 2);
  });
});
