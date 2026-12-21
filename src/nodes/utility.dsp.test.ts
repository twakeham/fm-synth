import { describe, expect, it } from 'vitest';
import { estimateFrequency, magnitudeAt, peak } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE as SR,
  renderGraph,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

const fixed = (id: string, frequency: number, extra = {}) =>
  testNode('operator', id, { mode: 'fixed', frequency, ...extra });

describe('Gain / VCA', () => {
  it('scales its input by the Gain knob', async () => {
    const samples = await renderGraph({
      nodes: [fixed('op', 440), testNode('gain', 'g', { gain: 0.5 }), unityOutput()],
      edges: [wire('op.out', 'g.in'), wire('g.out', 'out.in')],
    });
    expect(peak(samples)).toBeCloseTo(0.5, 2);
    expect(estimateFrequency(samples, SR)).toBeCloseTo(440, 0);
  });

  it('acts as a VCA: Gain 0 plus a control signal into the Gain socket', async () => {
    const samples = await renderGraph({
      nodes: [
        fixed('op', 440),
        testNode('gain', 'g', { gain: 0 }),
        testNode('constant', 'c', { value: 0.25 }),
        unityOutput(),
      ],
      edges: [wire('op.out', 'g.in'), wire('c.out', 'g.gain'), wire('g.out', 'out.in')],
    });
    expect(peak(samples)).toBeCloseTo(0.25, 2);
  });

  it('is silent at Gain 0 with nothing modulating it', async () => {
    const samples = await renderGraph({
      nodes: [fixed('op', 440), testNode('gain', 'g', { gain: 0 }), unityOutput()],
      edges: [wire('op.out', 'g.in'), wire('g.out', 'out.in')],
    });
    expect(peak(samples)).toBe(0);
  });
});

describe('Mixer', () => {
  it('sums its inputs at their channel levels', async () => {
    const samples = await renderGraph({
      nodes: [
        fixed('a', 500),
        fixed('b', 1500),
        testNode('mixer', 'm', { level1: 0.5, level2: 0.25 }),
        unityOutput(),
      ],
      edges: [wire('a.out', 'm.in1'), wire('b.out', 'm.in2'), wire('m.out', 'out.in')],
    });
    expect(magnitudeAt(samples, SR, 500)).toBeCloseTo(0.5, 1);
    expect(magnitudeAt(samples, SR, 1500)).toBeCloseTo(0.25, 1);
  });

  it('lets a level socket modulate its channel', async () => {
    const samples = await renderGraph({
      nodes: [
        fixed('a', 500),
        testNode('mixer', 'm', { level1: 0 }),
        testNode('constant', 'c', { value: 0.5 }),
        unityOutput(),
      ],
      edges: [wire('a.out', 'm.in1'), wire('c.out', 'm.level1'), wire('m.out', 'out.in')],
    });
    expect(peak(samples)).toBeCloseTo(0.5, 2);
  });
});

describe('Constant', () => {
  it('outputs a steady value', async () => {
    const samples = await renderGraph({
      nodes: [testNode('constant', 'c', { value: 0.3 }), unityOutput()],
      edges: [wire('c.out', 'out.in')],
    });
    // The output limiter takes a moment to settle on pure DC; check the steady state.
    const steady = samples.subarray(samples.length - SR / 10);
    expect(Math.min(...steady)).toBeCloseTo(0.3, 3);
    expect(Math.max(...steady)).toBeCloseTo(0.3, 3);
  });

  it('offsets an operator frequency through its Freq socket', async () => {
    const samples = await renderGraph({
      nodes: [fixed('op', 440), testNode('constant', 'c', { value: 100 }), unityOutput()],
      edges: [wire('c.out', 'op.frequency'), wire('op.out', 'out.in')],
    });
    expect(estimateFrequency(samples, SR)).toBeCloseTo(540, 0);
  });

  it('adds its Value socket to the knob value', async () => {
    const samples = await renderGraph({
      nodes: [
        testNode('constant', 'base', { value: 0.2 }),
        testNode('constant', 'c', { value: 0.1 }),
        unityOutput(),
      ],
      edges: [wire('base.out', 'c.value'), wire('c.out', 'out.in')],
    });
    expect(samples[samples.length - 1]).toBeCloseTo(0.3, 3);
  });
});
