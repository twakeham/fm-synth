import { describe, expect, it } from 'vitest';
import type { ParamValue } from '@/model/types';
import { hasNonFinite, peak, rms } from '@/test/audio/analysis';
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

const TIME = 0.25;

/** Blip → Delay → Output, rendered in stereo. */
function renderDelay(params: Record<string, ParamValue>, extra = mergeGraphs(), seconds = 1.2) {
  return renderGraphChannels(
    mergeGraphs(blipSource(), extra, {
      nodes: [testNode('delay', 'd', { time: TIME, tone: 20000, ...params }), unityOutput()],
      edges: [wire('blip.out', 'd.in'), wire('d.out', 'out.in')],
    }),
    seconds,
  );
}

/** RMS of the `k`th echo (k = 1 is the first repeat), in a 50 ms window. */
function echo(samples: Float32Array, k: number) {
  const from = Math.round((k * TIME - SETTLE_SECONDS) * SR);
  return rms(samples.subarray(from, from + Math.round(0.05 * SR)));
}

describe('Delay', () => {
  it('repeats after Time, each echo Feedback × the last; silent in between', async () => {
    const [left, right] = await renderDelay({ feedback: 0.5, mix: 1 });
    expect(echo(left!, 1)).toBeGreaterThan(0.05);
    expect(echo(left!, 2) / echo(left!, 1)).toBeCloseTo(0.5, 1);
    expect(echo(left!, 3) / echo(left!, 2)).toBeCloseTo(0.5, 1);
    expect(echo(left!, 1.5)).toBeLessThan(0.001);
    // Mono mode: the same in both speakers.
    expect(echo(right!, 2)).toBeCloseTo(echo(left!, 2), 3);
  });

  it('has no echoes at Mix 0', async () => {
    const [left] = await renderDelay({ feedback: 0.5, mix: 0 });
    expect(echo(left!, 1)).toBeLessThan(0.001);
  });

  it('takes Mix modulation through its socket', async () => {
    const [left] = await renderDelay(
      { feedback: 0.5, mix: 0 },
      { nodes: [testNode('constant', 'c', { value: 1 })], edges: [wire('c.out', 'd.mix', 1)] },
    );
    const [reference] = await renderDelay({ feedback: 0.5, mix: 1 });
    expect(echo(left!, 1)).toBeCloseTo(echo(reference!, 1), 3);
  });

  it('ping-pongs: echoes alternate left and right', async () => {
    const [left, right] = await renderDelay({ feedback: 0.5, mix: 1, stereo: 'pingpong' });
    expect(echo(left!, 1)).toBeGreaterThan(0.05);
    expect(echo(right!, 1)).toBeLessThan(0.001);
    expect(echo(right!, 2) / echo(left!, 1)).toBeCloseTo(0.5, 1);
    expect(echo(left!, 2)).toBeLessThan(0.001);
    expect(echo(left!, 3) / echo(right!, 2)).toBeCloseTo(0.5, 1);
  });

  it('darkens each repeat with Tone', async () => {
    // 1 kHz through a 500 Hz Butterworth low-pass: ×0.24 per pass.
    const [left] = await renderDelay({ feedback: 0.8, mix: 1, tone: 500 });
    expect(echo(left!, 2) / echo(left!, 1)).toBeCloseTo(0.8 * 0.24, 1);
  });

  it('stays bounded when modulation pushes Feedback above 1', async () => {
    const [left] = await renderDelay(
      { feedback: 0.95, mix: 1 },
      {
        nodes: [testNode('constant', 'c', { value: 0.6 })],
        edges: [wire('c.out', 'd.feedback', 1)],
      },
      3,
    );
    expect(hasNonFinite(left!)).toBe(false);
    expect(peak(left!)).toBeLessThan(1.5);
    // Self-sustaining rather than dying away.
    expect(rms(left!.subarray(-SR / 4))).toBeGreaterThan(0.1);
  });

  it('can be part of a patch-level feedback loop through its input', async () => {
    // Out → Gain 0.5 → In: a second path for repeats (the Delay's own feedback is 0).
    const [left] = await renderDelay(
      { feedback: 0, mix: 1 },
      {
        nodes: [testNode('gain', 'loop', { gain: 0.5 })],
        edges: [wire('d.out', 'loop.in'), wire('loop.out', 'd.in')],
      },
    );
    expect(echo(left!, 1)).toBeGreaterThan(0.05);
    // One extra render quantum of delay on the loop edge.
    expect(echo(left!, 2) / echo(left!, 1)).toBeCloseTo(0.5, 1);
  });
});
