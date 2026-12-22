import { describe, expect, it } from 'vitest';
import type { Graph } from '@/model/types';
import { magnitudeAt, peak } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE as SR,
  noteInput,
  noteOff as off,
  noteOn as on,
  renderNoteSteps,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';
import type { VoiceStats } from './voicePool';

const C4 = 261.63;
const E4 = 329.63;
const G4 = 392.0;
/** Operator level, so a few summed voices stay below the output limiter. */
const LEVEL = 0.25;

/**
 * Keyboard → Voices → Operator → Output (organ: no envelope), or with
 * `envelope` params, Voices gate → ADSR → VCA on the operator.
 */
function synth(voices: number, envelope?: Record<string, number>): Graph {
  const input = noteInput({ voices });
  const nodes = [...input.nodes, testNode('operator', 'op', { level: LEVEL }), unityOutput()];
  const edges = [...input.edges, wire('kb.pitch', 'op.pitch')];
  if (!envelope) return { nodes, edges: [...edges, wire('op.out', 'out.in')] };
  return {
    nodes: [...nodes, testNode('envelope', 'env', envelope), testNode('gain', 'vca', { gain: 0 })],
    edges: [
      ...edges,
      wire('kb.gate', 'env.gate'),
      wire('op.out', 'vca.in'),
      wire('env.out', 'vca.gain'),
      wire('vca.out', 'out.in'),
    ],
  };
}

/** Renders note steps and records the voice stats at each step boundary. */
async function play(graph: Graph, steps: Parameters<typeof renderNoteSteps>[1]) {
  const stats: VoiceStats[] = [];
  const samples = await renderNoteSteps(graph, steps, {
    onStep: (runtime, step) => (stats[step] = runtime.voiceStats),
  });
  return { samples, stats };
}

const level = (samples: Float32Array, hz: number) => magnitudeAt(samples, SR, hz);

describe('polyphony', () => {
  it('sounds every held note of a chord at once, one voice each', async () => {
    const { samples, stats } = await play(synth(8), [[], [on(60), on(64), on(67)]]);
    for (const hz of [C4, E4, G4]) expect(level(samples[1]!, hz)).toBeCloseTo(LEVEL, 1);
    expect(stats[1]).toEqual({ active: 3, total: 8 });
  });

  it('is silent before any note, and an envelope-less voice stops on release', async () => {
    const { samples, stats } = await play(synth(8), [[], [on(60)], [off(60)]]);
    expect(peak(samples[0]!)).toBe(0);
    expect(level(samples[1]!, C4)).toBeCloseTo(LEVEL, 1);
    expect(peak(samples[2]!)).toBeLessThan(1e-3);
    expect(stats[2]).toEqual({ active: 0, total: 8 });
  });

  it('steals the oldest held voice at the voice limit', async () => {
    const { samples, stats } = await play(synth(2), [[], [on(60), on(64)], [on(67)]]);
    const stolen = samples[2]!;
    expect(level(stolen, C4)).toBeLessThan(0.01);
    expect(level(stolen, E4)).toBeCloseTo(LEVEL, 1);
    expect(level(stolen, G4)).toBeCloseTo(LEVEL, 1);
    expect(stats[2]).toEqual({ active: 2, total: 2 });
  });

  it('runs an envelope per voice: a new note attacks while an older one has decayed', async () => {
    // Zero sustain: a held note dies away (-60 dB in 150 ms of a 200 ms step), so the second
    // note is only heard through its own envelope.
    const env = { attack: 0.005, decay: 0.15, sustain: 0, release: 0.05 };
    const { samples } = await play(synth(8, env), [[], [on(60)], [on(64)]]);
    const second = samples[2]!;
    expect(level(second, E4)).toBeGreaterThan(0.01);
    // Only leakage from the decaying E4 remains at C4.
    expect(level(second, C4)).toBeLessThan(0.005);
  });

  it('keeps a released voice active until its envelope is idle, then frees it', async () => {
    const env = { attack: 0.005, decay: 0.05, sustain: 0.8, release: 0.1 };
    const { samples, stats } = await play(synth(8, env), [[], [on(60)], [off(60)], [], []]);
    expect(stats[2]).toEqual({ active: 1, total: 8 });
    expect(level(samples[2]!.subarray(0, Math.round(0.03 * SR)), C4)).toBeGreaterThan(0.01);
    expect(stats[4]).toEqual({ active: 0, total: 8 });
    expect(peak(samples[4]!)).toBeLessThan(1e-3);
  });

  it('mono (1 voice) plays legato on a single voice', async () => {
    const { samples, stats } = await play(synth(1), [[], [on(60)], [on(64)], [off(64)]]);
    expect(level(samples[2]!, E4)).toBeCloseTo(LEVEL, 1);
    expect(level(samples[2]!, C4)).toBeLessThan(0.01);
    expect(level(samples[3]!, C4)).toBeCloseTo(LEVEL, 1);
    expect(stats[2]).toEqual({ active: 1, total: 1 });
  });
});
