import { describe, expect, it } from 'vitest';
import { hasNonFinite, peak, rms } from '@/test/audio/analysis';
import { renderGraph, testNode, unityOutput, wire } from '@/test/audio/graphs';

describe('Noise', () => {
  it('plays at its level, finite, with energy across the spectrum', async () => {
    const samples = await renderGraph({
      nodes: [testNode('noise', 'n', { level: 0.25 }), unityOutput()],
      edges: [wire('n.out', 'out.in')],
    });
    expect(hasNonFinite(samples)).toBe(false);
    expect(peak(samples)).toBeLessThanOrEqual(0.25 + 1e-6);
    expect(rms(samples)).toBeGreaterThan(0.05);
  });

  it('brown noise is darker than white', async () => {
    const render = (color: string) =>
      renderGraph({
        nodes: [
          testNode('noise', 'n', { color, level: 1 }),
          testNode('filter', 'f', {
            mode: 'highpass',
            cutoff: 4000,
          }),
          unityOutput(),
        ],
        edges: [wire('n.out', 'f.in'), wire('f.out', 'out.in')],
      });
    const [white, brown] = await Promise.all([render('white'), render('brown')]);
    // Share of energy above 4 kHz.
    expect(rms(brown)).toBeLessThan(rms(white) / 4);
  });
});
