import { describe, expect, it } from 'vitest';
import type { Graph, ParamValue } from '@/model/types';
import { hasNonFinite, magnitudeAt } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE as SR,
  renderGraph,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

/** A 500 Hz sine (peak 0.5) through Distortion; returns its 3rd-harmonic : fundamental ratio. */
async function thirdHarmonic(params: Record<string, ParamValue>, extra: Partial<Graph> = {}) {
  const samples = await renderGraph({
    nodes: [
      testNode('operator', 'op', { mode: 'fixed', frequency: 500, level: 0.5 }),
      testNode('distortion', 'd', params),
      unityOutput(),
      ...(extra.nodes ?? []),
    ],
    edges: [wire('op.out', 'd.in'), wire('d.out', 'out.in'), ...(extra.edges ?? [])],
  });
  expect(hasNonFinite(samples)).toBe(false);
  return magnitudeAt(samples, SR, 1500) / magnitudeAt(samples, SR, 500);
}

describe('Distortion', () => {
  it('adds more harmonics as Drive rises', async () => {
    const [gentle, hard, extreme] = await Promise.all(
      [1, 5, 50].map((drive) => thirdHarmonic({ curve: 'soft', drive })),
    );
    expect(gentle).toBeLessThan(0.03);
    expect(hard).toBeGreaterThan(gentle! * 3);
    expect(extreme).toBeGreaterThan(hard!);
  });

  it('leaves quiet signals clean with the hard curve at Drive 1, and at Mix 0', async () => {
    expect(await thirdHarmonic({ curve: 'hard', drive: 1 })).toBeLessThan(0.005);
    expect(await thirdHarmonic({ curve: 'fold', drive: 50, mix: 0 })).toBeLessThan(0.005);
  });

  it('takes Drive modulation through its socket, in drive units', async () => {
    const knob = await thirdHarmonic({ curve: 'soft', drive: 10 });
    const socket = await thirdHarmonic(
      { curve: 'soft', drive: 1 },
      { nodes: [testNode('constant', 'c', { value: 9 })], edges: [wire('c.out', 'd.drive', 1)] },
    );
    expect(socket).toBeCloseTo(knob, 2);
  });
});
