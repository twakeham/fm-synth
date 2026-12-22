import { describe, expect, it } from 'vitest';
import { estimateFrequency, hasNonFinite, magnitudeAt } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE,
  mergeGraphs,
  noteInput,
  noteOn,
  renderGraph,
  renderNoteSteps,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

const SR = TEST_SAMPLE_RATE;
// Bessel J0..J2 at index 1.5: the carrier and sideband amplitudes of sine PM.
const J = [0.5118, 0.5579, 0.2321] as const;

/** Modulator → carrier at `index`, both following a played note × their ratios. */
async function playTwoOp(note: number, index: number, carrierRatio: number) {
  const graph = mergeGraphs(noteInput(), {
    nodes: [
      testNode('operator', 'mod'),
      testNode('operator', 'car', { ratio: carrierRatio }),
      unityOutput(),
    ],
    edges: [
      wire('kb.pitch', 'mod.pitch'),
      wire('kb.pitch', 'car.pitch'),
      wire('mod.out', 'car.fm', index),
      wire('car.out', 'out.in'),
    ],
  });
  // An idle first step lets the output limiter settle.
  const [, held] = await renderNoteSteps(graph, [[], [noteOn(note)]], {
    stepSeconds: 0.3,
    skipSeconds: 0.05,
  });
  return held!;
}

describe('Operator: phase modulation', () => {
  it('produces Bessel sidebands set by the FM wire index', async () => {
    const samples = await renderGraph({
      nodes: [
        testNode('operator', 'mod', { mode: 'fixed', frequency: 200 }),
        testNode('operator', 'car', { mode: 'fixed', frequency: 1000 }),
        unityOutput(),
      ],
      edges: [wire('mod.out', 'car.fm', 1.5), wire('car.out', 'out.in')],
    });
    expect(magnitudeAt(samples, SR, 1000)).toBeCloseTo(J[0], 1);
    expect(magnitudeAt(samples, SR, 1200)).toBeCloseTo(J[1], 1);
    expect(magnitudeAt(samples, SR, 800)).toBeCloseTo(J[1], 1);
    expect(magnitudeAt(samples, SR, 1400)).toBeCloseTo(J[2], 1);
    expect(hasNonFinite(samples)).toBe(false);
  });

  it('keeps the same timbre at every pitch (index, not Hz deviation)', async () => {
    // Carrier 3p, modulator p: partials at 3p (J0) and 4p (J1), clear of folding.
    const ratios = await Promise.all(
      [
        [45, 110],
        [81, 880],
      ].map(async ([note, hz]) => {
        const samples = await playTwoOp(note!, 1.5, 3);
        return magnitudeAt(samples, SR, hz! * 4) / magnitudeAt(samples, SR, hz! * 3);
      }),
    );
    expect(ratios[0]).toBeCloseTo(J[1] / J[0], 1);
    expect(ratios[1]).toBeCloseTo(ratios[0]!, 1);
  });

  it('follows the connected pitch instead of the 440 Hz reference', async () => {
    const samples = await playTwoOp(57, 0, 2); // A3 = 220 Hz × 2
    expect(estimateFrequency(samples, SR)).toBeCloseTo(440, 0);
  });

  it('adds harmonics with the Feedback knob', async () => {
    const render = (feedback: number) =>
      renderGraph({
        nodes: [
          testNode('operator', 'op', { mode: 'fixed', frequency: 500, feedback }),
          unityOutput(),
        ],
        edges: [wire('op.out', 'out.in')],
      });
    const [clean, fed] = await Promise.all([render(0), render(1)]);
    expect(magnitudeAt(clean, SR, 1000)).toBeLessThan(0.01);
    expect(magnitudeAt(fed, SR, 1000)).toBeGreaterThan(0.2);
    expect(magnitudeAt(fed, SR, 1500)).toBeGreaterThan(0.1);
  });
});
