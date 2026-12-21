import { describe, expect, it } from 'vitest';
import { noteToFrequency } from '@/input/notes';
import type { Graph, GraphNode } from '@/model/types';
import { magnitudeAt, peak } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE as SR,
  noteOff as off,
  noteOn as on,
  renderNoteSteps,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

/** 120 bpm sixteenths. */
const STEP = 0.125;
/** Steps of the note script; the arp starts at the start of script step 1. */
const SCRIPT_STEP = 0.5;
/** Window inside each arp step: after the output limiter's delay, before the 50% gate ends. */
const WINDOW: [number, number] = [0.012, 0.055];

/** [note processors…] → Keyboard → Operator → Output (no envelope: sound while held). */
function arpSynth(processors: GraphNode[]): Graph {
  const ids = processors.map((p) => p.id);
  return {
    nodes: [
      ...processors,
      testNode('keyboard', 'kb'),
      testNode('operator', 'op', { level: 0.5 }),
      unityOutput(),
    ],
    edges: [
      ...ids.slice(1).map((id, i) => wire(`${ids[i]}.out`, `${id}.in`)),
      wire(`${ids.at(-1)}.out`, 'kb.notes'),
      wire('kb.pitch', 'op.pitch'),
      wire('op.out', 'out.in'),
    ],
  };
}

const arp = (params = {}) => testNode('arp', 'arp', params);

const render = (graph: Graph, steps: Parameters<typeof renderNoteSteps>[1]) =>
  renderNoteSteps(graph, steps, { stepSeconds: SCRIPT_STEP, skipSeconds: 0 });

/** Samples of arp step `k` (counted from the start of `samples`). */
const arpStep = (samples: Float32Array, k: number, [from, to] = WINDOW) =>
  samples.subarray(Math.round((k * STEP + from) * SR), Math.round((k * STEP + to) * SR));

/** The loudest of `notes` in a window. */
const loudest = (samples: Float32Array, notes: number[]) =>
  notes.reduce((best, n) =>
    magnitudeAt(samples, SR, noteToFrequency(n)) > magnitudeAt(samples, SR, noteToFrequency(best))
      ? n
      : best,
  );

describe('Arpeggiator → Keyboard', () => {
  it('plays held notes one per step, in time, with gaps from the gate', async () => {
    const [, held] = await render(arpSynth([arp({ mode: 'up' })]), [[], [on(64), on(60), on(67)]]);
    const played = [0, 1, 2, 3].map((k) => loudest(arpStep(held!, k), [60, 64, 67]));
    expect(played).toEqual([60, 64, 67, 60]);
    // 50% gate: silent in the second half of each step.
    expect(peak(arpStep(held!, 1, [0.08, 0.12]))).toBeLessThan(1e-3);
  });

  it('stops when the keys are released', async () => {
    const [, , released] = await render(arpSynth([arp()]), [[], [on(60)], [off(60)]]);
    // Steps already inside the 75 ms look-ahead may still sound; nothing after that.
    expect(peak(released!.subarray(Math.round(0.2 * SR)))).toBeLessThan(1e-3);
  });

  it('arpeggiates a Chord placed before it', async () => {
    const graph = arpSynth([testNode('chord', 'ch', { shape: 'minor' }), arp({ mode: 'down' })]);
    const [, held] = await render(graph, [[], [on(60)]]);
    const played = [0, 1, 2].map((k) => loudest(arpStep(held!, k), [60, 63, 67]));
    expect(played).toEqual([67, 63, 60]);
  });

  it('re-attacks envelopes on every step, even when the same note repeats', async () => {
    // Keyboard gate → ADSR → Output: the samples are the envelope itself.
    const graph: Graph = {
      nodes: [
        arp({ gate: 50 }),
        testNode('keyboard', 'kb'),
        testNode('envelope', 'env', { attack: 0.002, decay: 0.02, sustain: 0.3, release: 0.01 }),
        unityOutput(),
      ],
      edges: [wire('arp.out', 'kb.notes'), wire('kb.gate', 'env.gate'), wire('env.out', 'out.in')],
    };
    const [, held] = await render(graph, [[], [on(60)]]);
    for (const k of [0, 1, 2, 3]) {
      expect(peak(arpStep(held!, k, [0.005, 0.02]))).toBeGreaterThan(0.9);
      expect(peak(arpStep(held!, k, [0.1, 0.12]))).toBeLessThan(0.05);
    }
  });
});
