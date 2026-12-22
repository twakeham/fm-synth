import { describe, expect, it } from 'vitest';
import type { Graph, ParamValue } from '@/model/types';
import { magnitudeAt } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE as SR,
  renderGraph,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

/** A fixed-frequency operator through a Filter into the Output. */
function filtered(
  hz: number,
  filter: Record<string, ParamValue>,
  extra: Partial<Graph> = {},
): Graph {
  return {
    nodes: [
      testNode('operator', 'op', { mode: 'fixed', frequency: hz }),
      testNode('filter', 'f', filter),
      unityOutput(),
      ...(extra.nodes ?? []),
    ],
    edges: [wire('op.out', 'f.in'), wire('f.out', 'out.in'), ...(extra.edges ?? [])],
  };
}

describe('Filter', () => {
  it('passes below the cutoff and attenuates above it', async () => {
    const low = await renderGraph(filtered(200, { cutoff: 1000 }));
    const high = await renderGraph(filtered(8000, { cutoff: 1000 }));
    expect(magnitudeAt(low, SR, 200)).toBeCloseTo(1, 1);
    expect(magnitudeAt(high, SR, 8000)).toBeLessThan(0.03);
  });

  it('switches type: high-pass removes what low-pass kept', async () => {
    const samples = await renderGraph(filtered(200, { cutoff: 1000, mode: 'highpass' }));
    expect(magnitudeAt(samples, SR, 200)).toBeLessThan(0.06);
  });

  it('opens with modulation into its Cutoff socket (in Hz)', async () => {
    const graph = (offset: number) =>
      filtered(
        4000,
        { cutoff: 500 },
        {
          nodes: [testNode('constant', 'c', { value: offset })],
          edges: [wire('c.out', 'f.cutoff', 1)],
        },
      );
    const [closed, open] = await Promise.all([renderGraph(graph(0)), renderGraph(graph(3500))]);
    expect(magnitudeAt(closed, SR, 4000)).toBeLessThan(0.03);
    // Cutoff 500 + 3500 = 4000 Hz: −3 dB.
    expect(magnitudeAt(open, SR, 4000)).toBeCloseTo(Math.SQRT1_2, 1);
  });
});
